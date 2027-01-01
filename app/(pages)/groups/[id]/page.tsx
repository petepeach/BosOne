import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { joinGroupAction, leaveGroupAction } from "@/app/group-actions";
import "@/components/account.css";
import { BackButton } from "@/components/back-button";
import { CourtLink } from "@/components/courts/court-link";
import { JoinGroup } from "@/components/groups/join-group";
import { PeopleList } from "@/components/groups/people-list";
import { Icon } from "@/components/icons";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { pictureOf } from "@/lib/courts";
import { feeText } from "@/lib/group-view";
import { chosenFrom } from "@/lib/join-rules";
import { getGroupDetails } from "@/lib/server/group-views";
import { getMember } from "@/lib/server/member";
import { formatThaiDay } from "@/lib/thai-date";

export const metadata: Metadata = {
  title: "รายละเอียดก๊วน",
  // Stops iPhones from turning a number in the contact into their own link, which changes the page behind React's back.
  formatDetection: { telephone: false },
};

/** /groups/<id>?join=1900.2000 ticks those periods, for someone who comes back from logging in. */
export default async function GroupPage({ params, searchParams }: PageProps<"/groups/[id]">) {
  const [{ id }, { join: chosen }, member] = await Promise.all([params, searchParams, getMember()]);
  const details = await getGroupDetails(id, member?.id ?? null);
  if (!details) notFound();

  const { group, inside, mine, canManage } = details;
  const court = (
    <CourtLink id={group.court.id} className="text-link">
      {group.court.name}
    </CourtLink>
  );
  return (
    <>
      <ReloadOnReturn />
      <div className="page-header group-top">
        <div className="group-top-picture">
          <Image src={pictureOf(group.court)} alt="" fill unoptimized loading="eager" />
        </div>
        <div className="wrap">
          <BackButton fallback="/groups" />
          <div>
            <h1>{group.name}</h1>
            <p>
              {formatThaiDay(group.date)} <span className="keep">{group.time} น.</span>
            </p>
          </div>
        </div>
      </div>
      <div className="wrap content group-page">
        <div>
          <JoinGroup
            groupId={group.id}
            periods={group.periods}
            mine={mine}
            canManage={canManage}
            start={chosenFrom(group.periods, chosen)}
            join={joinGroupAction}
            leave={leaveGroupAction}
          />
          {inside && (
            <section className="card">
              <h2>คนในก๊วน</h2>
              <PeopleList
                periods={group.periods.map(({ id, time, state }, i) => ({ id, time, state, people: inside.people[i] }))}
              />
            </section>
          )}
        </div>
        <div>
          {inside && (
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
            </dl>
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
