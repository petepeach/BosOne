// What a person can do with the periods of a group, and the words for it. The database decides; this is for the page.
import { clock, isCancelled, placesText, waiting, type GroupView, type PeriodView } from "./group-view";

/** A period that could not be joined, as the database answers */
export type Refused = { starts: string; ends: string; reason: "full" | "started" | "cancelled" | "removed" };

export const JOIN_FAILED = "เข้าร่วมไม่สำเร็จ ลองอีกครั้ง";
export const LEAVE_FAILED = "ออกไม่สำเร็จ ลองอีกครั้ง";
export const GROUP_STARTED = "ก๊วนนี้เริ่มแล้ว เข้าร่วมไม่ได้";
export const GROUP_CANCELLED = "ก๊วนนี้ถูกยกเลิกแล้ว";

/** "19:00–20:00 น. และ 20:00–22:00 น." */
const times = (periods: { time: string }[]) => periods.map(({ time }) => `${time} น.`).join(" และ ");
export const periodNames = (refused: Refused[], reason: Refused["reason"]) =>
  times(refused.filter((r) => r.reason === reason).map((r) => ({ time: `${clock(r.starts)}–${clock(r.ends)}` })));

/** For someone the organizer took out. `from` are those periods, and with several in the group it names them. */
export const removedText = (from: { time: string }[], several: boolean) =>
  several && from.length
    ? `คุณถูกนำออกจากช่วง ${times(from)} จึงเข้าร่วมช่วงอื่นเองไม่ได้ ต้องให้คนจัดหรือผู้ดูแลระบบเพิ่มกลับ`
    : "คุณถูกนำออกจากก๊วนนี้ ต้องให้คนจัดหรือผู้ดูแลระบบเพิ่มกลับ";

/** Why nobody was put in any period. */
export function refusedText(refused: Refused[], several: boolean) {
  // The page shows which periods, and it is new by the time this is read
  if (refused.some((r) => r.reason === "removed")) return removedText([], several);
  if (!several && refused[0].reason === "cancelled") return GROUP_CANCELLED;
  if (!several) return refused[0].reason === "started" ? GROUP_STARTED : "มีคนเข้าร่วมก่อนพอดี ก๊วนเต็มแล้ว";
  const [cancelled, started, full] = [periodNames(refused, "cancelled"), periodNames(refused, "started"), periodNames(refused, "full")];
  return [cancelled && `ช่วง ${cancelled} ถูกยกเลิกแล้ว`, started && `ช่วง ${started} เริ่มแล้ว`, full && `ช่วง ${full} เต็มก่อนพอดี`, "ยังไม่ได้เข้าร่วมช่วงไหน"].filter(Boolean).join(" ");
}

/**
 * The one thing to offer below the periods, for someone who is not the organizer.
 * `open` are the periods to choose from, and `leave` those this person can still leave.
 * `removed`: the organizer took them out of a period, so they cannot join any other by themselves.
 */
export function choices(group: Pick<GroupView, "periods">, mine: string[], removed = false) {
  const next = waiting(group);
  const open = removed ? [] : next.filter((p) => p.state === "open" && !mine.includes(p.id));
  const leave = next.filter((p) => mine.includes(p.id));
  const offer: "cancelled" | "started" | "join" | "leave" | "removed" | "full" | null =
    isCancelled(group) ? "cancelled" : !next.length ? "started" : open.length ? "join" : leave.length === next.length ? "leave" : leave.length ? null : removed ? "removed" : "full";
  return { open, leave, offer };
}

/** In the page of a group with several periods it says which period has started or was cancelled. */
export const periodText = (period: PeriodView, several: boolean) =>
  several && period.state === "started" ? "ช่วงนี้เริ่มแล้ว" : several && period.state === "cancelled" ? "ช่วงนี้ถูกยกเลิก" : placesText(period);

/** Chosen periods in an address, by when they start: "1900.2000". They survive logging in, also in another app. */
const startOf = (period: PeriodView) => period.time.slice(0, 5).replace(":", "");
export const chosenInAddress = (periods: PeriodView[]) => periods.map(startOf).join(".");
export const chosenFrom = (periods: PeriodView[], value: unknown) => {
  const starts = typeof value === "string" ? value.split(".") : [];
  return periods.filter((p) => starts.includes(startOf(p))).map((p) => p.id);
};
