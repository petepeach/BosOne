"use client";

import type { JoinResult } from "@/app/group-actions";
import { CANCEL_FAILED } from "@/lib/edit-rules";
import { AskButton } from "./ask-button";

/** The button that cancels a whole group. `possible` ends when the first period starts. */
export function CancelGroup({ groupId, managedFor, possible, cancel }: {
  groupId: string;
  /** The name of the organizer, when an Admin does this for them */
  managedFor: string | null;
  possible: boolean;
  cancel: (groupId: string) => Promise<JoinResult>;
}) {
  return (
    <AskButton
      label="ยกเลิกก๊วน" no="ไม่ยกเลิก" danger possible={possible} change={() => cancel(groupId)} failed={CANCEL_FAILED}
      title={managedFor === null ? "ยกเลิกก๊วนนี้?" : `ยกเลิกก๊วนของ${managedFor}?`}
      detail="เปิดกลับไม่ได้ และ BOS ยังไม่ส่งแจ้งเตือน"
    />
  );
}
