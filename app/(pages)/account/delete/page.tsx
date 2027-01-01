import type { Metadata } from "next";
import "@/components/account.css";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { requireMember } from "@/lib/server/member";
import { FormHeader } from "../form-header";
import { DeleteForm } from "./delete-form";

export const metadata: Metadata = { title: "ลบบัญชี" };

// What happens to groups is added here together with the rules for them, in its own ticket.
export default async function DeleteAccountPage() {
  await requireMember("/account/delete", "account");
  return (
    <>
      <ReloadOnReturn />
      <FormHeader title="ลบบัญชีของคุณ?" lead="ลบแล้วเปิดกลับไม่ได้" />
      <div className="wrap">
        <div className="content account">
          <section className="card results">
            <h2>สิ่งที่จะเกิดขึ้น</h2>
            <ul>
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
