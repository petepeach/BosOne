import type { Metadata } from "next";
import "@/components/account.css";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { requireMember } from "@/lib/server/member";
import { FormHeader } from "../form-header";
import { NameForm } from "./name-form";

export const metadata: Metadata = { title: "แก้ชื่อที่แสดง" };

export default async function NamePage() {
  const member = await requireMember("/account/name", "account");
  return (
    <>
      <ReloadOnReturn />
      <FormHeader title="แก้ชื่อที่แสดง" />
      <div className="wrap">
        <div className="content account">
          <NameForm name={member.display_name} owner={member.id} />
        </div>
      </div>
    </>
  );
}
