import { DELETED_PERSON } from "@/lib/delete-account";
import { upcoming, viewPeriods, type GroupView } from "@/lib/group-view";
import type { Person, RemovedPerson } from "@/lib/manage-rules";
import type { MyGroup } from "@/lib/my-groups";
import { thaiToday } from "@/lib/thai-date";
import { isId } from "./groups";
import type { Member } from "./member";
import { adminClient, must } from "./supabase";

const PAGE = 1000; // the most rows the database sends at once
const TIMEOUT_MS = 8000;
const NOBODY = "00000000-0000-0000-0000-000000000000";

// `mine` holds the places of the person who asks, and `removed` those they were taken out of. Nobody else's. Names and the contact are not in here.
const COLUMNS = `id, name, organizerId:organizer_id, date:play_date, skill:skill_level, fee, editedAt:edited_at, cancelledAt:cancelled_at, hidden:is_hidden,
  court:courts!inner(id, name, district, address, hidden:is_hidden),
  periods:group_periods(id, starts, ends, courts, capacity, cancelledAt:cancelled_at, people:group_people(count), mine:group_people(id),
    removed:group_removed(blocks))`;

type Row = Omit<GroupView, "time" | "periods" | "court" | "hidden"> & {
  hidden: boolean;
  /** Null when the organizer deleted their account */
  organizerId: string | null;
  editedAt: string | null;
  cancelledAt: string | null;
  court: GroupView["court"] & { address: string; hidden: boolean };
  periods: {
    id: string; starts: string; ends: string; courts: number; capacity: number; cancelledAt: string | null;
    people: { count: number }[]; mine: { id: string }[]; removed: { blocks: boolean }[];
  }[];
};

/** Who asks: the person who is logged in, or null for a guest */
export type Viewer = Pick<Member, "id" | "is_admin"> | null;

/**
 * Who may see what of a group. The list, the home page and the details all ask here, so a new rule has one place.
 * The database checks again who changes a group, in `lock_managed_group`, and who joins a hidden one, in `join_group`.
 */
export function accessTo(
  group: Pick<Row, "organizerId" | "hidden"> & { periods: Pick<Row["periods"][number], "mine" | "removed" | "cancelledAt">[] }, viewer: Viewer,
) {
  const organizer = viewer !== null && group.organizerId === viewer.id;
  const admin = viewer?.is_admin === true;
  // Someone whose periods were all cancelled stays in the group, unless they were taken out of another one
  const blocked = group.periods.some(({ removed }) => removed.some((r) => r.blocks));
  const inGroup = organizer || group.periods.some(({ mine, cancelledAt }) => mine.length > 0 && !(cancelledAt && blocked));
  return {
    /** That the group exists, with its times and numbers. When it is hidden, only for people in it and Admin. */
    group: !group.hidden || inGroup || admin,
    /** Names, who the organizer is, and the contact */
    people: inGroup || admin,
    /** The organizer's page, and every change there */
    manage: organizer || admin,
    /** Hiding the group and showing it again, and reading that it is hidden */
    hide: admin,
    /** What Admins changed in this group. The organizer cannot read it. */
    history: admin,
  };
}

const select = (viewerId: string | null, signal: AbortSignal, more = "") =>
  adminClient()
    .from("groups")
    .select(COLUMNS + more)
    .eq("periods.mine.user_id", viewerId ?? NOBODY)
    .eq("periods.removed.user_id", viewerId ?? NOBODY)
    .order("starts", { referencedTable: "periods" })
    .retry(false) // the person has a button to try again
    .abortSignal(signal);

/** Only what everyone may know, and for Admin that it is hidden. It leaves out the organizer, so nothing about a person can slip into a page. */
function toView(row: Row, viewer: Viewer, now: Date): GroupView {
  const { id, name, date, skill, fee, court, periods, cancelledAt } = row;
  return {
    id, name, date, skill, fee,
    ...(row.hidden && accessTo(row, viewer).hide && { hidden: true }),
    court: { id: court.id, name: court.name, district: court.district },
    ...viewPeriods(
      date, periods.map((p) => ({ ...p, people: p.people[0]?.count ?? 0, cancelled: Boolean(p.cancelledAt) })), now, Boolean(cancelledAt),
    ),
  };
}

