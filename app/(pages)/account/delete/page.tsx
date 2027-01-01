import type { Metadata } from "next";
import "@/components/account.css";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { groupEffects } from "@/lib/delete-account";
import { gaveContact, getMyGroups } from "@/lib/server/group-views";
import { requireMember } from "@/lib/server/member";
import { FormHeader } from "../form-header";
import { DeleteForm } from "./delete-form";

export const metadata: Metadata = { title: "ลบบัญชี" };

export default async function DeleteAccountPage() {
  const member = await requireMember("/account/delete", "account");
  const [groups, hasContact] = await Promise.all([getMyGroups(member), gaveContact(member.id)]);
  return (
    <>
      <ReloadOnReturn />
      <FormHeader title="ลบบัญชีของคุณ?" lead="ลบแล้วเปิดกลับไม่ได้" />
      <div className="wrap">
        <div className="content account">
          <section className="card results">
            <h2>สิ่งที่จะเกิดขึ้น</h2>
            <ul>
              {groupEffects({ ...groups, hasContact }).map((text) => (
                <li key={text}>{text}</li>
              ))}
              <li>ข้อมูลบัญชีของคุณจะถูกลบ เช่น ชื่อที่แสดงและอีเมล</li>
              <li>คุณจะออกจากระบบในทุกเครื่อง</li>
            </ul>
          </section>
          <DeleteForm />
        </div>
      </div>
    </>
  );
}
