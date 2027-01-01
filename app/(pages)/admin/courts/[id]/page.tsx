import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { saveCourtAction } from "@/app/admin-court-actions";
import { AdminHeader } from "@/components/admin/admin-header";
import { CourtForm } from "@/components/admin/court-form";
import { CannotOpen } from "@/components/cannot-open";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { ADMIN_COURTS, readCourtId } from "@/lib/admin-courts";
import { getCourtToEdit } from "@/lib/server/admin-courts";
import { requireMember } from "@/lib/server/member";
import { thaiToday } from "@/lib/thai-date";

export const metadata: Metadata = { title: "แก้สนาม" };

export default async function EditCourtPage({ params }: PageProps<"/admin/courts/[id]">) {
  const { id } = await params;
  const member = await requireMember(`${ADMIN_COURTS}/${id}`);
  // Before looking for the court, so nobody else learns which ones exist
  if (!member.is_admin) return <CannotOpen reason="no-permission" />;
  const number = readCourtId(id);
  const court = number && (await getCourtToEdit(number));
  if (!number || !court) notFound();
  return (
    <>
      <ReloadOnReturn />
      <AdminHeader title="แก้สนาม" lead={court.name} back={ADMIN_COURTS} />
      <CourtForm id={number} court={court} owner={member.id} today={thaiToday()} save={saveCourtAction} />
    </>
  );
}
