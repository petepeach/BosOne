import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Note } from "@/components/account-page";
import { CannotOpen } from "@/components/cannot-open";
import { FormHeader } from "@/components/groups/form-header";
import { getGroup, isId } from "@/lib/server/groups";
import { currentMember, loginPath } from "@/lib/server/member";
import { formatThaiDay } from "@/lib/thai-date";

export const metadata: Metadata = { title: "จัดการก๊วน" };

/** Shows the new group to its organizer. The list of people and the buttons come in their own tickets. */
export default async function ManageGroupPage({ params, searchParams }: PageProps<"/groups/[id]/manage">) {
  const { id } = await params;
  const member = await currentMember();
  if (!member) redirect(loginPath(`/groups/${encodeURIComponent(id)}/manage`));
  const group = isId(id) ? await getGroup(id) : null;
  if (!group) return <CannotOpen reason="not-found" />;
  if (group.organizerId !== member.id) return <CannotOpen reason="organizer-only" groupHref={`/groups/${id}`} />;
  return (
    <>
      <FormHeader title="จัดการก๊วน" back="/courts">
        {group.name}
      </FormHeader>
      <div className="wrap content group-made">
        {(await searchParams).created && <Note good>สร้างก๊วนแล้ว</Note>}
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
