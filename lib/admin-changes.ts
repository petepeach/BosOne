// The words for what an Admin changed in the group of someone else. Only an Admin reads them.

/** What the database keeps, in the table `admin_changes` */
const WHAT = {
  details: "แก้ข้อมูลก๊วน",
  period_added: "เพิ่มช่วงเวลา",
  period_changed: "แก้ช่วงเวลา",
  period_removed: "ลบช่วงเวลา",
  cancelled: "ยกเลิกก๊วน",
  person_added: "เพิ่มคน",
  person_removed: "นำคนออก",
  person_added_back: "เพิ่มคนกลับ",
  hidden: "ซ่อนก๊วน",
  shown: "แสดงก๊วนอีกครั้ง",
};

export type AdminChange = {
  /** When, such as 2027-01-02T01:45:00Z */
  at: string;
  what: (keyof typeof WHAT)[];
  /** Null when that Admin deleted their account */
  admin: string | null;
};

export const CHANGES_TITLE = "ประวัติการแก้ของผู้ดูแลระบบ";
export const NO_CHANGES = "ยังไม่มีการแก้";
export const CHANGES_FAILED = "โหลดประวัติไม่สำเร็จ ลองเปิดหน้านี้อีกครั้ง";
export const DELETED_ADMIN = "ผู้ใช้ที่ลบบัญชี";

/** Whose group it is. `managedFor` is the name of the organizer, or null when that is the Admin who reads it. */
export const changesIntro = (managedFor: string | null) =>
  `${managedFor === null ? "สิ่งที่ผู้ดูแลระบบคนอื่นแก้ในก๊วนของคุณ" : `สิ่งที่ผู้ดูแลระบบแก้ในก๊วนของ${managedFor}`} เก็บไว้ 1 ปี เฉพาะผู้ดูแลระบบเห็น`;

export const changeText = ({ what }: Pick<AdminChange, "what">) => what.map((one) => WHAT[one]).join(", ");
