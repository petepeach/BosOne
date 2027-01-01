"use server";

import { revalidatePath } from "next/cache";
import type { GroupErrors, GroupInput } from "@/lib/group-rules";
import { JOIN_FAILED, LEAVE_FAILED, refusedText } from "@/lib/join-rules";
import { checkGuest, type ManageResult } from "@/lib/manage-rules";
import { loginPath } from "@/lib/return-to";
import { mayManage } from "@/lib/server/group-views";
import { addBack, addGuest, createGroup, isId, joinGroup, leaveGroup, removePerson } from "@/lib/server/groups";
import { getMember } from "@/lib/server/member";

export type CreateResult = {
  errors?: GroupErrors;
  message?: string;
  /** The page to open next */
  next?: string;
  /** Keep what was typed, because the person comes back to the form */
  keep?: boolean;
};

export async function createGroupAction(requestId: string, input: GroupInput): Promise<CreateResult> {
  try {
    const member = await getMember();
    if (!member) return { next: loginPath("/groups/new", "create"), keep: true };
    const made = await createGroup(member.id, requestId, input);
    if (!("id" in made)) return { errors: made.errors };
    // Or Back shows the lists this browser kept, without the new group
    revalidatePath("/groups");
    revalidatePath("/my-groups");
    return { next: `/groups/${made.id}/manage?created=${made.unchanged ? "before" : "1"}` };
  } catch (error) {
    console.error("Creating a group failed:", (error as Error).message);
    return { message: "สร้างก๊วนไม่สำเร็จ ลองอีกครั้ง" };
  }
}

/** Nothing in it means that it worked. */
export type JoinResult = { message?: string; next?: string };

/** So that the page that is open, and the lists behind it, show the new numbers */
function refresh(groupId: string) {
  revalidatePath(`/groups/${groupId}`);
  revalidatePath("/groups");
  revalidatePath("/my-groups");
}

/**
 * `chosen` keeps the choice while a guest logs in. They are not joined by that: they press again.
 * It is empty for a group with one period, where there is nothing to choose.
 */
export async function joinGroupAction(groupId: string, periodIds: string[], chosen = ""): Promise<JoinResult> {
  try {
    if (!isId(groupId) || !Array.isArray(periodIds) || periodIds.length > 50 || !periodIds.every(isId)) throw new Error("Bad request");
    const member = await getMember();
    if (!member) {
      const join = typeof chosen === "string" && /^[\d.]{1,250}$/.test(chosen) ? `?join=${chosen}` : "";
      return { next: loginPath(`/groups/${groupId}${join}`, "join") };
    }
    const refused = await joinGroup(member.id, groupId, periodIds);
    refresh(groupId);
    return refused.length ? { message: refusedText(refused, Boolean(chosen)) } : {};
  } catch (error) {
    const { message } = error as Error;
    console.error("Joining a group failed:", message);
    // The organizer changed the periods while this page was open. With the new ones, the next press works.
    if (message === "unknown_period") refresh(groupId);
    return { message: JOIN_FAILED };
  }
}

/** Without a period: every period that has not started. */
export async function leaveGroupAction(groupId: string, periodId: string | null): Promise<JoinResult> {
  try {
    if (!isId(groupId) || !(periodId === null || isId(periodId))) throw new Error("Bad request");
    const member = await getMember();
    if (!member) return { next: loginPath(`/groups/${groupId}`) };
    const answer = await leaveGroup(member.id, groupId, periodId);
    refresh(groupId);
    return answer === "left" ? {} : { message: answer === "started" ? "เริ่มแล้ว จึงออกไม่ได้" : LEAVE_FAILED };
  } catch (error) {
    console.error("Leaving a group failed:", (error as Error).message);
    return { message: LEAVE_FAILED };
  }
}

function refreshManage(groupId: string) {
  revalidatePath(`/groups/${groupId}/manage`);
  refresh(groupId);
}

/** Runs a change to the people of a group, for someone who may make it. `ids` must all be ids. */
async function manage(groupId: string, ids: unknown[], change: () => Promise<ManageResult>): Promise<ManageResult> {
  try {
    if (![groupId, ...ids].every(isId)) throw new Error("Bad request");
    const member = await getMember();
    if (!member) return { next: loginPath(`/groups/${groupId}/manage`) };
    if (!(await mayManage(groupId, member.id))) throw new Error("Not allowed");
    const result = await change();
    refreshManage(groupId);
    return result;
  } catch (error) {
    const { message } = error as Error;
    console.error("Changing the people of a group failed:", message);
    // The periods changed while this page was open. With the new ones, the next press works.
    if (message === "unknown_period") refreshManage(groupId);
    return { reason: "failed" };
  }
}

/** `guestId` is made by the form, and stays the same when it is sent again. */
export async function addGuestAction(groupId: string, guestId: string, typed: string, periodIds: string[]): Promise<ManageResult> {
  if (!Array.isArray(periodIds) || periodIds.length > 50) return { reason: "failed" };
  return manage(groupId, [guestId, ...periodIds], async () => {
    const { name, errors } = checkGuest(typed, periodIds);
    if (errors) return { errors };
    const refused = await addGuest(groupId, guestId, name, periodIds);
    return refused.length ? { refused } : {};
  });
}

/** `every`: out of every period that has not started, not only the one of this place. */
export async function removePersonAction(groupId: string, placeId: string, every: boolean): Promise<ManageResult> {
  return manage(groupId, [placeId], async () => {
    const answer = await removePerson(groupId, placeId, every === true);
    return answer === "removed" ? {} : { reason: answer === "organizer" ? "failed" : answer };
  });
}

export async function addBackAction(groupId: string, removedId: string, periodId: string): Promise<ManageResult> {
  return manage(groupId, [removedId, periodId], async () => {
    const answer = await addBack(groupId, removedId, periodId);
    return answer === "added" ? {} : { reason: answer };
  });
}
