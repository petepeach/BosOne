// What the organizer can change of a group, and the words for it. The database checks it again in edit_group.
import type { GroupErrors, GroupInput, SavedGroup } from "./group-rules";
import { isCancelled, waiting, type GroupView, type PeriodView } from "./group-view";

/** A period that is about to be cancelled with others in it. `people` leaves out the organizer. */
export type Asked = { id: string; time: string; people: number };
export type EditResult = {
  errors?: GroupErrors;
  message?: string;
  /** Nothing was saved, and the form is out of date. It has to be opened again. */
  reload?: boolean;
  /** Ask about these periods, then send the same again with their ids */
  ask?: Asked[];
  next?: string;
  keep?: boolean;
};

export const EDIT_FAILED = "บันทึกไม่สำเร็จ ลองอีกครั้ง";
export const noMessages = (byAdmin?: boolean) => `BOS ยังไม่ส่งแจ้งเตือน กรุณาบอก${byAdmin ? "คนจัดและ" : ""}คนในก๊วนเอง`;
export const MAIN_FIXED = "ช่วงแรกเริ่มแล้ว แก้ชื่อก๊วน สนาม และวันที่ไม่ได้";
export const STALE = "ก๊วนนี้ถูกแก้ไปแล้วหลังจากคุณเปิดหน้านี้ ข้อมูลของคุณจึงยังไม่ถูกบันทึก";
export const JUST_STARTED = "มีช่วงที่เริ่มไปแล้วระหว่างที่คุณแก้ ข้อมูลของคุณจึงยังไม่ถูกบันทึก";
export const CANCEL_FAILED = "ยกเลิกก๊วนไม่สำเร็จ ลองอีกครั้ง";
export const CANCEL_STARTED = "ช่วงแรกเริ่มแล้ว ยกเลิกทั้งก๊วนไม่ได้";
export const cancelledNow = (byAdmin: boolean) => `ยกเลิกก๊วนแล้ว อย่าลืมบอก${byAdmin ? "คนจัดและ" : ""}คนในก๊วน`;

export const canEdit = (group: Pick<GroupView, "periods">) => waiting(group).length > 0;
const begun = (period: PeriodView) => period.state === "started" || period.state === "past";
export const hasBegun = (group: Pick<GroupView, "periods">) => group.periods.some(begun);
/** The whole group: only until its first period starts. */
export const canCancel = (group: Pick<GroupView, "periods">) => !isCancelled(group) && !hasBegun(group);

/** The form with everything as it is now. Cancelled periods are not in it. */
export function editForm(group: GroupView, contact: string | null): GroupInput {
  return {
    name: group.name,
    courtId: String(group.court.id),
    date: group.date,
    skill: group.skill ?? "",
    fee: group.fee === null ? "" : String(group.fee),
    contact: contact ?? "",
    periods: group.periods.filter((p) => p.state !== "cancelled").map((p) => {
      const [start, end] = p.time.split("–");
      return { id: p.id, start, end, courts: String(p.courts), capacity: String(p.capacity) };
    }),
  };
}

export const savedGroup = (group: GroupView, byAdmin = false): SavedGroup => ({
  byAdmin,
  courtId: String(group.court.id),
  date: group.date,
  periods: editForm(group, null).periods.map(({ id, start, end }) => ({
    id: id!, start, end, started: begun(group.periods.find((p) => p.id === id)!),
  })),
});

export const tooFew = (people: number) => `ตอนนี้มี ${people} คน จำนวนสูงสุดต้องไม่ต่ำกว่า ${people}`;

/** The question before periods with other people in them are cancelled. */
export function askText(asked: Asked[]) {
  const who = asked.length > 1 ? asked.map((p) => `${p.people} คนลงช่วง ${p.time} น.`).join(" และ ") : `${asked[0]?.people} คนลงช่วงนี้`;
  return {
    title: `ลบช่วง ${asked.map((p) => `${p.time} น.`).join(" และ ")}?`,
    detail: `มี ${who} ทุกคนจะหลุดออก เปิดกลับไม่ได้ และ BOS ยังไม่ส่งแจ้งเตือน`,
  };
}
