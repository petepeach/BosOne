"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import type { JoinResult } from "@/app/group-actions";
import { FailedNote, whyFailed } from "@/components/failed-note";
import { useReady } from "@/components/use-ready";

/** A button that changes the whole group, with its question. What went wrong stays in sight, also when the button is gone. */
export function AskButton({ label, title, detail, no, danger = false, possible, change, failed }: {
  /** On the button, and for "yes" */
  label: string;
  title: string;
  detail: string;
  no: string;
  danger?: boolean;
  possible: boolean;
  change: () => Promise<JoinResult>;
  /** Said when no answer came back */
  failed: string;
}) {
  const router = useRouter();
  const id = useId();
  // Presses before the page's script runs would be lost
  const ready = useReady();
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
        result = await change();
      } catch (error) {
        result = { message: whyFailed(error, failed) };
      }
      startTransition(() => {
        dialog.current?.close();
        setMessage(result.message);
        // At the top, where it says what happened
        if (result.next) router.replace(result.next);
      });
    });
  };
  return (
    <>
      {message && <div ref={news}><FailedNote>{message}</FailedNote></div>}
      {possible && (
        <button
          type="button" className={danger ? "button danger" : "button"} disabled={!ready} aria-disabled={pending}
          onClick={(event) => {
            event.currentTarget.focus(); // Safari does not do this on a press, and closing the question returns to it
            dialog.current?.showModal();
          }}
        >
          {label}
        </button>
      )}
      {/* A press on the dark area around the question lands on the dialog itself. */}
      <dialog
        ref={dialog} className="confirm" aria-labelledby={`${id}-title`} aria-describedby={`${id}-detail`}
        onCancel={(event) => pending && event.preventDefault()}
        onClick={(event) => event.target === event.currentTarget && !pending && event.currentTarget.close()}
      >
        <div>
          <h2 id={`${id}-title`}>{title}</h2>
          <p id={`${id}-detail`}>{detail}</p>
          <div className="confirm-buttons">
            <button type="button" className={danger ? "button danger" : "button primary"} aria-disabled={pending} onClick={onYes}>
              {pending ? "กำลังบันทึก" : label}
            </button>
            <button type="button" className="button" aria-disabled={pending} onClick={() => !pending && dialog.current?.close()}>
              {no}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
