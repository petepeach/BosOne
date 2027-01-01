import type { Metadata } from "next";
import Link from "next/link";
import { AccountPage } from "@/components/account-page";
import { safePath, withNext } from "@/lib/return-to";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "ลืมรหัสผ่าน" };

export default async function ForgotPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safePath((await searchParams).next);
  return (
    <AccountPage title="ลืมรหัสผ่าน" lead="ใส่อีเมลที่ใช้สมัครแบบ username" back={withNext("/login", next)}>
      <ForgotForm next={next} />
      <p className="center">
        <Link href={withNext("/login", next)} className="text-link">
          กลับไป login
        </Link>
      </p>
    </AccountPage>
  );
}
