import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { joinGroupAction, leaveGroupAction } from "@/app/group-actions";
import { CourtLink } from "@/components/courts/court-link";
import { CopyLink } from "@/components/groups/copy-link";
import { AdminBox } from "@/components/groups/admin-box";
import { GroupTop } from "@/components/groups/group-top";
import { HiddenBox } from "@/components/groups/hide-group";
import { JoinGroup } from "@/components/groups/join-group";
import { PeopleList } from "@/components/groups/people-list";
import { Icon } from "@/components/icons";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { feeText } from "@/lib/group-view";
import { chosenFrom } from "@/lib/join-rules";
import { getGroupDetails } from "@/lib/server/group-views";
import { getMember } from "@/lib/server/member";
import { formatThaiDate, formatThaiTime } from "@/lib/thai-date";

export const metadata: Metadata = {
  title: "รายละเอียดก๊วน",
  // Stops iPhones from turning a number in the contact into their own link, which changes the page behind React's back.
  formatDetection: { telephone: false },
};

/** /groups/<id>?join=1900.2000 ticks those periods, for someone who comes back from logging in. */
export default async function GroupPage({ params, searchParams }: PageProps<"/groups/[id]">) {
  const [{ id }, { join: chosen }, member] = await Promise.all([params, searchParams, getMember()]);
  const details = await getGroupDetails(id, member);
  if (!details) notFound();

  const { group, inside, mine, removedFrom, canManage, managedFor, editedAt } = details;
  const court = (
    <CourtLink id={group.court.id} className="text-link">
      {group.court.name}
    </CourtLink>
  );
  return (
    <>
      <ReloadOnReturn />
      <GroupTop group={group} back="/groups" />
      <div className="wrap content group-page">
        <div>
          {managedFor !== null && (
            <AdminBox
              action={
                <Link href={`/groups/${id}/manage`} prefetch={false} className="button primary">
                  จัดการก๊วน
                </Link>
              }
            >
              จัดการก๊วนของ {managedFor} ได้
            </AdminBox>
          )}
          {group.hidden && <HiddenBox groupId={group.id} hidden />}
          <JoinGroup
            groupId={group.id}
            periods={group.periods}
            mine={mine}
            removedFrom={removedFrom}
            organizer={canManage && managedFor === null}
            start={chosenFrom(group.periods, chosen)}
            join={joinGroupAction}
            leave={leaveGroupAction}
          />
          {inside && (
            <section className="card">
              <h2>คนในก๊วน</h2>
              <PeopleList
                periods={group.periods.map(({ id, time, state }, i) => ({
                  id, time, state, people: inside.people[i].map(({ name, note }) => ({ name, note })),
                }))}
              />
            </section>
          )}
        </div>
        <div>
          {inside && !details.organizerGone && (
            <section className="card group-contact">
              <h2>ติดต่อคนจัด</h2>
              <p>
                <Icon name="chat" />
                <span>{inside.contact ?? "คนจัดไม่ได้ใส่ช่องทางติดต่อ"}</span>
              </p>
            </section>
          )}
          <section className="card">
            <h2>รายละเอียด</h2>
            <dl>
              <div>
                <dt>สนาม</dt>
                <dd>
                  {details.courtHidden ? (
                    <>
                      {group.court.name}
                      <br />
                      {details.address}{" "}
                    </>
                  ) : (
                    <>
                      {court}
                      <br />
                    </>
                  )}
                  <span className="keep">เขต{group.court.district}</span>
                </dd>
              </div>
              {group.skill && (
                <div>
                  <dt>ระดับฝีมือ</dt>
                  <dd>{group.skill}</dd>
                </div>
              )}
              {group.fee !== null && (
                <div>
                  <dt>ค่าใช้จ่าย</dt>
                  <dd>{feeText(group.fee)}</dd>
                </div>
              )}
              {editedAt && (
                <div>
                  <dt>แก้ข้อมูลล่าสุด</dt>
                  <dd>
                    {formatThaiDate(editedAt)} <span className="keep">{formatThaiTime(editedAt)} น.</span>
                  </dd>
                </div>
              )}
            </dl>
            <CopyLink groupId={group.id} />
          </section>
          {!inside && (
            <p className="note group-locked">
              <Icon name="lock" />
              <span>เข้าร่วมแล้วจึงเห็นรายชื่อและช่องทางติดต่อ</span>
            </p>
          )}
        </div>
      </div>
    </>
  );
}
