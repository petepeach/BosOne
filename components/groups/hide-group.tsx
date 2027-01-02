"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { JoinResult } from "@/app/group-actions";
import { FailedNote, whyFailed } from "@/components/failed-note";
import { useReady } from "@/components/use-ready";
import { HIDDEN, HIDE_FAILED, hideQuestion, SHOW_FAILED, SHOWN_NOW, WHO_SEES } from "@/lib/hide-rules";
import { AskButton } from "./ask-button";
import "./hide-group.css";

type SetHidden = (groupId: string, hidden: boolean) => Promise<JoinResult>;

/** For an Admin: the button that hides a group, with its question. */
export function HideGroup({ groupId, managedFor, hidden, setHidden }: {
  groupId: string;
  /** The name of the organizer, or null when that is this Admin */
  managedFor: string | null;
  hidden: boolean;
  setHidden: SetHidden;
}) {
  return (
    <AskButton
      label="ซ่อนก๊วน" no="ไม่ซ่อน" possible={!hidden} change={() => setHidden(groupId, true)} failed={HIDE_FAILED} {...hideQuestion(managedFor)}
    />
  );
}

/** Tells an Admin that a group is hidden. With `setHidden` also the button to show it again, which does not ask first. */
export function HiddenBox({ groupId, hidden, setHidden }: { groupId: string; hidden: boolean; setHidden?: SetHidden }) {
  const router = useRouter();
  // Presses before the page's script runs would be lost
  const ready = useReady();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string>();
  const [shown, setShown] = useState(false);
  const place = useRef<HTMLDivElement>(null);

  // The button that was pressed is gone, here or at the end of the page, so the keyboard and screen readers go on here.
  const before = useRef(hidden);
  useEffect(() => {
    if (before.current === hidden) return;
    before.current = hidden;
    place.current?.focus({ preventScroll: !hidden });
  }, [hidden]);
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(false), 3000);
    return () => clearTimeout(timer);
  }, [shown]);

  const show = () => {
    if (pending || !setHidden) return;
    setMessage(undefined);
    startTransition(async () => {
      let result: JoinResult;
      try {
        result = await setHidden(groupId, false);
      } catch (error) {
        result = { message: whyFailed(error, SHOW_FAILED) };
      }
      startTransition(() => {
        setMessage(result.message);
        if (result.next) router.push(result.next);
        else if (!result.message) setShown(true);
      });
    });
  };
  return (
    <div ref={place} tabIndex={-1} className={hidden ? "hidden-box" : "hidden-box none"}>
      {hidden && (
        <section className="card">
          <p>
            <b className="hidden-label">{HIDDEN}</b> {WHO_SEES}
          </p>
          {setHidden && (
            <button type="button" className="button" disabled={!ready} aria-disabled={pending} onClick={show}>
              {pending ? "กำลังบันทึก" : "แสดงอีกครั้ง"}
            </button>
          )}
          {message && <FailedNote>{message}</FailedNote>}
        </section>
      )}
      <div role="status">{shown && !hidden && <p className="short-message">{SHOWN_NOW}</p>}</div>
    </div>
  );
}
