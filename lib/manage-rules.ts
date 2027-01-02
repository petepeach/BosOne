// What the organizer can do with the people of a group, and the words for it. The database checks it again.
import type { PeriodView } from "./group-view";
import { periodNames, type Refused } from "./join-rules";
import { SITE_UPDATED } from "./messages";

/** The same limit is in the table group_guests. */
export const GUEST_NAME_MAX = 30;

export type Person = { id: string; name: string; note?: string; organizer: boolean; /** Typed by the organizer, without an account */ guest: boolean };
/** Someone who was taken out. `inPeriods` are the periods they are still in, or in again. */
export type RemovedPerson = { id: string; name: string; guest: boolean; /** Cannot join by themselves */ blocked: boolean; inPeriods: string[] };

export type GuestErrors = { name?: string; periods?: string };
/** `refused`: periods that had no room or had started, so nobody was added. `reason`: why nothing changed. */
export type ManageResult = { errors?: GuestErrors; refused?: Refused[]; reason?: Reason; next?: string };
/** "updated": the page is from before an update of the site. Only the browser can find this. */
export type Reason = "full" | "started" | "cancelled" | "gone" | "failed" | "updated";

export const GROUP_LOCKED = "ก๊วนนี้เริ่มแล้ว แก้ไขไม่ได้";
export const PERIOD_LOCKED = "ช่วงนี้เริ่มแล้ว แก้ไขไม่ได้";
export const GROUP_CANCELLED = "ก๊วนนี้ถูกยกเลิกแล้ว เปิดกลับไม่ได้";
export const PERIOD_CANCELLED = "ช่วงนี้ถูกยกเลิกแล้ว แก้ไขไม่ได้";
export const GROUP_FULL = "ก๊วนเต็มแล้ว นำคนออกหรือเพิ่มจำนวนสูงสุดก่อน";
export const PERIOD_FULL = "ช่วงนี้เต็มแล้ว นำคนออกหรือเพิ่มจำนวนสูงสุดก่อน";
export const SAVE_FAILED = "บันทึกไม่สำเร็จ ลองอีกครั้ง";

/** Checks a typed name and the chosen periods. `name` is what to save. */
export function checkGuest(typed: unknown, periods: string[]): { name: string; errors?: GuestErrors } {
  const name = (typeof typed === "string" ? typed : "").replace(/\p{Cc}/gu, "").trim();
  const errors: GuestErrors = {};
  // Characters that cannot be seen do not count as a name.
  if (!name.replace(/[\p{C}\p{Z}]/gu, "")) errors.name = "ใส่ชื่อที่ใช้เรียก";
  else if ([...name].length > GUEST_NAME_MAX) errors.name = `ชื่อยาวได้ไม่เกิน ${GUEST_NAME_MAX} ตัว`;
  if (!periods.length) errors.periods = "เลือกอย่างน้อย 1 ช่วง";
  return Object.keys(errors).length ? { name, errors } : { name };
}

const plain = (name: string) => name.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
export const sameName = (a: string, b: string) => plain(a) === plain(b);

/** Why a name was added to no period. */
export function notAddedText(refused: Refused[], several: boolean) {
  if (!several && refused[0].reason === "cancelled") return GROUP_CANCELLED;
  if (!several) return refused[0].reason === "started" ? GROUP_LOCKED : "มีคนเข้าร่วมก่อนพอดี ก๊วนเต็มแล้ว";
  const [cancelled, started, full] = [periodNames(refused, "cancelled"), periodNames(refused, "started"), periodNames(refused, "full")];
  return [cancelled && `ช่วง ${cancelled} ถูกยกเลิกแล้ว`, started && `ช่วง ${started} เริ่มแล้ว`, full && `ช่วง ${full} เต็มก่อนพอดี`, "ยังไม่ได้เพิ่มช่วงไหน"].filter(Boolean).join(" ");
}

export function reasonWhy(reason: Reason, several: boolean) {
  if (reason === "full") return several ? PERIOD_FULL : GROUP_FULL;
  if (reason === "updated") return SITE_UPDATED;
  if (reason === "started") return several ? PERIOD_LOCKED : GROUP_LOCKED;
  if (reason === "cancelled") return several ? PERIOD_CANCELLED : GROUP_CANCELLED;
  return reason === "gone" ? "รายชื่อเปลี่ยนไปแล้ว ดูรายชื่อล่าสุดก่อน" : SAVE_FAILED;
}

/** The question before taking someone out. `byAdmin`: an Admin asks, not the organizer. */
export function removeQuestion({ name, guest }: Pick<Person, "name" | "guest">, several: boolean, byAdmin = false) {
  return {
    title: several ? `นำ${name}ออกจากช่วงไหน?` : `นำ${name}ออกจากก๊วน?`,
    detail: guest ? "คุณเพิ่มกลับได้ภายหลัง" : `${name}จะเข้าร่วม${several ? "ก๊วนนี้" : ""}เองอีกไม่ได้ จนกว่า${byAdmin ? "คนจัดหรือผู้ดูแลระบบ" : "คุณ"}จะเพิ่มกลับ`,
  };
}

/** The periods someone can be added back to: with room, not started, and without them. */
export const backTo = (periods: PeriodView[], { inPeriods }: Pick<RemovedPerson, "inPeriods">) =>
  periods.filter((p) => p.state === "open" && !inPeriods.includes(p.id));
