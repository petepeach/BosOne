import type { Metadata } from "next";
import Link from "next/link";
import { Note } from "@/components/account-page";
import { CannotOpen } from "@/components/cannot-open";
import { CopyLink } from "@/components/groups/copy-link";
import { GroupTop } from "@/components/groups/group-top";
import { ManagePeople } from "@/components/groups/people-list";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { waiting } from "@/lib/group-view";
import { getGroupDetails } from "@/lib/server/group-views";
import { requireMember } from "@/lib/server/member";

export const metadata: Metadata = { title: "จัดการก๊วน" };

/** The people in a group, for its organizer. Once every period has started there is nothing left to do, only to read. */
export default async function ManageGroupPage({ params, searchParams }: PageProps<"/groups/[id]/manage">) {
  const { id } = await params;
  const member = await requireMember(`/groups/${encodeURIComponent(id)}/manage`);
  const details = await getGroupDetails(id, member.id);
  if (!details) return <CannotOpen reason="not-found" />;
  if (!details.canManage || !details.inside) return <CannotOpen reason="organizer-only" groupHref={`/groups/${id}`} />;
  const { group, inside } = details;
  const { created } = await searchParams;
  return (
    <>
      <ReloadOnReturn />
      <GroupTop group={group} back="/my-groups?tab=organized" court />
      <div className="wrap content group-page">
        <div>
          {created === "1" && <Note good>สร้างก๊วนแล้ว</Note>}
          {created === "before" && <Note>ก๊วนนี้สร้างไปแล้วก่อนที่คุณแก้ข้อมูล และมีคนเข้าร่วมแล้ว ข้อมูลที่แก้จึงยังไม่ถูกบันทึก</Note>}
          <ManagePeople periods={group.periods} people={inside.people} />
        </div>
        {waiting(group).length > 0 && (
          <div>
            <section className="card">
              <h2>ดูแลก๊วน</h2>
              <div className="group-tools">
                <Link href={`/groups/${id}`} prefetch={false} className="button">
                  ดูหน้าก๊วน
                </Link>
                <CopyLink groupId={id} />
              </div>
            </section>
          </div>
        )}
      </div>
    </>
  );
}
