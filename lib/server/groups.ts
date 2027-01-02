import { JUST_STARTED, STALE, tooFew, type EditResult } from "@/lib/edit-rules";
import { checkGroup, COURT_GONE, type Group, type GroupErrors, type GroupInput, type SavedGroup } from "@/lib/group-rules";
import { clock } from "@/lib/group-view";
import type { Refused } from "@/lib/join-rules";
import { adminClient } from "./supabase";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const isId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** Saves a checked group. The same request twice gives one group, with what was sent last. */
async function saveGroup(organizerId: string, requestId: string, group: Group) {
  return adminClient().rpc("create_group", {
    p_organizer: organizerId,
    p_request: requestId,
    p_name: group.name,
    p_court: group.courtId,
    p_date: group.date,
    p_skill: group.skill,
    p_fee: group.fee,
    p_contact: group.contact,
    p_periods: group.periods,
  });
}

/** The opening hours of the chosen court. Whether it can be chosen at all is checked when saving. */
async function hoursOf(input: GroupInput): Promise<string | null> {
  const id = String(input?.courtId);
  if (!/^\d{1,15}$/.test(id)) return null;
  const { data, error } = await adminClient().from("courts").select("opening_hours").eq("id", id).maybeSingle();
  if (error) throw new Error(`Reading opening hours failed: ${error.message}`);
  return data?.opening_hours ?? null;
}

/** Checks and saves what a member sent. `organizerId` must come from their login, never from the form. */
export async function createGroup(
  organizerId: string, requestId: unknown, input: GroupInput,
): Promise<{ id: string; unchanged?: boolean } | { errors: GroupErrors }> {
  if (!isId(requestId)) throw new Error("Bad request id");
  const openingHours = await hoursOf(input);
  // Without the clock first: a second try after a lost answer must find its group, even if it has started by now.
  const { group, errors } = checkGroup(input, { openingHours });
  if (!group) return { errors: { ...errors, ...checkGroup(input, { openingHours, now: new Date() }).errors } };

  const { data, error } = await saveGroup(organizerId, requestId, group);
  if (error?.message === "court_unavailable") return { errors: { courtId: COURT_GONE } };
  if (error?.message === "start_passed") {
    const passed = checkGroup(input, { openingHours, now: new Date() }).errors;
    if (Object.keys(passed).length) return { errors: passed };
  }
  // The first try did save the group, the answer got lost, and others joined before the form was changed and sent again.
  if (error?.message === "people_joined" && isId(error.details)) return { id: error.details, unchanged: true };
  if (error) throw new Error(error.message);
  return { id: data };
}

const TIMEOUT_MS = 8000; // the same press again is safe, so nobody has to wait longer for an answer that got lost

/**
 * Puts a member in all of these periods or in none, and gives the ones that refused. `memberId` must come from
 * their login. The database checks the places, so many people can press at the same moment.
 */
export async function joinGroup(memberId: string, groupId: string, periodIds: string[]): Promise<Refused[]> {
  const { data, error } = await adminClient()
    .rpc("join_group", { p_user: memberId, p_group: groupId, p_periods: periodIds })
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
  if (error) throw new Error(error.message);
  return data;
}

/** Takes a member out of one period, or out of all that have not started. */
export async function leaveGroup(memberId: string, groupId: string, periodId: string | null): Promise<"left" | "started" | "cancelled" | "organizer"> {
  const { data, error } = await adminClient()
    .rpc("leave_group", { p_user: memberId, p_group: groupId, p_period: periodId })
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
  if (error) throw new Error(error.message);
  return data;
}

// Everything below changes a group or its people, for its organizer or an Admin. `memberId` must come from their login.
// Ask `mayManage` first. The database checks it again and answers with the error "not_allowed".

/** Puts a typed name in all of these periods or in none, and gives the ones that refused. The same `guestId` twice adds one person. */
export async function addGuest(memberId: string, groupId: string, guestId: string, name: string, periodIds: string[]): Promise<Refused[]> {
  const { data, error } = await adminClient()
    .rpc("add_guest", { p_user: memberId, p_group: groupId, p_guest: guestId, p_name: name, p_periods: periodIds })
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
  if (error) throw new Error(error.message);
  return data;
}

