"use server";

import { revalidatePath } from "next/cache";
import { CANCEL_FAILED, CANCEL_STARTED, canEdit, EDIT_FAILED, savedGroup, type EditResult } from "@/lib/edit-rules";
import type { GroupErrors, GroupInput } from "@/lib/group-rules";
import { HIDE_FAILED, SHOW_FAILED } from "@/lib/hide-rules";
import { JOIN_FAILED, LEAVE_FAILED, refusedText } from "@/lib/join-rules";
import { checkGuest, type ManageResult } from "@/lib/manage-rules";
import { loginPath } from "@/lib/return-to";
import { getGroupDetails, mayHide, mayManage, maySee } from "@/lib/server/group-views";
import { addBack, addGuest, cancelGroup, createGroup, editGroup, isId, joinGroup, leaveGroup, removePerson, setGroupHidden } from "@/lib/server/groups";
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
export type JoinResult = { message?: string; next?: string; /** The page that is open does not exist for them any more, so Back must not return to it */ gone?: boolean };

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
    // Or an Admin hid the group. Then the page says that it does not exist.
    if (message === "unknown_period" || message === "unknown_group") refresh(groupId);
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
    if (answer === "left") {
      // Out of the last period of a hidden group, its page does not open any more. They did leave, also when this cannot be read.
      const open = await maySee(groupId, member).catch(() => true);
      return open ? {} : { next: "/groups", gone: true };
    }
    return { message: { started: "เริ่มแล้ว จึงออกไม่ได้", cancelled: "ถูกยกเลิกแล้ว จึงออกไม่ได้", organizer: LEAVE_FAILED }[answer] };
  } catch (error) {
    console.error("Leaving a group failed:", (error as Error).message);
    return { message: LEAVE_FAILED };
  }
}

function refreshManage(groupId: string) {
  revalidatePath(`/groups/${groupId}/manage`);
  revalidatePath(`/groups/${groupId}/edit`);
  refresh(groupId);
}

/** From `mayManage` here, or from the database when the rights ended a moment later */
const NOT_ALLOWED = "not_allowed";

/** Runs a change to the people of a group, for someone who may make it. `ids` must all be ids. */
async function manage(groupId: string, ids: unknown[], change: (memberId: string) => Promise<ManageResult>): Promise<ManageResult> {
  try {
    if (![groupId, ...ids].every(isId)) throw new Error("Bad request");
    const member = await getMember();
    if (!member) return { next: loginPath(`/groups/${groupId}/manage`) };
    if (!(await mayManage(groupId, member))) throw new Error(NOT_ALLOWED);
    const result = await change(member.id);
    refreshManage(groupId);
    return result;
  } catch (error) {
    const { message } = error as Error;
    console.error("Changing the people of a group failed:", message);
    // The periods changed while this page was open. With the new ones, the next press works.
    // Or the rights of an Admin ended. Then the page says that they may not open it, and the names are gone.
    if (message === "unknown_period" || message === NOT_ALLOWED) refreshManage(groupId);
    return { reason: "failed" };
  }
}

/** `guestId` is made by the form, and stays the same when it is sent again. */
export async function addGuestAction(groupId: string, guestId: string, typed: string, periodIds: string[]): Promise<ManageResult> {
  if (!Array.isArray(periodIds) || periodIds.length > 50) return { reason: "failed" };
  return manage(groupId, [guestId, ...periodIds], async (memberId) => {
    const { name, errors } = checkGuest(typed, periodIds);
    if (errors) return { errors };
    const refused = await addGuest(memberId, groupId, guestId, name, periodIds);
    return refused.length ? { refused } : {};
  });
}

/** `every`: out of every period that has not started, not only the one of this place. */
export async function removePersonAction(groupId: string, placeId: string, every: boolean): Promise<ManageResult> {
  return manage(groupId, [placeId], async (memberId) => {
    const answer = await removePerson(memberId, groupId, placeId, every === true);
    return answer === "removed" ? {} : { reason: answer === "organizer" ? "failed" : answer };
  });
}

export async function addBackAction(groupId: string, removedId: string, periodId: string): Promise<ManageResult> {
  return manage(groupId, [removedId, periodId], async (memberId) => {
    const answer = await addBack(memberId, groupId, removedId, periodId);
    return answer === "added" ? {} : { reason: answer };
  });
}

/** `seen` is the group's `editedAt` from when the form was opened. `confirmed`: see `EditResult.ask`. */
export async function editGroupAction(groupId: string, seen: string | null, input: GroupInput, confirmed: string[]): Promise<EditResult> {
  try {
    const goodSeen = seen === null || (typeof seen === "string" && seen.length < 50 && !Number.isNaN(Date.parse(seen)));
    if (!isId(groupId) || !goodSeen || !Array.isArray(confirmed) || confirmed.length > 50 || !confirmed.every(isId)) throw new Error("Bad request");
    const member = await getMember();
    if (!member) return { next: loginPath(`/groups/${groupId}/edit`), keep: true };
    const details = await getGroupDetails(groupId, member);
    if (!details?.canManage) throw new Error(NOT_ALLOWED);
    const result = canEdit(details.group)
      ? await editGroup(member.id, groupId, savedGroup(details.group, details.managedFor !== null), seen, input, confirmed)
      : "locked";
    if (result === "locked") {
      refreshManage(groupId);
      return { next: `/groups/${groupId}/manage` };
    }
    if (Object.keys(result).length) return result;
    refreshManage(groupId);
    return { next: `/groups/${groupId}/manage?saved=1` };
  } catch (error) {
    const { message } = error as Error;
    console.error("Editing a group failed:", message);
    if (message === NOT_ALLOWED) refreshManage(groupId);
    return { message: EDIT_FAILED };
  }
}

export async function cancelGroupAction(groupId: string): Promise<JoinResult> {
  try {
    if (!isId(groupId)) throw new Error("Bad request");
    const member = await getMember();
    if (!member) return { next: loginPath(`/groups/${groupId}/manage`) };
    if (!(await mayManage(groupId, member))) throw new Error(NOT_ALLOWED);
    const answer = await cancelGroup(member.id, groupId);
    refreshManage(groupId);
    return answer === "cancelled" ? { next: `/groups/${groupId}/manage?cancelled=1` } : { message: CANCEL_STARTED };
  } catch (error) {
    const { message } = error as Error;
    console.error("Cancelling a group failed:", message);
    if (message === NOT_ALLOWED) refreshManage(groupId);
    return { message: CANCEL_FAILED };
  }
}

/** Hides a group from everyone outside it, or shows it again. Only for an Admin. */
export async function setGroupHiddenAction(groupId: string, hidden: boolean): Promise<JoinResult> {
  try {
    if (!isId(groupId) || typeof hidden !== "boolean") throw new Error("Bad request");
    const member = await getMember();
    if (!member) return { next: loginPath(`/groups/${groupId}/manage`) };
    if (!(await mayHide(groupId, member))) throw new Error(NOT_ALLOWED);
    await setGroupHidden(member.id, groupId, hidden); // "locked": the page says why, now that it is new
    refreshManage(groupId);
    return {};
  } catch (error) {
    const { message } = error as Error;
    console.error("Hiding or showing a group failed:", message);
    if (message === NOT_ALLOWED) refreshManage(groupId);
    return { message: hidden === true ? HIDE_FAILED : SHOW_FAILED };
  }
}
