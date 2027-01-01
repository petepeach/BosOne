import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountPage, Note } from "@/components/account-page";
import { Icon } from "@/components/icons";
import { safePath, withNext } from "@/lib/return-to";
import { pendingSignup } from "@/lib/server/signup";
import { MAILS_PER_DAY } from "@/lib/signup-limits";
import { maskEmail } from "@/lib/signup-rules";
import { ResendButton } from "./resend-button";

export const metadata: Metadata = { title: "ยืนยันอีเมล" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safePath((await searchParams).next);
  const pending = await pendingSignup();
  if (!pending) redirect(withNext("/login", next));
  // Says the same for every address, so it tells nothing about who has an account.
  const full = pending.sent_today >= MAILS_PER_DAY;
  const sent = pending.mail_status === "sent";
  return (
    <AccountPage
      title="ไปกดลิงก์ในอีเมล"
      lead={sent ? "เราส่งลิงก์ยืนยันไปที่" : "เราจะส่งลิงก์ยืนยันไปที่"}
      back={withNext("/signup", next)}
    >
      <p className="mailbox">
        <Icon name="mail" />
        <span>{maskEmail(pending.email)}</span>
      </p>
      {pending.mail_status === "failed" && <Note>ส่งอีเมลไม่สำเร็จ เพราะระบบส่งอีเมลขัดข้อง กดส่งอีกครั้งได้เลย</Note>}
      {pending.mail_status === "waiting" && !full && (
        <Note>เพิ่งส่งอีเมลไปที่อยู่นี้ รอให้ครบเวลาแล้วกดส่งอีกครั้ง ลิงก์ในฉบับก่อนอาจใช้ไม่ได้</Note>
      )}
      {sent && <p className="soft">ถ้าไม่เจอ ลองดูในอีเมลขยะ</p>}
      {full ? (
        <Note>วันนี้ส่งอีเมลไปที่อยู่นี้ครบจำนวนแล้ว ขอใหม่ได้พรุ่งนี้</Note>
      ) : (
        <ResendButton timer={{ seconds: pending.wait_seconds }} next={next} />
      )}
      <Link href={withNext("/login", next)} className="button primary">
        ไปหน้า login
      </Link>
      <p className="center">
        อีเมลไม่ถูก?{" "}
        <Link href={withNext("/signup", next)} className="text-link">
          สมัครใหม่
        </Link>
      </p>
    </AccountPage>
  );
}
