import type { Metadata } from "next";
import { createGroupAction } from "@/app/group-actions";
import { FormHeader } from "@/components/groups/form-header";
import { GroupForm } from "@/components/groups/group-form";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { getCourts } from "@/lib/court-data";
import { emptyGroup } from "@/lib/group-rules";
import { requireMember } from "@/lib/server/member";
import { thaiToday } from "@/lib/thai-date";

export const metadata: Metadata = { title: "สร้างก๊วน" };

/** /groups/new?court=12 chooses that court in the form. */
export default async function NewGroupPage({ searchParams }: PageProps<"/groups/new">) {
  const { court } = await searchParams;
  const member = await requireMember(
    typeof court === "string" ? `/groups/new?court=${encodeURIComponent(court)}` : "/groups/new",
    "create",
  );
  const courts = await getCourts();
  const chosen = courts.find(({ id }) => String(id) === court);
  return (
    <>
      <ReloadOnReturn />
      <FormHeader title="สร้างก๊วน" back="/courts">
        กำหนดช่วงเวลาและจำนวนคน แล้วเปิดรับสมาชิก
      </FormHeader>
      {courts.length ? (
        <GroupForm
          courts={courts.map(({ id, name, district, openingHours }) => ({ id, name, district, openingHours }))}
          owner={member.id}
          today={thaiToday()}
          start={emptyGroup(chosen ? String(chosen.id) : "")}
          create={createGroupAction}
        />
      ) : (
        <div className="wrap content">
          <div className="card">
            <h2>ยังไม่มีสนามให้เลือก</h2>
          </div>
        </div>
      )}
    </>
  );
}
