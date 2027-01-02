import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { editGroupAction } from "@/app/group-actions";
import { CannotOpen } from "@/components/cannot-open";
import { FormHeader } from "@/components/groups/form-header";
import { GroupForm } from "@/components/groups/group-form";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { getCourts } from "@/lib/court-data";
import { canEdit, editForm, savedGroup } from "@/lib/edit-rules";
import { getGroupDetails } from "@/lib/server/group-views";
import { requireMember } from "@/lib/server/member";
import { thaiToday } from "@/lib/thai-date";

export const metadata: Metadata = { title: "แก้ข้อมูลก๊วน" };

/** The form of a group that is there already, for its organizer and Admin. */
export default async function EditGroupPage({ params }: PageProps<"/groups/[id]/edit">) {
  const { id } = await params;
  const member = await requireMember(`/groups/${encodeURIComponent(id)}/edit`);
  const details = await getGroupDetails(id, member);
  if (!details) return <CannotOpen reason="not-found" />;
  const { group, inside, canManage, managedFor, editedAt } = details;
  if (!canManage || !inside) return <CannotOpen reason="organizer-only" groupHref={`/groups/${id}`} />;
  if (!canEdit(group)) redirect(`/groups/${id}/manage`);

  const courts = (await getCourts()).map(({ id, name, district, openingHours }) => ({ id, name, district, openingHours }));
  // A court that was hidden later can stay, so it has to be in the list
  if (!courts.some((court) => court.id === group.court.id)) courts.unshift({ ...group.court, openingHours: null });
  return (
    <>
      <ReloadOnReturn />
      <FormHeader title="แก้ข้อมูลก๊วน" back={`/groups/${id}/manage`}>
        {group.name}
      </FormHeader>
      <GroupForm
        courts={courts}
        owner={member.id}
        today={thaiToday()}
        start={editForm(group, inside.contact)}
        edit={{
          groupId: id,
          seen: editedAt,
          saved: savedGroup(group, managedFor !== null),
          managedFor,
          others: Object.fromEntries(group.periods.map((p) => [p.id, p.people - 1])),
          save: editGroupAction,
        }}
      />
    </>
  );
}
