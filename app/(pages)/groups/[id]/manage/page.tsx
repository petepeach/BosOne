import type { Metadata } from "next";
import Link from "next/link";
import { addBackAction, addGuestAction, cancelGroupAction, removePersonAction, setGroupHiddenAction } from "@/app/group-actions";
import { Note } from "@/components/account-page";
import { CannotOpen } from "@/components/cannot-open";
import { AdminBox } from "@/components/groups/admin-box";
import { AdminChanges } from "@/components/groups/admin-changes";
import { CancelGroup } from "@/components/groups/cancel-group";
import { CopyLink } from "@/components/groups/copy-link";
import { GroupTop } from "@/components/groups/group-top";
import { HiddenBox, HideGroup } from "@/components/groups/hide-group";
import { ManagePeople } from "@/components/groups/manage-people";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { canCancel, canEdit, cancelledNow } from "@/lib/edit-rules";
import { isCancelled } from "@/lib/group-view";
import { getAdminChanges } from "@/lib/server/admin-changes";
import { getGroupDetails } from "@/lib/server/group-views";
import { requireMember } from "@/lib/server/member";

export const metadata: Metadata = { title: "จัดการก๊วน" };

/** Null when it cannot be read: the rest of the page still works without it. */
async function historyOf(adminId: string, groupId: string) {
  try {
    return await getAdminChanges(adminId, groupId);
  } catch (error) {
    console.error("Reading what Admins changed failed:", (error as Error).message);
    return null;
  }
}

/** The people in a group, for its organizer and Admin: add, take out and add back, and the way to edit or cancel the group. Once every period has started or the group is cancelled there is nothing left to do, only to read. Admin also reads here what Admins changed. */
export default async function ManageGroupPage({ params, searchParams }: PageProps<"/groups/[id]/manage">) {
  const { id } = await params;
  const member = await requireMember(`/groups/${encodeURIComponent(id)}/manage`);
  const details = await getGroupDetails(id, member);
  if (!details) return <CannotOpen reason="not-found" />;
  if (!details.canManage || !details.inside) return <CannotOpen reason="organizer-only" groupHref={`/groups/${id}`} />;
  const { group, inside, managedFor, canHide, canSeeHistory } = details;
  const hidden = group.hidden === true;
  const { created, saved, cancelled } = await searchParams;
  return (
    <>
      <ReloadOnReturn />
      <GroupTop group={group} back={managedFor === null ? "/my-groups?tab=organized" : `/groups/${id}`} court />
      <div className="wrap content group-page">
        <ManagePeople
          groupId={id}
          owner={member.id}
          byAdmin={managedFor !== null}
          periods={group.periods}
          people={inside.people}
          removed={inside.removed}
          add={addGuestAction}
          remove={removePersonAction}
          addBack={addBackAction}
          news={
            <>
              {managedFor !== null && <AdminBox>กำลังจัดการก๊วนของ {managedFor}</AdminBox>}
              {canHide && <HiddenBox groupId={id} hidden={hidden} setHidden={canEdit(group) ? setGroupHiddenAction : undefined} />}
              {created === "1" && <Note good>สร้างก๊วนแล้ว</Note>}
              {created === "before" && <Note>ก๊วนนี้สร้างไปแล้วก่อนที่คุณแก้ข้อมูล และมีคนเข้าร่วมแล้ว ข้อมูลที่แก้จึงยังไม่ถูกบันทึก</Note>}
              {saved === "1" && <Note good>บันทึกแล้ว</Note>}
              {cancelled === "1" && isCancelled(group) && <Note good>{cancelledNow(managedFor !== null)}</Note>}
            </>
          }
        >
          {(canEdit(group) || canSeeHistory) && (
            <>
              {canEdit(group) && (
                <section className="card">
                  <h2>ดูแลก๊วน</h2>
                  <div className="group-tools">
                    <Link href={`/groups/${id}/edit`} prefetch={false} className="button">
                      แก้ข้อมูลก๊วน
                    </Link>
                    <Link href={`/groups/${id}`} prefetch={false} className="button">
                      ดูหน้าก๊วน
                    </Link>
                    <CopyLink groupId={id} />
                    {canHide && <HideGroup groupId={id} managedFor={managedFor} hidden={hidden} setHidden={setGroupHiddenAction} />}
                    <CancelGroup groupId={id} managedFor={managedFor} possible={canCancel(group)} cancel={cancelGroupAction} />
                  </div>
                </section>
              )}
              {canSeeHistory && <AdminChanges changes={await historyOf(member.id, id)} managedFor={managedFor} />}
            </>
          )}
        </ManagePeople>
      </div>
    </>
  );
}
