// "My groups": the order of the cards and what each period says.
import type { GroupView, PeriodView } from "./group-view";

/** `mine` has the ids of the periods this member is in, and `removed` of those the organizer took them out of. */
export type MyGroup = { group: GroupView; mine: string[]; removed: string[] };

const myPeriods = ({ group, mine, removed }: MyGroup) => group.periods.filter((p) => mine.includes(p.id) || removed.includes(p.id));

/** What is still to come, soonest first, and what is over, latest first. Over means: the last period this member is in, or was taken out of, has ended. */
export function sortMyGroups(groups: MyGroup[]) {
  const all = groups.map((entry) => {
    const next = myPeriods(entry).find((p) => p.state !== "past");
    return { entry, over: !next, at: `${entry.group.date} ${(next ?? entry.group).time} ${entry.group.id}` };
  });
  const sorted = (over: boolean) => all.filter((g) => g.over === over).sort((a, b) => a.at.localeCompare(b.at)).map((g) => g.entry);
  return { coming: sorted(false), over: sorted(true).reverse() };
}

export type PeriodLine = { id: string; time: string; text: string; over: boolean; removed?: boolean };
const line = (p: PeriodView, text: string): PeriodLine => ({ id: p.id, time: p.time, text, over: p.state === "past" });

/** Only the periods this member is in or was taken out of. */
export const joinedLines = (entry: MyGroup) =>
  myPeriods(entry).map((p) =>
    entry.removed.includes(p.id)
      ? { ...line(p, "ถูกนำออก"), removed: true }
      : line(p, p.state === "past" ? "ผ่านไปแล้ว" : entry.group.periods.length > 1 ? "อยู่ในช่วงนี้" : "อยู่ในก๊วน"),
  );

/** Every period, with how full it is. */
export const organizedLines = ({ group }: MyGroup) => group.periods.map((p) => line(p, `${p.people}/${p.capacity} คน`));
