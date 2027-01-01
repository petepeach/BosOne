import type { Metadata } from "next";
import { saveCourtAction } from "@/app/admin-court-actions";
import { AdminHeader } from "@/components/admin/admin-header";
import { CourtForm } from "@/components/admin/court-form";
import { CannotOpen } from "@/components/cannot-open";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { ADMIN_COURTS } from "@/lib/admin-courts";
import { requireMember } from "@/lib/server/member";
import { thaiToday } from "@/lib/thai-date";

export const metadata: Metadata = { title: "เพิ่มสนาม" };

export default async function NewCourtPage() {
  const member = await requireMember(`${ADMIN_COURTS}/new`);
  if (!member.is_admin) return <CannotOpen reason="no-permission" />;
  return (
    <>
      <ReloadOnReturn />
      <AdminHeader title="เพิ่มสนาม" back={ADMIN_COURTS} />
      <CourtForm owner={member.id} today={thaiToday()} save={saveCourtAction} />
    </>
  );
}
