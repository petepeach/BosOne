import { connection } from "next/server";
import { notFound } from "next/navigation";
import { AccountPage } from "@/components/account-page";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { requireMember } from "@/lib/server/member";
import { DemoForm } from "./demo-form";

// Temporary, and only open where TEST_PAGES is "yes": shows what happens to a form when login ends.
// Remove it when a real form needs login.
export default async function DemoFormPage() {
  await connection();
  if (process.env.TEST_PAGES !== "yes") notFound();
  const member = await requireMember("/demo-form");
  return (
    <AccountPage title="ฟอร์มทดสอบ">
      <ReloadOnReturn />
      <DemoForm owner={member.id} />
    </AccountPage>
  );
}
