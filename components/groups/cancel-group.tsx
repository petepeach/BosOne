"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import type { JoinResult } from "@/app/group-actions";
import { Note } from "@/components/account-page";
import { CANCEL_FAILED } from "@/lib/edit-rules";

const never = () => () => {};

/** The button that cancels a whole group, with its question. `possible` ends when the first period starts; what went wrong stays in sight. */
export function CancelGroup({ groupId, managedFor, possible, cancel }: {
  groupId: string;
  /** The name of the organizer, when an Admin does this for them */
  managedFor: string | null;
  possible: boolean;
  cancel: (groupId: string) => Promise<JoinResult>;
}) {
  const router = useRouter();
  // Presses before the page's script runs would be lost
  const ready = useSyncExternalStore(never, () => true, () => false);
  const [message, setMessage] = useState<string>();
  const [pending, startTransition] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const news = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) news.current?.scrollIntoView({ block: "nearest" });
  }, [message]);

  const onYes = () => {
    if (pending) return;
    setMessage(undefined);
    startTransition(async () => {
      let result: JoinResult;
      try {
        result = await cancel(groupId);
      } catch {
        result = { message: CANCEL_FAILED };
      }
      startTransition(() => {
        dialog.current?.close();
        setMessage(result.message);
        // At the top, where it says that the group is cancelled
        if (result.next) router.replace(result.next);
      });
    });
  };
  return (
    <>
      {message && <div ref={news}><Note>{message}</Note></div>}
      {possible && (
        <button
          type="button" className="button danger" disabled={!ready} aria-disabled={pending}
          onClick={(event) => {
            event.currentTarget.focus(); // Safari does not do this on a press, and closing the question returns to it
            dialog.current?.showModal();
          }}
        >
          ยกเลิกก๊วน
        </button>
      )}
      {/* A press on the dark area around the question lands on the dialog itself. */}
      <dialog
        ref={dialog} className="confirm" aria-labelledby="cancel-title" aria-describedby="cancel-detail"
        onCancel={(event) => pending && event.preventDefault()}
        onClick={(event) => event.target === event.currentTarget && !pending && event.currentTarget.close()}
      >
        <div>
          <h2 id="cancel-title">{managedFor === null ? "ยกเลิกก๊วนนี้?" : `ยกเลิกก๊วนของ${managedFor}?`}</h2>
          <p id="cancel-detail">เปิดกลับไม่ได้ และ BOS ยังไม่ส่งแจ้งเตือน</p>
          <div className="confirm-buttons">
            <button type="button" className="button danger" aria-disabled={pending} onClick={onYes}>
              {pending ? "กำลังบันทึก" : "ยกเลิกก๊วน"}
            </button>
            <button type="button" className="button" aria-disabled={pending} onClick={() => !pending && dialog.current?.close()}>
              ไม่ยกเลิก
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
