import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { AccountPage, Note } from "@/components/account-page";
import { signupOpen } from "@/lib/server/signup";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "สมัครด้วย username" };

export default async function SignupPage() {
  await connection();
  return (
    <AccountPage title="สมัครด้วย username" back="/login">
      {signupOpen() ? <SignupForm /> : <Note>ยังไม่เปิดให้สมัคร</Note>}
      <p className="center">
        มีบัญชีแล้ว{" "}
        <Link href="/login" className="text-link">
          กลับไป login
        </Link>
      </p>
    </AccountPage>
  );
}
