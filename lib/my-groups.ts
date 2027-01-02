// "My groups": the order of the cards and what each period says.
import { isCancelled, type GroupView, type PeriodView } from "./group-view";

/** `mine` has the ids of the periods this member is in, and `removed` of those the organizer took them out of. */
export type MyGroup = { group: GroupView; mine: string[]; removed: string[] };

const myPeriods = ({ group, mine, removed }: MyGroup) => group.periods.filter((p) => mine.includes(p.id) || removed.includes(p.id));

/** What is still to come, soonest first, and what is over, latest first. Over means: the last period this member is in, or was taken out of, has ended. */
export function sortMyGroups(groups: MyGroup[]) {
  const all = groups.map((entry) => {
    const next = myPeriods(entry).find((p) => !p.over);
    return { entry, over: !next, at: `${entry.group.date} ${(next ?? entry.group).time} ${entry.group.id}` };
  });
  const sorted = (over: boolean) => all.filter((g) => g.over === over).sort((a, b) => a.at.localeCompare(b.at)).map((g) => g.entry);
  return { coming: sorted(false), over: sorted(true).reverse() };
}

export type PeriodLine = { id: string; time: string; text: string; over: boolean; /** Struck out and red: taken out, or cancelled */ off?: boolean };
const line = (p: PeriodView, text: string): PeriodLine => ({ id: p.id, time: p.time, text, over: p.state === "past" });
const cancelledGroup = (group: GroupView): PeriodLine[] => [{ id: group.id, time: group.time, text: "ก๊วนถูกยกเลิก", over: false, off: true }];
const cancelledPeriod = (p: PeriodView): PeriodLine => ({ ...line(p, "ช่วงนี้ถูกยกเลิก"), off: true });

/** Only the periods this member is in or was taken out of. A cancelled group says so once, but not to someone who was out of it before. */
export const joinedLines = (entry: MyGroup): PeriodLine[] =>
  isCancelled(entry.group) && entry.mine.length ? cancelledGroup(entry.group)
  : myPeriods(entry).map((p) =>
    entry.removed.includes(p.id)
      ? { ...line(p, "ถูกนำออก"), off: true }
      : p.state === "cancelled" ? cancelledPeriod(p)
      : line(p, p.state === "past" ? "ผ่านไปแล้ว" : entry.group.periods.length > 1 ? "อยู่ในช่วงนี้" : "อยู่ในก๊วน"),
  );

/** Every period, with how full it is. */
export const organizedLines = ({ group }: MyGroup): PeriodLine[] =>
  isCancelled(group) ? cancelledGroup(group)
  : group.periods.map((p) => (p.state === "cancelled" ? cancelledPeriod(p) : line(p, `${p.people}/${p.capacity} คน`)));
