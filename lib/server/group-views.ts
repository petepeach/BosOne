import { upcoming, viewPeriods, type GroupView } from "@/lib/group-view";
import type { MyGroup } from "@/lib/my-groups";
import { thaiToday } from "@/lib/thai-date";
import { isId } from "./groups";
import { adminClient, must } from "./supabase";

const PAGE = 1000; // the most rows the database sends at once
const TIMEOUT_MS = 8000;
const NOBODY = "00000000-0000-0000-0000-000000000000";

// `mine` holds the places of the person who asks, and nobody else's. Names and the contact are not in here.
const COLUMNS = `id, name, organizerId:organizer_id, date:play_date, skill:skill_level, fee,
  court:courts!inner(id, name, district, address, hidden:is_hidden),
  periods:group_periods(id, starts, ends, courts, capacity, people:group_people(count), mine:group_people(id))`;

type Row = Omit<GroupView, "time" | "periods" | "court"> & {
  organizerId: string;
  court: GroupView["court"] & { address: string; hidden: boolean };
  periods: {
    id: string; starts: string; ends: string; courts: number; capacity: number;
    people: { count: number }[]; mine: { id: string }[];
  }[];
};

/**
 * Who may see what of a group. The list, the home page and the details all ask here, so a new rule
 * (an admin who sees everyone, a hidden group) has one place. `viewerId` is null for a guest.
 */
export function accessTo(group: Pick<Row, "organizerId"> & { periods: Pick<Row["periods"][number], "mine">[] }, viewerId: string | null) {
  const organizer = viewerId !== null && group.organizerId === viewerId;
  const inGroup = organizer || group.periods.some(({ mine }) => mine.length > 0);
  return {
    /** That the group exists, with its times and numbers */
    group: true,
    /** Names, who the organizer is, and the contact */
    people: inGroup,
    /** The button to the organizer's page */
    manage: organizer,
  };
}

const select = (viewerId: string | null, signal: AbortSignal, more = "") =>
  adminClient()
    .from("groups")
    .select(COLUMNS + more)
    .eq("periods.mine.user_id", viewerId ?? NOBODY)
    .order("starts", { referencedTable: "periods" })
    .retry(false) // the person has a button to try again
    .abortSignal(signal);

/** Only what everyone may know. It leaves out the organizer, so nothing about a person can slip into a page. */
function toView({ id, name, date, skill, fee, court, periods }: Row, now: Date): GroupView {
  return {
    id, name, date, skill, fee,
    court: { id: court.id, name: court.name, district: court.district },
    ...viewPeriods(date, periods.map((p) => ({ ...p, people: p.people[0]?.count ?? 0 })), now),
  };
}

/** Every row of a question, and only the groups this person may know about. `ask` must start the question again each time. */
async function readAll(viewerId: string | null, ask: (signal: AbortSignal) => ReturnType<typeof select>): Promise<Row[]> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const rows: Row[] = [];
  for (;;) {
    const { data, error } = await ask(signal)
      .order("id")
      .range(rows.length, rows.length + PAGE - 1)
      .overrideTypes<Row[], { merge: false }>();
    if (error) throw new Error(`Reading groups failed: ${error.message}`);
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows.filter((row) => accessTo(row, viewerId).group);
}

/** Groups with a period that has not started, for this person. Soonest first. */
export async function getUpcomingGroups(viewerId: string | null, now = new Date()): Promise<GroupView[]> {
  const rows = await readAll(viewerId, (signal) => select(viewerId, signal).gte("play_date", thaiToday(now)));
  return upcoming(rows.map((row) => toView(row, now)));
}

const mineOf = (row: Row) => row.periods.filter((p) => p.mine.length).map((p) => p.id);

/** The groups of a member: those they joined, and those they organize. A group is never in both. */
export async function getMyGroups(memberId: string, now = new Date()): Promise<{ joined: MyGroup[]; organized: MyGroup[] }> {
  const rows = await readAll(memberId, (signal) =>
    select(memberId, signal, ", place:group_periods(person:group_people!inner(id))")
      .eq("place.person.user_id", memberId)
      .or(`organizer_id.eq.${memberId},place.not.is.null`),
  );
  const list = (organizer: boolean) =>
    rows
      .filter((row) => accessTo(row, memberId).manage === organizer)
      .map((row) => ({ group: toView(row, now), mine: mineOf(row) }));
  return { joined: list(false), organized: list(true) };
}

export type Person = { name: string; note?: string };
export type GroupDetails = {
  group: GroupView;
  address: string;
  /** Hidden after the group was made, so its own page does not open */
  courtHidden: boolean;
  canManage: boolean;
  /** Ids of the periods this person is in */
  mine: string[];
  /** Only for people in the group, or null. `periods` has the same order as in `group`. */
  inside: { contact: string | null; people: Person[][] } | null;
};

/** One group for this person, or null when it does not exist for them. */
export async function getGroupDetails(id: string, viewerId: string | null, now = new Date()): Promise<GroupDetails | null> {
  if (!isId(id)) return null;
  const { data: row, error } = await select(viewerId, AbortSignal.timeout(TIMEOUT_MS))
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<Row, { merge: false }>();
  if (error) throw new Error(`Reading a group failed: ${error.message}`);
  if (!row) return null;
  const access = accessTo(row, viewerId);
  if (!access.group) return null;
  return {
    group: toView(row, now),
    address: row.court.address,
    courtHidden: row.court.hidden,
    canManage: access.manage,
    mine: mineOf(row),
    inside: access.people ? await readInside(row, viewerId) : null,
  };
}

/** Names and the contact. Call it only after `accessTo` said yes. Members' ids stay on the server. */
async function readInside(row: Row, viewerId: string | null): Promise<GroupDetails["inside"]> {
  type Inside = {
    contact: string | null;
    periods: { id: string; people: { userId: string; joinedAt: string; profile: { name: string } }[] }[];
  };
  const data = must(
    await adminClient()
      .from("groups")
      .select("contact, periods:group_periods(id, people:group_people(userId:user_id, joinedAt:joined_at, profile:profiles!inner(name:display_name)))")
      .eq("id", row.id)
      .retry(false)
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
      .single()
      .overrideTypes<Inside, { merge: false }>(),
  )!;
  // The organizer first, then the person who looks, then in the order they joined
  const rank = (userId: string) => (userId === row.organizerId ? 0 : userId === viewerId ? 1 : 2);
  const note = (userId: string) =>
    userId === row.organizerId ? (userId === viewerId ? "คุณ (คนจัดก๊วน)" : "คนจัดก๊วน") : userId === viewerId ? "คุณ" : undefined;
  return {
    contact: data.contact,
    people: row.periods.map(({ id }) =>
      (data.periods.find((p) => p.id === id)?.people ?? [])
        .sort((a, b) => rank(a.userId) - rank(b.userId) || a.joinedAt.localeCompare(b.joinedAt))
        .map(({ userId, profile }) => ({ name: profile.name, note: note(userId) })),
    ),
  };
}
