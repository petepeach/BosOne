import { FieldError } from "@/components/field";
import { Icon } from "@/components/icons";

const monthFormat = new Intl.DateTimeFormat("th-TH", { month: "short", timeZone: "UTC" });
const DAYS = Array.from({ length: 31 }, (_, i) => [String(i + 1), String(i + 1)]);
const MONTHS = Array.from({ length: 12 }, (_, i) => [String(i + 1), monthFormat.format(new Date(Date.UTC(2026, i, 1)))]);
const YEARS_BACK = 5;

type Props = {
  label: string;
  /** Such as 2026-12-03 */
  value?: string;
  /** The day it is now in Thailand */
  today: string;
  error?: string;
};

/**
 * Day, month and Thai year, in the fields "day", "month" and "year".
 * The browser's own date field shows the year 2026 or 2569 depending on the language of the phone, so it is not used.
 */
export function DateField({ label, value, today, error }: Props) {
  const thisYear = Number(today.slice(0, 4));
  const [year, month, day] = value ? value.split("-").map(Number) : [];
  const oldest = Math.min(thisYear - YEARS_BACK, year ?? thisYear);
  const years = Array.from({ length: thisYear - oldest + 1 }, (_, i) => [String(thisYear - i), String(thisYear - i + 543)]);
  const part = (name: string, title: string, empty: string, options: string[][], chosen?: number) => (
    <span className="select">
      <select
        name={name}
        defaultValue={chosen ? String(chosen) : ""}
        aria-label={title}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "checkedOn-error" : undefined}
        aria-required
      >
        <option value="">{empty}</option>
        {options.map(([number, text]) => (
          <option key={number} value={number}>
            {text}
          </option>
        ))}
      </select>
      <Icon name="down" />
    </span>
  );
  return (
    <div className="field" role="group" aria-labelledby="checkedOn-label">
      <span id="checkedOn-label" className="label">
        {label}
      </span>
      <div className="date-parts">
        {part("day", "วัน", "วัน", DAYS, day)}
        {part("month", "เดือน", "เดือน", MONTHS, month)}
        {part("year", "ปี พ.ศ.", "ปี", years, year)}
      </div>
      {error && <FieldError id="checkedOn-error">{error}</FieldError>}
    </div>
  );
}
