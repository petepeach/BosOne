import { checkGroup, COURT_GONE, type Group, type GroupErrors, type GroupInput } from "@/lib/group-rules";
import { adminClient } from "./supabase";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const isId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** Saves a checked group. The same request twice gives the same group. */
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

/** Checks and saves what a member sent. `organizerId` must come from their login, never from the form. */
export async function createGroup(
  organizerId: string, requestId: unknown, input: GroupInput,
): Promise<{ id: string } | { errors: GroupErrors }> {
  if (!isId(requestId)) throw new Error("Bad request id");
  // Without the clock first: a second try after a lost answer must find its group, even if it has started by now.
  const { group, errors } = checkGroup(input);
  if (!group) return { errors: { ...errors, ...checkGroup(input, new Date()).errors } };

  const { data, error } = await saveGroup(organizerId, requestId, group);
  if (error?.message === "court_unavailable") return { errors: { courtId: COURT_GONE } };
  if (error?.message === "start_passed") {
    const passed = checkGroup(input, new Date()).errors;
    if (Object.keys(passed).length) return { errors: passed };
  }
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
