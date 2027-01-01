import { Icon } from "@/components/icons";
import { placesText, type PeriodView } from "@/lib/group-view";
import "./group-view.css";

/**
 * One period: its time, how many places are left, and how full it is. `short` leaves out the numbers,
 * and `text` takes the place of the usual words about places. Only spans, so that it fits in a label.
 */
export function PeriodRow({ period, short, text }: { period: PeriodView; short?: boolean; text?: string }) {
  const open = period.state === "open";
  return (
    <span className={open ? "places open" : period.state === "cancelled" ? "places cancelled" : "places"}>
      <span>{period.time} น.</span>
      <b>{text ?? placesText(period)}</b>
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
    </span>
  );
}