/** Every row of a question, and only the groups this person may know about. `ask` must start the question again each time. */
async function readAll(viewer: Viewer, ask: (signal: AbortSignal) => ReturnType<typeof select>): Promise<Row[]> {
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
  return rows.filter((row) => accessTo(row, viewer).group);
}

/** Groups with a period that has not started, for this person. Soonest first. */
export async function getUpcomingGroups(viewer: Viewer, now = new Date()): Promise<GroupView[]> {
  const rows = await readAll(viewer, (signal) => select(viewer?.id ?? null, signal).gte("play_date", thaiToday(now)).is("cancelled_at", null));
  return upcoming(rows.map((row) => toView(row, viewer, now)));
}

const mineOf = (row: Row) => row.periods.filter((p) => p.mine.length).map((p) => p.id);
const removedOf = (row: Row) => row.periods.filter((p) => p.removed.length).map((p) => p.id);

/** The groups of a member: those they joined or were taken out of, and those they organize. A group is never in both. */
export async function getMyGroups(member: NonNullable<Viewer>, now = new Date()): Promise<{ joined: MyGroup[]; organized: MyGroup[] }> {
  const memberId = member.id;
  const rows = await readAll(member, (signal) =>
    select(memberId, signal, ", place:group_periods(person:group_people!inner(id)), lost:group_periods(person:group_removed!inner(id))")
      .eq("place.person.user_id", memberId)
      .eq("lost.person.user_id", memberId)
      .or(`organizer_id.eq.${memberId},place.not.is.null,lost.not.is.null`),
  );
  const list = (organizer: boolean) =>
    rows
      .filter((row) => (row.organizerId === memberId) === organizer) // an Admin manages every group, but organizes only their own
      .map((row) => ({ group: toView(row, member, now), mine: mineOf(row), removed: removedOf(row) }));
  return { joined: list(false), organized: list(true) };
}

/** Whether a group of this member still shows how to reach them. */
export async function gaveContact(memberId: string) {
  const found = must(
    await adminClient().from("groups").select("id").eq("organizer_id", memberId).not("contact", "is", null).limit(1)
      .retry(false).abortSignal(AbortSignal.timeout(TIMEOUT_MS)),
  );
  return found!.length > 0;
}

export type GroupDetails = {
  group: GroupView;
  address: string;
  /** Hidden after the group was made, so its own page does not open */
  courtHidden: boolean;
  canManage: boolean;
  /** May hide the group and show it again */
  canHide: boolean;
  /** May read what Admins changed in this group */
  canSeeHistory: boolean;
  /** The name of the organizer, when the viewer manages this group as Admin and not as its organizer. Else null. */
  managedFor: string | null;
  /** The organizer deleted their account, so there is nobody to contact */
  organizerGone: boolean;
  /** When the group or its periods last changed, or null. Send it back with an edit, exactly as it is. */
  editedAt: string | null;
  /** Ids of the periods this person is in */
  mine: string[];
  /** Ids of the periods this person was taken out of, as long as that keeps them from joining */
  removedFrom: string[];
  /**
   * Only for people in the group and Admin, or null. `people` and `removed` have the same order as the periods.
   * The ids of people are for changing the list, so only the organizer's page may send them to a browser.
   */
  inside: { contact: string | null; people: Person[][]; /** Empty unless this person manages the group */ removed: RemovedPerson[][] } | null;
};

/** One group for this person, or null when it does not exist for them. */
export async function getGroupDetails(id: string, viewer: Viewer, now = new Date()): Promise<GroupDetails | null> {
  if (!isId(id)) return null;
  const viewerId = viewer?.id ?? null;
  const { data: row, error } = await select(viewerId, AbortSignal.timeout(TIMEOUT_MS))
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<Row, { merge: false }>();
  if (error) throw new Error(`Reading a group failed: ${error.message}`);
  if (!row) return null;
  const access = accessTo(row, viewer);
  if (!access.group) return null;
  const inside = access.people ? await readInside(row, viewerId, access.manage) : null;
  const organizer = inside?.people.flat().find((person) => person.organizer); // in every period
  return {
    group: toView(row, viewer, now),
    address: row.court.address,
    courtHidden: row.court.hidden,
    canManage: access.manage,
    canHide: access.hide,
    canSeeHistory: access.history,
    managedFor: access.manage && row.organizerId !== viewerId ? (organizer?.name ?? "") : null,
    organizerGone: row.organizerId === null,
    editedAt: row.editedAt,
    mine: mineOf(row),
    removedFrom: row.periods.filter((p) => p.removed.some((r) => r.blocks)).map((p) => p.id),
    inside,
  };
}

