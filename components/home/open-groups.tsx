import Link from "next/link";
import { connection } from "next/server";
import { PeriodRow } from "@/components/groups/period-row";
import { TryAgain } from "@/components/try-again";
import { DISTRICTS } from "@/lib/districts";
import { hasRoom, waiting, type GroupView } from "@/lib/group-view";
import { getUpcomingGroups } from "@/lib/server/group-views";
import { formatThaiDay } from "@/lib/thai-date";
import { Reveal } from "./reveal";
import "./open-groups.css";

/** One group as a ticket: the day on the left, the periods that have not started on the right. */
function Ticket({ group }: { group: GroupView }) {
  const [weekday, day, ...monthAndYear] = formatThaiDay(group.date).split(" ");
  const next = waiting(group);
  return (
    <Link href={`/groups/${group.id}`} prefetch={false} className="ticket">
      <p>
        {weekday} <b>{day}</b> {monthAndYear.join(" ")}
      </p>
      <div>
        <h3>{group.name}</h3>
        <p>
          {group.court.name} <span className="keep">เขต{group.court.district}</span>
        </p>
        {next.slice(0, 3).map((period) => (
          <PeriodRow key={period.id} period={period} short />
        ))}
        {next.length > 3 && <p className="group-more">อีก {next.length - 3} ช่วง</p>}
      </div>
    </Link>
  );
}

/** Up to two groups that still have room, and how many there are. Everyone sees the same, so it asks as a guest. */
export async function OpenGroups() {
  await connection(); // read the groups on every visit, not when the app is built
  let groups: GroupView[] | null = null;
  try {
    groups = (await getUpcomingGroups(null)).filter(hasRoom);
  } catch (error) {
    console.error(error);
  }
  if (groups?.length === 0) return null;

  return (
    <section className="open-groups">
      <Reveal>
        <div className="wrap">
          <div>
            <h2>
              <span className="keep">ก๊วนที่เปิดรับ</span>
              <span className="keep">สมาชิก</span>
            </h2>
            {groups ? (
              <>
                <p>เลือกเข้าร่วมเฉพาะช่วงเวลาที่คุณสะดวก</p>
                <Link href="/groups" className="button primary">
                  ดูก๊วนทั้งหมด
                </Link>
                <div className="facts">
                  <p>
                    <b>{DISTRICTS.length}</b> เขตในกรุงเทพฯ
                  </p>
                  <p>
                    <b>{groups.length}</b> ก๊วนที่ยังมีที่ว่าง
                  </p>
                </div>
              </>
            ) : (
              <div role="alert">
                <p>โหลดข้อมูลไม่สำเร็จ</p>
                <TryAgain />
              </div>
            )}
          </div>
          {groups && (
            <div className="tickets">
              {groups.slice(0, 2).map((group) => (
                <Ticket key={group.id} group={group} />
              ))}
            </div>
          )}
        </div>
      </Reveal>
    </section>
  );
}
