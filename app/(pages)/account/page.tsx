import type { Metadata } from "next";
import Link from "next/link";
import "@/components/account.css";
import { Icon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { ADMIN_COURTS } from "@/lib/admin-courts";
import { WAYS } from "@/lib/outside-login";
import { outsideAccount, requireMember } from "@/lib/server/member";
import { initial } from "@/lib/initial";
import { LogoutButton } from "./logout-button";

export const metadata: Metadata = { title: "บัญชีของฉัน" };

export default async function MyAccountPage() {
  const member = await requireMember("/account", "account");
  const method = member.username ? `Username: ${member.username}` : WAYS[(await outsideAccount())!.way];
  return (
    <>
      <ReloadOnReturn />
      <PageHeader>
        <h1>บัญชีของฉัน</h1>
      </PageHeader>
      <div className="wrap">
        <div className="content account">
          <section className="card">
            <div className="who">
              <span className="avatar" aria-hidden="true">
                {initial(member.display_name)}
              </span>
              <p>
                <span className="soft">ชื่อที่แสดง</span>
                <strong>{member.display_name}</strong>
              </p>
            </div>
            <p className="method">
              <span className="soft">วิธี login</span>
              <span>{method}</span>
            </p>
          </section>
          <nav className="card rows" aria-label="จัดการบัญชี">
            {member.is_admin && (
              <Link href={ADMIN_COURTS} className="row">
                ดูแลข้อมูลสนาม
                <Icon name="next" />
              </Link>
            )}
            <Link href="/account/name" className="row">
              แก้ชื่อที่แสดง
              <Icon name="next" />
            </Link>
            <Link href="/privacy" className="row">
              นโยบายความเป็นส่วนตัว
              <Icon name="next" />
            </Link>
          </nav>
          <div className="leave">
            <LogoutButton />
            <Link href="/account/delete" className="text-link">
              ลบบัญชี
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
