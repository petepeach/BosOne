import Link from "next/link";
import type { GroupView } from "@/lib/group-view";
import type { PeriodLine } from "@/lib/my-groups";
import { formatThaiDay } from "@/lib/thai-date";
import "./group-view.css";

/** One group in "my groups": the day, and a line for each period. */
export function MyGroupCard({ group, href, lines }: { group: GroupView; href: string; lines: PeriodLine[] }) {
  const [weekday, day, ...monthAndYear] = formatThaiDay(group.date).split(" ");
  return (
    // Not fetched ahead: a long list would ask for every group at once
    <Link href={href} prefetch={false} className="my-group">
      <p className="my-group-day">
        {weekday} <b>{day}</b> {monthAndYear.join(" ")}
      </p>
      <div>
        <h3>{group.name}</h3>
        <p>{group.court.name}</p>
        {lines.map(({ id, time, text, over, removed }) => (
          <p key={id} className={removed ? "my-period removed" : over ? "my-period over" : "my-period"}>
            <span>{time} น.</span> <b>{text}</b>
          </p>
        ))}
      </div>
    </Link>
  );
}
