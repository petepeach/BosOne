import { Icon } from "@/components/icons";
import { placesText, type PeriodView } from "@/lib/group-view";
import "./group-view.css";

/** One period: its time, how many places are left, and how full it is. `short` leaves out the numbers. */
export function PeriodRow({ period, short }: { period: PeriodView; short?: boolean }) {
  const open = period.state === "open";
  return (
    <div className={open ? "places open" : "places"}>
      <span>{period.time} น.</span>
      <b>{placesText(period)}</b>
      <span className="places-bar" aria-hidden="true">
        <i style={{ width: `${Math.min(100, (period.people / period.capacity) * 100)}%` }} />
      </span>
      {!short && (
        <>
          <small>
            {period.people} จาก {period.capacity} คน
          </small>
          <small>
            <Icon name="court" />
            {period.courts} คอร์ท
          </small>
        </>
      )}
    </div>
  );
}
