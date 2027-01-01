import type { Metadata } from "next";
import Link from "next/link";
import { setCourtHiddenAction } from "@/app/admin-court-actions";
import { AdminHeader } from "@/components/admin/admin-header";
import { CourtList } from "@/components/admin/court-list";
import { CannotOpen } from "@/components/cannot-open";
import { Icon } from "@/components/icons";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { ADMIN_COURTS } from "@/lib/admin-courts";
import { getAllCourts } from "@/lib/server/admin-courts";
import { requireMember } from "@/lib/server/member";

export const metadata: Metadata = { title: "ดูแลข้อมูลสนาม" };

export default async function AdminCourtsPage() {
  const member = await requireMember(ADMIN_COURTS);
  if (!member.is_admin) return <CannotOpen reason="no-permission" />;
  return (
    <>
      <ReloadOnReturn />
      <AdminHeader title="ดูแลข้อมูลสนาม" back="/account">
        <Link href={`${ADMIN_COURTS}/new`} className="button primary">
          <Icon name="plus" />
          เพิ่มสนาม
        </Link>
      </AdminHeader>
      <CourtList courts={await getAllCourts()} setHidden={setCourtHiddenAction} />
    </>
  );
}
