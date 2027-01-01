"use server";

import { revalidatePath } from "next/cache";
import type { GroupErrors, GroupInput } from "@/lib/group-rules";
import { loginPath } from "@/lib/return-to";
import { createGroup } from "@/lib/server/groups";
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
    revalidatePath("/groups"); // or Back shows the list this browser kept, without the new group
    return { next: `/groups/${made.id}/manage?created=${made.unchanged ? "before" : "1"}` };
  } catch (error) {
    console.error("Creating a group failed:", (error as Error).message);
    return { message: "สร้างก๊วนไม่สำเร็จ ลองอีกครั้ง" };
  }
}
