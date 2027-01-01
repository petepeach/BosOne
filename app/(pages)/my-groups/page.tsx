import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { MyGroupCard } from "@/components/groups/my-group-card";
import { MyGroupsTabs } from "@/components/groups/my-groups-tabs";
import { Icon } from "@/components/icons";
import { ReloadOnReturn } from "@/components/reload-on-return";
import { joinedLines, organizedLines, sortMyGroups, type MyGroup, type PeriodLine } from "@/lib/my-groups";
import { getMyGroups } from "@/lib/server/group-views";
import { requireMember } from "@/lib/server/member";

export const metadata: Metadata = { title: "ก๊วนของฉัน" };

type Kind = { lines: (entry: MyGroup) => PeriodLine[]; page: string; none: string; link: [label: string, href: string] };
const JOINED: Kind = { lines: joinedLines, page: "", none: "คุณยังไม่ได้ลงชื่อก๊วนไหน", link: ["ดูก๊วนที่เปิดรับ", "/groups"] };
const ORGANIZED: Kind = { lines: organizedLines, page: "/manage", none: "คุณยังไม่ได้จัดก๊วน", link: ["สร้างก๊วน", "/groups/new"] };

function List({ groups, kind }: { groups: MyGroup[]; kind: Kind }) {
  if (!groups.length) {
    return (
      <div className="no-groups">
        <h2>{kind.none}</h2>
        <Link href={kind.link[1]} prefetch={false} className="button primary">
          {kind.link[0]}
        </Link>
      </div>
    );
  }
  const { coming, over } = sortMyGroups(groups);
  const cards = (list: MyGroup[]) =>
    list.map((entry) => (
      <MyGroupCard
        key={entry.group.id}
        group={entry.group}
        href={`/groups/${entry.group.id}${kind.page}`}
        lines={kind.lines(entry)}
      />
    ));
  return (
    <>
      {coming.length > 0 && <div className="my-group-cards">{cards(coming)}</div>}
      {over.length > 0 && (
        <section>
          <h2>ผ่านไปแล้ว</h2>
          <div className="my-group-cards">{cards(over)}</div>
        </section>
      )}
    </>
  );
}

/** /my-groups?tab=organized opens the groups this person organizes. */
export default async function MyGroupsPage({ searchParams }: PageProps<"/my-groups">) {
  const { tab } = await searchParams;
  const member = await requireMember(tab === "organized" ? "/my-groups?tab=organized" : "/my-groups", "mine");
  const { joined, organized } = await getMyGroups(member.id);
  return (
    <>
      <ReloadOnReturn />
      <div className="page-header groups-header">
        <div className="wrap">
          <h1>ก๊วนของฉัน</h1>
          <Link href="/groups/new" prefetch={false} className="button">
            <Icon name="plus" />
            สร้างก๊วน
          </Link>
          <Image className="peek" src="/panda.svg" alt="" width={250} height={201} unoptimized loading="eager" />
        </div>
      </div>
      <div className="wrap content my-groups">
        <MyGroupsTabs
          joined={<List groups={joined} kind={JOINED} />}
          organized={<List groups={organized} kind={ORGANIZED} />}
        />
      </div>
    </>
  );
}
