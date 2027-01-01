// What a person can do with the periods of a group, and the words for it. The database decides; this is for the page.
import { clock, placesText, waiting, type GroupView, type PeriodView } from "./group-view";

/** A period that could not be joined, as the database answers */
export type Refused = { starts: string; ends: string; reason: "full" | "started" };

export const JOIN_FAILED = "เข้าร่วมไม่สำเร็จ ลองอีกครั้ง";
export const LEAVE_FAILED = "ออกไม่สำเร็จ ลองอีกครั้ง";
export const GROUP_STARTED = "ก๊วนนี้เริ่มแล้ว เข้าร่วมไม่ได้";

/** Why nobody was put in any period. */
export function refusedText(refused: Refused[], several: boolean) {
  if (!several) return refused[0].reason === "started" ? GROUP_STARTED : "มีคนเข้าร่วมก่อนพอดี ก๊วนเต็มแล้ว";
  const times = (reason: Refused["reason"]) =>
    refused.filter((r) => r.reason === reason).map((r) => `${clock(r.starts)}–${clock(r.ends)} น.`).join(" และ ");
  const [started, full] = [times("started"), times("full")];
  return [started && `ช่วง ${started} เริ่มแล้ว`, full && `ช่วง ${full} เต็มก่อนพอดี`, "ยังไม่ได้เข้าร่วมช่วงไหน"].filter(Boolean).join(" ");
}

/**
 * The one thing to offer below the periods, for someone who is not the organizer.
 * `open` are the periods to choose from, and `leave` those this person can still leave.
 */
export function choices(group: Pick<GroupView, "periods">, mine: string[]) {
  const next = waiting(group);
  const open = next.filter((p) => p.state === "open" && !mine.includes(p.id));
  const leave = next.filter((p) => mine.includes(p.id));
  const offer: "started" | "join" | "leave" | "full" | null =
    !next.length ? "started" : open.length ? "join" : leave.length === next.length ? "leave" : leave.length ? null : "full";
  return { open, leave, offer };
}

/** In the page of a group with several periods it says which period has started. */
export const periodText = (period: PeriodView, several: boolean) =>
  several && period.state === "started" ? "ช่วงนี้เริ่มแล้ว" : placesText(period);

/** Chosen periods in an address, by when they start: "1900.2000". They survive logging in, also in another app. */
const startOf = (period: PeriodView) => period.time.slice(0, 5).replace(":", "");
export const chosenInAddress = (periods: PeriodView[]) => periods.map(startOf).join(".");
export const chosenFrom = (periods: PeriodView[], value: unknown) => {
  const starts = typeof value === "string" ? value.split(".") : [];
  return periods.filter((p) => starts.includes(startOf(p))).map((p) => p.id);
};
