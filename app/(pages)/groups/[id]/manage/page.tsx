import type { Metadata } from "next";
import { Note } from "@/components/account-page";
import { CannotOpen } from "@/components/cannot-open";
import { FormHeader } from "@/components/groups/form-header";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { getGroup, isId } from "@/lib/server/groups";
import { requireMember } from "@/lib/server/member";
import { formatThaiDay } from "@/lib/thai-date";

export const metadata: Metadata = { title: "จัดการก๊วน" };

/** Shows the new group to its organizer. The list of people and the buttons come in their own tickets. */
export default async function ManageGroupPage({ params, searchParams }: PageProps<"/groups/[id]/manage">) {
  const { id } = await params;
  const member = await requireMember(`/groups/${encodeURIComponent(id)}/manage`);
  const group = isId(id) ? await getGroup(id) : null;
  if (!group) return <CannotOpen reason="not-found" />;
  if (group.organizerId !== member.id) return <CannotOpen reason="organizer-only" groupHref={`/groups/${id}`} />;
  const { created } = await searchParams;
  return (
    <>
      <ReloadOnReturn />
      <FormHeader title="จัดการก๊วน" back={`/groups/${id}`}>
        {group.name}
      </FormHeader>
      <div className="wrap content group-made">
        {created === "1" && <Note good>สร้างก๊วนแล้ว</Note>}
        {created === "before" && <Note>ก๊วนนี้สร้างไปแล้วก่อนที่คุณแก้ข้อมูล และมีคนเข้าร่วมแล้ว ข้อมูลที่แก้จึงยังไม่ถูกบันทึก</Note>}
        <div className="card">
          <h2>{formatThaiDay(group.date)}</h2>
          <p>
            {group.court.name} เขต{group.court.district}
          </p>
          <ul>
            {group.periods.map((p) => (
              <li key={p.id}>
                <b>
                  {p.starts.slice(0, 5)}–{p.ends.slice(0, 5)} น.
                </b>
                <span>{p.courts} คอร์ท</span>
                <span>
                  {p.people[0].count} จาก {p.capacity} คน
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
