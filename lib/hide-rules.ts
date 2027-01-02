// The words for hiding a group. Only an Admin reads them.
export const HIDDEN = "ซ่อนอยู่";
export const WHO_SEES = "คนนอกก๊วนไม่เห็นก๊วนนี้ คนในก๊วนยังเปิดดูได้";
export const SHOWN_NOW = "แสดงก๊วนแล้ว";
export const HIDE_FAILED = "ซ่อนก๊วนไม่สำเร็จ ลองอีกครั้ง";
export const SHOW_FAILED = "แสดงก๊วนไม่สำเร็จ ลองอีกครั้ง";

/** The question before hiding. `managedFor` is the name of the organizer, or null when that is the Admin. */
export const hideQuestion = (managedFor: string | null) => ({
  title: managedFor === null ? "ซ่อนก๊วนนี้?" : `ซ่อนก๊วนของ${managedFor}?`,
  detail: "คนนอกก๊วนจะไม่เห็นก๊วนนี้ คนในก๊วนยังเปิดดูได้",
});
