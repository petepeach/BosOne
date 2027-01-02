"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { resend } from "@/app/account-actions";
import { FailedNote, whyFailed } from "@/components/failed-note";
import { withNext } from "@/lib/return-to";

/**
 * Counts down, then shows the button. The server also refuses to send too early.
 * `timer` is an object so that every answer from the server restarts the countdown, even with the same number.
 */
export function ResendButton({ timer, next }: { timer: { seconds: number }; next?: string }) {
  const router = useRouter();
  const [until, setUntil] = useState<number | null>(null);
  const [left, setLeft] = useState(timer.seconds);
  const [lastTimer, setLastTimer] = useState(timer);
  const [message, setMessage] = useState<string>();
  const [pending, startTransition] = useTransition();
  if (timer !== lastTimer) {
    setLastTimer(timer);
    setLeft(timer.seconds);
    setUntil(null);
  }

  // Uses the clock, because browsers slow down timers in a tab nobody is looking at.
  useEffect(() => {
    if (left <= 0) return;
    const end = until ?? Date.now() + left * 1000;
    const tick = setTimeout(() => {
      setUntil(end);
      setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    }, 1000);
    return () => clearTimeout(tick);
  }, [left, until]);

  if (left > 0) return <p className="soft">ส่งอีเมลอีกครั้งได้ใน {left} วินาที</p>;
  const send = () => {
    if (pending) return;
    startTransition(async () => {
      try {
        const known = await resend(next);
        startTransition(() => {
          setMessage(undefined);
          if (known) router.refresh();
          else router.push(withNext("/login", next));
        });
      } catch (error) {
        startTransition(() => setMessage(whyFailed(error, "ส่งอีเมลไม่สำเร็จ ลองอีกครั้ง")));
      }
    });
  };
  return (
    <>
      {message && <FailedNote>{message}</FailedNote>}
      <button type="button" className="button" aria-disabled={pending} onClick={send}>
        {pending ? "กำลังส่ง" : "ส่งอีเมลอีกครั้ง"}
      </button>
    </>
  );
}
