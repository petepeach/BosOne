"use server";

import type { GroupErrors, GroupInput } from "@/lib/group-rules";
import { createGroup } from "@/lib/server/groups";
import { currentMember, loginPath } from "@/lib/server/member";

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
    const member = await currentMember();
    if (!member) return { next: loginPath("/groups/new"), keep: true };
    const made = await createGroup(member.id, requestId, input);
    return "id" in made ? { next: `/groups/${made.id}/manage?created=1` } : { errors: made.errors };
  } catch (error) {
    console.error("Creating a group failed:", (error as Error).message);
    return { message: "สร้างก๊วนไม่สำเร็จ ลองอีกครั้ง" };
  }
}
