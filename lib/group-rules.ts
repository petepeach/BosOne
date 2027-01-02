import { CLOSED, playTimes } from "./opening-hours";
import { addDays, thaiToday } from "./thai-date";

export const SKILLS = ["มือใหม่", "พอเล่นได้", "กลาง", "เก่ง", "ทุกระดับ"];
export const NAME_MAX = 60;
export const PLACES_MAX = 100;
export const CONTACT_MAX = 200;
export const COURT_GONE = "สนามนี้เลือกไม่ได้แล้ว เลือกสนามอื่น";

/** 00:00, 00:30 ... 23:30 */
export const TIMES = Array.from({ length: 48 }, (_, i) => `${String(i >> 1).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
/** A period can end at midnight, but not start then. */
export const END_TIMES = [...TIMES, "24:00"];

/** What a person typed or chose. Everything is text until it is checked. */
export type PeriodInput = { /** Only for a period that is saved already */ id?: string; start: string; end: string; courts: string; capacity: string };
export type GroupInput = {
  name: string;
  courtId: string;
  date: string;
  skill: string;
  fee: string;
  contact: string;
  periods: PeriodInput[];
};
export type PeriodErrors = Partial<Record<keyof PeriodInput | "overlap", string>>;
export type GroupErrors = Partial<Record<Exclude<keyof GroupInput, "periods"> | "total", string>> & {
  /** One for each period, in the order of the form */
  periods?: PeriodErrors[];
};
export type Group = {
  name: string;
  courtId: number;
  date: string;
  skill: string | null;
  fee: number | null;
  contact: string | null;
  periods: { id?: string; start: string; end: string; courts: number; capacity: number }[];
};

/** A group as it is now, to check an edit against: what stays the same is not checked again. */
export type SavedGroup = Pick<GroupInput, "courtId" | "date"> & {
  periods: { id: string; start: string; end: string; /** Cannot change any more */ started: boolean }[];
  /** An Admin edits it, not its organizer */
  byAdmin?: boolean;
};

const text = (value: unknown) => (typeof value === "string" ? value.replace(/\p{Cc}/gu, "") : "");
const visible = (value: string) => value.replace(/[\p{C}\p{Z}]/gu, "") !== "";
/** Thai digits count as numbers too. */
const digits = (value: unknown) => text(value).trim().replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50));
const whole = (value: unknown) => (/^\d{1,3}$/.test(digits(value)) ? Number(digits(value)) : null);

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const END = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;
const isDate = (value: string) =>
  /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);

export const placesOf = (periods: PeriodInput[]) => periods.reduce((sum, p) => sum + (whole(p.capacity) ?? 0), 0);

/** Times between periods when nobody plays, such as "20:00–20:30". */
export function breaksOf(periods: PeriodInput[]) {
  const sorted = periods.filter((p) => p.start && p.start < p.end).sort((a, b) => a.start.localeCompare(b.start));
  return sorted.slice(1).flatMap((p, i) => (sorted[i].end < p.start ? [`${sorted[i].end}–${p.start}`] : []));
}

/** A new period starts when the last one ends, and lasts an hour. */
export function nextPeriod(periods: PeriodInput[]): PeriodInput {
  const last = periods.at(-1)?.end ?? "";
  const start = TIMES.includes(last) ? last : "";
  return { start, end: (start && END_TIMES[END_TIMES.indexOf(start) + 2]) || "", courts: "", capacity: "" };
}

export const emptyGroup = (courtId = "", now = new Date()): GroupInput => {
  const today = thaiToday(now);
  const day = new Date(today).getUTCDay();
  return {
    name: "",
    courtId,
    date: addDays(today, day === 6 ? 7 : 6 - day), // the next Saturday
    skill: "",
    fee: "",
    contact: "",
    periods: [{ start: "19:00", end: "20:00", courts: "", capacity: "" }],
  };
};

/**
 * Checks the group form. `group` is there only when everything is right.
 * `openingHours` are those of the chosen court, as written there.
 * Leave out `now` in a browser, because its clock can be wrong. The server checks the start time.
 * `saved` is for an edit. Opening hours count only for a period whose time, court or day changes.
 */
export function checkGroup(
  input: unknown, { openingHours, now, saved }: { openingHours?: string | null; now?: Date; saved?: SavedGroup } = {},
): { group?: Group; errors: GroupErrors } {
  const form = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  const errors: GroupErrors = {};

  const typedName = text(form.name);
  if (!visible(typedName)) errors.name = "ใส่ชื่อก๊วน";
  else if ([...typedName].length > NAME_MAX) errors.name = `ชื่อก๊วนยาวได้ไม่เกิน ${NAME_MAX} ตัว`;

  const courtId = text(form.courtId);
  if (!/^[1-9]\d{0,14}$/.test(courtId)) errors.courtId = "เลือกสนาม";

  const date = text(form.date);
  const dated = isDate(date);
  const open = dated ? playTimes(openingHours, date) : null;
  if (!dated) errors.date = "เลือกวันที่";

  const skill = text(form.skill);
  if (skill && !SKILLS.includes(skill)) errors.skill = "เลือกระดับฝีมือจากรายการ";

  const fee = digits(form.fee);
  if (fee && !/^\d{1,6}(\.\d{1,2})?$/.test(fee)) errors.fee = "ใส่เป็นตัวเลขตั้งแต่ 0 บาทขึ้นไป";

  const contact = text(form.contact).trim();
  if ([...contact].length > CONTACT_MAX) errors.contact = `ช่องทางติดต่อยาวได้ไม่เกิน ${CONTACT_MAX} ตัว`;

  // Every period takes at least 2 places, so more than 50 is always too many.
  const list = (Array.isArray(form.periods) ? form.periods : []).slice(0, PLACES_MAX / 2 + 1);
  const periods = list.map((item) => {
    const p = (typeof item === "object" && item !== null ? item : {}) as Record<string, unknown>;
    const id = text(p.id);
    return { ...(id && { id }), start: text(p.start), end: text(p.end), courts: whole(p.courts) ?? 0, capacity: whole(p.capacity) ?? 0 };
  });
  const several = periods.length > 1;
  const timed = (p: { start: string; end: string }) => TIME.test(p.start) && END.test(p.end) && p.start < p.end;
  const limits = open === CLOSED ? null : open;
  const before = (p: { id?: string }) => saved?.periods.find(({ id }) => id === p.id);
  const samePlace = saved?.courtId === courtId && saved?.date === date;
  const unmoved = (p: { id?: string; start: string; end: string }) =>
    samePlace && before(p)?.start === p.start && before(p)?.end === p.end;
  if (open === CLOSED && !(periods.length && periods.every(unmoved))) errors.date = "สนามปิดในวันที่เลือก เลือกวันอื่น";
  const periodErrors = periods.map((p, i) => {
    const wrong: PeriodErrors = {};
    if (before(p)?.started) return wrong;
    const hours = unmoved(p) ? null : limits;
    if (!TIME.test(p.start)) wrong.start = "เลือกเวลาเริ่ม";
    else if (hours && p.start < hours.opens) wrong.start = `สนามเปิด ${hours.opens} น. เลือกเวลาเริ่มตั้งแต่เวลานี้`;
    else if (now && dated && new Date(`${date}T${p.start}:00+07:00`) <= now) wrong.start = "เวลาเริ่มต้องยังไม่ผ่านไป";
    if (!END.test(p.end)) wrong.end = "เลือกเวลาจบ";
    else if (TIME.test(p.start) && p.end <= p.start) wrong.end = "ต้องอยู่หลังเวลาเริ่ม";
    else if (hours && p.end > hours.closes) wrong.end = `สนามปิด ${hours.closes} น. เลือกเวลาจบไม่เกินเวลานี้`;
    const other = timed(p) && periods.slice(0, i).find((q) => timed(q) && p.start < q.end && q.start < p.end);
    if (other) wrong.overlap = `เวลาซ้อนกับช่วง ${other.start}–${other.end} น.`;
    if (p.courts < 1) wrong.courts = "ต้องมีอย่างน้อย 1 คอร์ท";
    if (p.capacity < 2) {
      // "1000" is too long to be read as a number here, but it is not too few.
      const tooMany = /^0*[1-9]\d{3,}$/.test(digits((list[i] as PeriodInput | null)?.capacity));
      wrong.capacity = tooMany ? `ได้ไม่เกิน ${PLACES_MAX} คน` : `ต้องรับอย่างน้อย 2 คน รวม${saved?.byAdmin ? "คนจัด" : "คุณ"}`;
    } else if (!several && p.capacity > PLACES_MAX) wrong.capacity = `ได้ไม่เกิน ${PLACES_MAX} คน`;
    return wrong;
  });
  if (periodErrors.some((wrong) => Object.keys(wrong).length)) errors.periods = periodErrors;

  const total = periods.reduce((sum, p) => sum + p.capacity, 0);
  if (!periods.length) errors.total = "ใส่ช่วงเวลาอย่างน้อย 1 ช่วง";
  else if (several && total > PLACES_MAX) errors.total = `รวมทุกช่วงได้ไม่เกิน ${PLACES_MAX} ที่ ตอนนี้ ${total} ที่`;

  if (Object.keys(errors).length) return { errors };
  return {
    errors,
    group: {
      name: typedName.trim(),
      courtId: Number(courtId),
      date,
      skill: skill || null,
      fee: fee ? Number(fee) : null,
      contact: visible(contact) ? contact : null,
      periods: periods.sort((a, b) => a.start.localeCompare(b.start)),
    },
  };
}
