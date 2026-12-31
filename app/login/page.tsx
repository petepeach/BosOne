import type { Metadata } from "next";
import Link from "next/link";
import { AccountPage, Note } from "@/components/account-page";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "เข้าสู่ระบบ" };

// Temporary: checks the password and sends unconfirmed accounts to confirm their email.
// Staying logged in, and the other ways to log in, come in their own tickets.
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ confirmed?: string }> }) {
  const { confirmed } = await searchParams;
  return (
    <AccountPage title="เข้าสู่ระบบ" back="/">
      {confirmed === "1" && <Note good>อีเมลนี้ยืนยันแล้ว เข้าสู่ระบบได้เลย</Note>}
      <LoginForm />
      <p className="center">
        ยังไม่มีบัญชี{" "}
        <Link href="/signup" className="text-link">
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
