"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { resend } from "@/app/account-actions";
import { Note } from "@/components/account-page";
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
  const [failed, setFailed] = useState(false);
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
          setFailed(false);
          if (known) router.refresh();
          else router.push(withNext("/login", next));
        });
      } catch {
        startTransition(() => setFailed(true));
      }
    });
  };
  return (
    <>
      {failed && <Note>ส่งอีเมลไม่สำเร็จ ลองอีกครั้ง</Note>}
      <button type="button" className="button" aria-disabled={pending} onClick={send}>
        {pending ? "กำลังส่ง" : "ส่งอีเมลอีกครั้ง"}
      </button>
    </>
  );
}