/** What this member may do with a group now, or null when there is no such group. */
async function accessNow(groupId: string, member: NonNullable<Viewer>) {
  const { data: row, error } = await select(member.id, AbortSignal.timeout(TIMEOUT_MS))
    .eq("id", groupId)
    .maybeSingle()
    .overrideTypes<Row, { merge: false }>();
  if (error) throw new Error(`Reading a group failed: ${error.message}`);
  return row && accessTo(row, member);
}

/** Whether this member may change a group and the people in it. Ask it before every change. */
export const mayManage = async (groupId: string, member: NonNullable<Viewer>) => (await accessNow(groupId, member))?.manage === true;
/** Whether this member may hide a group and show it again. */
export const mayHide = async (groupId: string, member: NonNullable<Viewer>) => (await accessNow(groupId, member))?.hide === true;
/** Whether the page of this group opens for this member. */
export const maySee = async (groupId: string, member: NonNullable<Viewer>) => (await accessNow(groupId, member))?.group === true;

/** Names and the contact. Call it only after `accessTo` said yes. Members' ids stay on the server. */
async function readInside(row: Row, viewerId: string | null, manages: boolean): Promise<GroupDetails["inside"]> {
  // Someone with an account, a name the organizer typed, or someone who deleted their account
  type Who = { id: string; userId: string | null; guestId: string | null; profile: { name: string } | null; guest: { name: string } | null };
  type InPeriod = Who & { joinedAt: string; deletedRole: "member" | "organizer" | null };
  type Inside = {
    contact: string | null;
    periods: { id: string; people: InPeriod[]; removed?: (Who & { blocks: boolean; removedAt: string })[] }[];
  };
  const who = "id, userId:user_id, guestId:guest_id, profile:profiles(name:display_name), guest:group_guests(name)";
  const removed = manages ? `, removed:group_removed(${who}, blocks, removedAt:removed_at)` : "";
  const data = must(
    await adminClient()
      .from("groups")
      .select(`contact, periods:group_periods(id, people:group_people(${who}, joinedAt:joined_at, deletedRole:deleted_role)${removed})`)
      .eq("id", row.id)
      .retry(false)
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
      .single()
      .overrideTypes<Inside, { merge: false }>(),
  )!;
  const nameOf = ({ profile, guest }: Who) => (profile ?? guest)?.name ?? DELETED_PERSON;
  const same = (a: Who, b: Who) => a.userId === b.userId && a.guestId === b.guestId;
  // The organizer first, then the person who looks, then in the order they joined
  const rank = ({ userId, deletedRole }: InPeriod) =>
    deletedRole === "organizer" || (userId !== null && userId === row.organizerId) ? 0 : userId !== null && userId === viewerId ? 1 : 2;
  const note = (person: InPeriod) =>
    [viewerId === row.organizerId ? "คุณ (คนจัดก๊วน)" : "คนจัดก๊วน", "คุณ", undefined][rank(person)];
  // In the order of the page
  const periods = row.periods.map(({ id }) => data.periods.find((p) => p.id === id) ?? { id, people: [], removed: [] });
  const everyRemoved = periods.flatMap((p) => p.removed ?? []);
  return {
    contact: data.contact,
    people: periods.map(({ people }) =>
      people
        .sort((a, b) => rank(a) - rank(b) || a.joinedAt.localeCompare(b.joinedAt))
        .map((p) => ({ id: p.id, name: nameOf(p), note: note(p), organizer: rank(p) === 0, guest: p.guestId !== null })),
    ),
    removed: periods.map(({ removed = [] }) =>
      removed
        .sort((a, b) => a.removedAt.localeCompare(b.removedAt))
        .map((r) => ({
          id: r.id, name: nameOf(r), guest: r.guestId !== null,
          blocked: everyRemoved.some((other) => other.blocks && same(other, r)),
          inPeriods: periods.filter((p) => p.people.some((person) => same(person, r))).map((p) => p.id),
        })),
    ),
  };
}
