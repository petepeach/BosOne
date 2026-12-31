import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { AccountPage, Note } from "@/components/account-page";
import { safePath, withNext } from "@/lib/return-to";
import { signupOpen } from "@/lib/server/signup";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "สมัครด้วย username" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  await connection();
  const next = safePath((await searchParams).next);
  return (
    <AccountPage title="สมัครด้วย username" back={withNext("/login", next)}>
      {signupOpen() ? <SignupForm next={next} /> : <Note>ยังไม่เปิดให้สมัคร</Note>}
      <p className="center">
        มีบัญชีแล้ว{" "}
        <Link href={withNext("/login", next)} className="text-link">
          กลับไป login
        </Link>
      </p>
    </AccountPage>
  );
}
