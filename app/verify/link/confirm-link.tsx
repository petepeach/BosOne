"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { confirmLink, resendFromLink } from "@/app/account-actions";
import { AccountPage, Note } from "@/components/account-page";
import { withNext } from "@/lib/return-to";

/**
 * Confirms from the browser, not while the page is made on the server: email scanners open links
 * by themselves, and would use up the link before the person presses it.
 */
export function ConfirmLink({ token, next }: { token: string; next?: string }) {
  const router = useRouter();
  const [state, setState] = useState<"checking" | "confirmed" | "old" | "failed">("checking");
  const [sendFailed, setSendFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const started = useRef(false);

  const confirm = useCallback(() => {
    confirmLink(token).then(
      (ok) => setState(ok ? "confirmed" : "old"),
      () => setState("failed"),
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
      <AccountPage title="ยืนยันอีเมลแล้ว" lead="เข้าสู่ระบบด้วย username และรหัสผ่านที่ตั้งไว้ได้เลย">
        <Link href={withNext("/login", next)} className="button primary">
          ไปหน้า login
        </Link>
      </AccountPage>
    );
  }
  if (state === "failed") {
    return (
      <AccountPage title="โหลดข้อมูลไม่สำเร็จ">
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
      </AccountPage>
    );
  }
  const sendNew = () => {
    if (pending) return;
    startTransition(async () => {
      try {
        const page = await resendFromLink(token, next);
        startTransition(() => router.push(page));
      } catch {
        startTransition(() => setSendFailed(true));
      }
    });
  };
  return (
    <AccountPage title="ลิงก์นี้ใช้ไม่ได้แล้ว" lead="ลิงก์อาจหมดอายุ หรือเคยใช้ไปแล้ว" back={withNext("/login", next)}>
      {sendFailed && <Note>ส่งอีเมลไม่สำเร็จ ลองอีกครั้ง</Note>}
      <button type="button" className="button primary" aria-disabled={pending} onClick={sendNew}>
        {pending ? "กำลังส่ง" : "ส่งลิงก์ใหม่"}
      </button>
    </AccountPage>
  );
}
