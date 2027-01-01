import Link from "next/link";
import { Icon } from "@/components/icons";
import { cardPeriods, feeText, type GroupView } from "@/lib/group-view";
import { HIDDEN } from "@/lib/hide-rules";
import { PeriodRow } from "./period-row";
import "./hide-group.css";

/** One group in the list. It has no names, because everyone can open the list. */
export function GroupCard({ group }: { group: GroupView }) {
  const { shown, more } = cardPeriods(group);
  const extra = [group.skill, feeText(group.fee)].filter(Boolean).join(" · ");
  return (
    // Not fetched ahead: a long list would ask for every group at once
    <Link href={`/groups/${group.id}`} prefetch={false} className="group-card">
      {group.hidden && <b className="hidden-label">{HIDDEN}</b>}
      <h3>{group.name}</h3>
      <p>
        <Icon name="clock" />
        {group.time} น.
      </p>
      <p>
        <Icon name="pin" />
        <span>
          {group.court.name} <span className="keep">เขต{group.court.district}</span>
        </span>
      </p>
      {extra && <p className="group-extra">{extra}</p>}
      {shown.map((period) => (
        <PeriodRow key={period.id} period={period} />
      ))}
      {more > 0 && <p className="group-more">อีก {more} ช่วง</p>}
    </Link>
  );
}
