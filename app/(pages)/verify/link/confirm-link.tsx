"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { confirmLink, resendFromLink } from "@/app/account-actions";
import { AccountPage } from "@/components/account-page";
import { FailedNote, whyFailed } from "@/components/failed-note";
import { accountUses, FORGOT, SITE_UPDATED } from "@/lib/messages";
import { withNext } from "@/lib/return-to";

/**
 * Confirms from the browser, not while the page is made on the server: email scanners open links
 * by themselves, and would use up the link before the person presses it.
 */
export function ConfirmLink({ token, next }: { token: string; next?: string }) {
  const router = useRouter();
  const [state, setState] = useState<"checking" | "confirmed" | "old" | "failed">("checking");
  const [username, setUsername] = useState("");
  const [message, setMessage] = useState<string>();
  const [pending, startTransition] = useTransition();
  const started = useRef(false);

  const confirm = useCallback(() => {
    confirmLink(token).then(
      (confirmed) => {
        setUsername(confirmed ?? "");
        setState(confirmed ? "confirmed" : "old");
      },
      (error) => {
        setMessage(whyFailed(error, ""));
        setState("failed");
      },
    );
  }, [token]);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    confirm();
  }, [confirm]);

  if (state === "checking") {
    return (
      <AccountPage title="กำลังยืนยันอีเมล">
        <p role="status" className="soft">
          รอสักครู่
        </p>
      </AccountPage>
    );
  }
  if (state === "confirmed") {
    return (
      <AccountPage title="ยืนยันอีเมลแล้ว" lead={accountUses(username)}>
        <Link href={withNext("/login", next)} className="button primary">
          ไปหน้า login
        </Link>
        <p className="center" style={{ marginTop: 14 }}>
          <Link href={withNext("/forgot", next)} className="text-link">
            {FORGOT}
          </Link>
        </p>
      </AccountPage>
    );
  }
  if (state === "failed") {
    return (
      <AccountPage title="โหลดข้อมูลไม่สำเร็จ">
        {message === SITE_UPDATED ? (
          <FailedNote>{message}</FailedNote>
        ) : (
          <button
            type="button"
            className="button primary"
            onClick={() => {
              setState("checking");
              confirm();
            }}
          >
            ลองอีกครั้ง
          </button>
        )}
      </AccountPage>
    );
  }
  const sendNew = () => {
    if (pending) return;
    startTransition(async () => {
      try {
        const page = await resendFromLink(token, next);
        startTransition(() => router.push(page));
      } catch (error) {
        startTransition(() => setMessage(whyFailed(error, "ส่งอีเมลไม่สำเร็จ ลองอีกครั้ง")));
      }
    });
  };
  return (
    <AccountPage title="ลิงก์นี้ใช้ไม่ได้แล้ว" lead="ลิงก์อาจหมดอายุ หรือเคยใช้ไปแล้ว" back={withNext("/login", next)}>
      {message && <FailedNote>{message}</FailedNote>}
      <button type="button" className="button primary" aria-disabled={pending} onClick={sendNew}>
        {pending ? "กำลังส่ง" : "ส่งลิงก์ใหม่"}
      </button>
    </AccountPage>
  );
}
