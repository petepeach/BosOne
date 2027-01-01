import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { GroupCard } from "@/components/groups/group-card";
import { Icon } from "@/components/icons";
import { getUpcomingGroups } from "@/lib/server/group-views";
import { getMember } from "@/lib/server/member";
import { formatThaiDay } from "@/lib/thai-date";

export const metadata: Metadata = { title: "ก๊วนที่เปิดรับ" };

export default async function GroupsPage() {
  const groups = await getUpcomingGroups((await getMember())?.id ?? null);
  const days = [...new Set(groups.map(({ date }) => date))];
  return (
    <>
      <div className={groups.length ? "page-header groups-header" : "page-header groups-header bare"}>
        <div className="wrap">
          <div>
            <h1>ก๊วนที่เปิดรับ</h1>
            <p>เลือกเข้าร่วมเฉพาะช่วงเวลาที่คุณสะดวก</p>
          </div>
          {groups.length > 0 && (
            <Link href="/groups/new" prefetch={false} className="button primary">
              <Icon name="plus" />
              สร้างก๊วน
            </Link>
          )}
          <Image className="peek" src="/panda.svg" alt="" width={250} height={201} unoptimized loading="eager" />
        </div>
      </div>
      {groups.length ? (
        <div className="wrap group-days">
          {days.map((date) => {
            const [weekday, day, ...monthAndYear] = formatThaiDay(date).split(" ");
            return (
              <section key={date}>
                <h2>
                  {weekday} <b>{day}</b> {monthAndYear.join(" ")}
                </h2>
                <div className="group-cards">
                  {groups.filter((group) => group.date === date).map((group) => (
                    <GroupCard key={group.id} group={group} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="wrap no-groups">
          <h2>
            <span className="keep">ยังไม่มีก๊วนที่เปิดรับ</span> <span className="keep">เริ่มก๊วนแรกได้เลย</span>
          </h2>
          <Link href="/groups/new" prefetch={false} className="button primary">
            สร้างก๊วน
          </Link>
        </div>
      )}
    </>
  );
}
