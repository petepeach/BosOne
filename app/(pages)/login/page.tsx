import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccountPage, Note } from "@/components/account-page";
import { reasonText, safePath, withNext } from "@/lib/return-to";
import { getMember } from "@/lib/server/member";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "เข้าสู่ระบบ" };

type Params = Partial<Record<"confirmed" | "reset" | "next" | "for", string | string[]>>;

// The other ways to log in come in their own tickets.
export default async function LoginPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const next = safePath(params.next);
  // Right after a login this page is drawn once more, while the form already opens the next page. Leave that to the form.
  const justLoggedIn = (await headers()).has("next-action");
  if (!justLoggedIn && (await getMember())) redirect(next ?? "/");
  return (
    <AccountPage title="เข้าสู่ระบบ" lead={reasonText(params.for)} back="/">
      {params.confirmed === "1" && <Note good>อีเมลนี้ยืนยันแล้ว เข้าสู่ระบบได้เลย</Note>}
      {params.reset === "1" && <Note good>ตั้งรหัสผ่านใหม่แล้ว เข้าสู่ระบบด้วยรหัสใหม่ได้เลย</Note>}
      <LoginForm next={next} />
      <p className="center">
        ยังไม่มีบัญชี{" "}
        <Link href={withNext("/signup", next)} className="text-link">
          สมัครด้วย username
        </Link>
      </p>
      <p className="center soft">
        อ่าน{" "}
        <Link href="/privacy" className="text-link">
          นโยบายความเป็นส่วนตัว
        </Link>{" "}
        ก่อนสมัคร
      </p>
    </AccountPage>
  );
}
