import { checkGroup, COURT_GONE, type Group, type GroupErrors, type GroupInput } from "@/lib/group-rules";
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

export type ManagedGroup = {
  name: string;
  organizerId: string;
  date: string;
  court: { name: string; district: string };
  periods: { id: string; starts: string; ends: string; courts: number; capacity: number; people: { count: number }[] }[];
};

/** For the organizer's page only. Check who asks before showing any of it. */
export async function getGroup(id: string): Promise<ManagedGroup | null> {
  const { data, error } = await adminClient()
    .from("groups")
    .select(
      `name, organizerId:organizer_id, date:play_date, court:courts!inner(name, district),
       periods:group_periods(id, starts, ends, courts, capacity, people:group_people(count))`,
    )
    .eq("id", id)
    .order("starts", { referencedTable: "group_periods" })
    .maybeSingle()
    .overrideTypes<ManagedGroup, { merge: false }>();
  if (error) throw new Error(`Reading a group failed: ${error.message}`);
  return data;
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
export async function leaveGroup(memberId: string, groupId: string, periodId: string | null): Promise<"left" | "started" | "organizer"> {
  const { data, error } = await adminClient()
    .rpc("leave_group", { p_user: memberId, p_group: groupId, p_period: periodId })
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
  if (error) throw new Error(error.message);
  return data;
}
