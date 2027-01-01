// What people read about a group: its periods, places and price. Used by the list, the details and the home page.

/** As kept in the database: a day and times in Thailand. */
type PeriodTimes = { starts: string; ends: string };

export type PeriodView = {
  id: string;
  /** 19:00–20:00 */
  time: string;
  courts: number;
  people: number;
  capacity: number;
  /** Places left. Only for a period that has not started. */
  free: number;
  state: "open" | "full" | "started" | "past";
};

/** What everyone may know about a group. Never add a name, a member's id or the contact here. */
export type GroupView = {
  id: string;
  name: string;
  /** 2027-01-09 */
  date: string;
  /** From the first start to the last end */
  time: string;
  skill: string | null;
  fee: number | null;
  court: { id: number; name: string; district: string };
  periods: PeriodView[];
};

export const clock = (time: string) => time.slice(0, 5);
const span = (from: PeriodTimes, to = from) => `${clock(from.starts)}–${clock(to.ends)}`;
const moment = (date: string, time: string) => new Date(`${date}T${time}+07:00`);

/** `periods` come in order of time. A period has started from the minute that was set. */
export function viewPeriods(
  date: string, periods: (PeriodTimes & { id: string; courts: number; capacity: number; people: number })[], now: Date,
) {
  return {
    time: periods.length ? span(periods[0], periods.at(-1)) : "",
    periods: periods.map((p): PeriodView => {
      const left = Math.max(0, p.capacity - p.people);
      const waiting = now < moment(date, p.starts);
      const state = waiting ? (left ? "open" : "full") : now < moment(date, p.ends) ? "started" : "past";
      return { id: p.id, time: span(p), courts: p.courts, people: p.people, capacity: p.capacity, free: waiting ? left : 0, state };
    }),
  };
}

const LABELS = { full: "เต็มแล้ว", started: "เริ่มแล้ว", past: "ผ่านไปแล้ว" };
export const placesText = ({ state, free }: PeriodView) => (state === "open" ? `ว่าง ${free} ที่` : LABELS[state]);

export const waiting = (group: Pick<GroupView, "periods">) => group.periods.filter((p) => p.state === "open" || p.state === "full");
export const hasRoom = (group: GroupView) => group.periods.some((p) => p.state === "open");

/** Groups with a period that has not started, by the start of the next one. */
export const upcoming = (groups: GroupView[]) =>
  groups
    .filter((group) => waiting(group).length)
    .map((group) => ({ group, next: `${group.date} ${waiting(group)[0].time}` }))
    .sort((a, b) => a.next.localeCompare(b.next) || a.group.id.localeCompare(b.group.id))
    .map(({ group }) => group);

/** Periods for a card: those that started, then at most three that have not. `more` is how many are left out. */
export function cardPeriods(group: GroupView, max = 3) {
  const next = waiting(group);
  const shown = group.periods.filter((p) => !next.includes(p) || next.indexOf(p) < max);
  return { shown, more: Math.max(0, next.length - max) };
}

/** 0 is a real price. Nothing at all when it was left empty. */
export const feeText = (fee: number | null) =>
  fee === null ? null : fee === 0 ? "0 บาทต่อคน" : `ประมาณ ${fee.toLocaleString("en-US")} บาทต่อคน`;