/** Takes the person with this place out of its period, or out of every period that has not started. */
export async function removePerson(memberId: string, groupId: string, placeId: string, every: boolean): Promise<"removed" | "started" | "cancelled" | "organizer" | "gone"> {
  const { data, error } = await adminClient()
    .rpc("remove_person", { p_user: memberId, p_group: groupId, p_place: placeId, p_all: every })
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
  if (error) throw new Error(error.message);
  return data;
}

/** Puts someone who was taken out in this period. */
export async function addBack(memberId: string, groupId: string, removedId: string, periodId: string): Promise<"added" | "full" | "started" | "cancelled" | "gone"> {
  const { data, error } = await adminClient()
    .rpc("add_back", { p_user: memberId, p_group: groupId, p_removed: removedId, p_period: periodId })
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
  if (error) throw new Error(error.message);
  return data;
}

type EditAnswer = {
  answer: "saved" | "locked" | "stale" | "started" | "start_passed" | "court_unavailable" | "too_few" | "confirm";
  periods?: { id: string; people: number; starts: string; ends: string }[];
};

/**
 * Checks and saves an edit. `saved` is the group as it is now, read from the database, and `seen` is its `editedAt` from
 * when the form was opened. `confirmed` are the periods that may be cancelled with others in them.
 * Gives "locked" when nothing can change any more, and nothing at all when it is saved.
 */
export async function editGroup(
  memberId: string, groupId: string, saved: SavedGroup, seen: string | null, input: GroupInput, confirmed: string[],
): Promise<"locked" | Pick<EditResult, "errors" | "message" | "reload" | "ask">> {
  const openingHours = await hoursOf(input);
  const check = () => checkGroup(input, { openingHours, saved, now: new Date() });
  const { group, errors } = check();
  if (!group) return { errors };
  const { data, error } = await adminClient()
    .rpc("edit_group", {
      p_user: memberId, p_group: groupId, p_seen: seen, p_name: group.name, p_court: group.courtId, p_date: group.date,
      p_skill: group.skill, p_fee: group.fee, p_contact: group.contact, p_periods: group.periods, p_confirmed: confirmed,
    })
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
  if (error) throw new Error(error.message);
  const { answer, periods = [] } = data as EditAnswer;
  switch (answer) {
    case "saved": return {};
    case "locked": return "locked";
    case "stale": return { message: STALE, reload: true };
    case "started": return { message: JUST_STARTED, reload: true };
    case "start_passed": {
      const passed = check().errors;
      if (Object.keys(passed).length) return { errors: passed };
      throw new Error(answer);
    }
    case "court_unavailable": return { errors: { courtId: COURT_GONE } };
    case "too_few": {
      const people = new Map(periods.map((p) => [p.id, p.people]));
      return { errors: { periods: input.periods.map(({ id }) => (people.has(id!) ? { capacity: tooFew(people.get(id!)!) } : {})) } };
    }
    case "confirm": return { ask: periods.map((p) => ({ id: p.id, time: `${clock(p.starts)}–${clock(p.ends)}`, people: p.people })) };
  }
}

/** Cancels a whole group, for good. Twice is fine. */
export async function cancelGroup(memberId: string, groupId: string): Promise<"cancelled" | "started"> {
  const { data, error } = await adminClient().rpc("cancel_group", { p_user: memberId, p_group: groupId }).abortSignal(AbortSignal.timeout(TIMEOUT_MS));
  if (error) throw new Error(error.message);
  return data;
}

/** Hides a group from everyone outside it, or shows it again. Only for an Admin: ask `mayHide` first. Twice is fine. */
export async function setGroupHidden(adminId: string, groupId: string, hidden: boolean): Promise<"done" | "locked"> {
  const { data, error } = await adminClient()
    .rpc("set_group_hidden", { p_user: adminId, p_group: groupId, p_hidden: hidden })
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
  if (error) throw new Error(error.message);
  return data;
}
