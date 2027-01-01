import type { Metadata } from "next";
import { safePath } from "@/lib/return-to";
import { resetLinkWorks } from "@/lib/server/reset";
import { NewPassword } from "./new-password";

// The address holds a secret, so it is never passed on to another site.
export const metadata: Metadata = { title: "ตั้งรหัสผ่านใหม่", referrer: "no-referrer", robots: { index: false } };

type Params = Promise<{ token?: string | string[]; next?: string | string[] }>;

export default async function ResetLinkPage({ searchParams }: { searchParams: Params }) {
  const { token: given, next } = await searchParams;
  const token = typeof given === "string" ? given : "";
  return <NewPassword token={token} works={await resetLinkWorks(token)} next={safePath(next)} />;
}
