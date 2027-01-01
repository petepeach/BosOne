import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccountPage } from "@/components/account-page";
import { WAYS } from "@/lib/outside-login";
import { safePath, withNext } from "@/lib/return-to";
import { outsideAccount } from "@/lib/server/member";
import { FirstNameForm } from "./first-name-form";

export const metadata: Metadata = { title: "ตั้งชื่อที่แสดง" };

export default async function FirstNamePage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safePath((await searchParams).next);
  const account = await outsideAccount();
  // Right after saving, this page is drawn once more while the form already opens the next one. Leave that to the form.
  if (!(await headers()).has("next-action")) {
    if (!account) redirect(withNext("/login", next));
    if (account.named) redirect(withNext("/login/name/done", next));
  }
  const title = (
    <>
      <span className="keep">ให้คนในก๊วน</span> <span className="keep">เรียกคุณว่าอะไร</span>
    </>
  );
  return (
    <AccountPage title={title} lead={account?.given_name ? `เราใส่ชื่อจาก ${WAYS[account.way]} ไว้ให้ เปลี่ยนเป็นชื่อเล่นได้` : undefined}>
      <FirstNameForm name={account?.given_name ?? ""} owner={account?.id ?? ""} next={next} />
    </AccountPage>
  );
}
