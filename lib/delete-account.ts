// What a person reads before they delete their account, and what they type.
import { hasBegun } from "./edit-rules";
import { waiting, type GroupView } from "./group-view";
import type { MyGroup } from "./my-groups";

/** What a person types to delete their account. */
export const DELETE_WORD = "ลบบัญชี";
export const DELETE_WORD_WRONG = `พิมพ์ "${DELETE_WORD}" ให้ตรง บัญชีของคุณยังอยู่`;
export const DELETE_FAILED = "ลบบัญชีไม่สำเร็จ ยังไม่มีอะไรเปลี่ยน ลองอีกครั้ง";
/** Stands for everyone who deleted their account, in the periods that had started. */
export const DELETED_PERSON = "ผู้ใช้ที่ลบบัญชี";

const TELL_THEM = "BOS ยังไม่ส่งแจ้งเตือน กรุณาบอกคนในก๊วนก่อนลบบัญชี";

/** The periods that are still to come of a group that has begun. The organizer, who is in every period, does not count. */
const restEnds = (group: GroupView) =>
  `${group.name}เริ่มแล้ว ${waiting(group)
    .map(({ time, people }) => `ช่วง ${time} น. ที่ยังไม่เริ่มจะถูกยกเลิก ${people > 1 ? `มีคนอื่น ${people - 1} คนลงช่วงนี้` : "ไม่มีคนอื่นลงช่วงนี้"}`)
    .join(" ")}`;

/** What deleting does to the groups of this person, only what is true for them. The database function delete_account does it. */
export function groupEffects({ joined, organized, hasContact }: { joined: MyGroup[]; organized: MyGroup[]; hasContact: boolean }): string[] {
  const ending = organized.map(({ group }) => group).filter((group) => waiting(group).length);
  const begun = ending.filter(hasBegun);
  const whole = ending.length - begun.length;
  const places = joined.reduce((sum, { group, mine }) => sum + waiting(group).filter(({ id }) => mine.includes(id)).length, 0);
  return [
    whole && `ก๊วนที่คุณจัด ${whole} ก๊วนจะถูกยกเลิก`,
    ...begun.map(restEnds),
    ending.length && TELL_THEM,
    hasContact && "คนในก๊วนจะไม่เห็นช่องทางติดต่อของคุณอีก",
    places && `ชื่อของคุณจะออกจากช่วงที่ยังไม่เริ่ม ${places} ช่วง`,
  ].filter((text): text is string => Boolean(text));
}
