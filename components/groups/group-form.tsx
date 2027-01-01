"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CreateResult } from "@/app/group-actions";
import { Note } from "@/components/account-page";
import { Field, FieldError, SelectField } from "@/components/field";
import { Icon } from "@/components/icons";
import {
  breaksOf, CONTACT_MAX, checkGroup, END_TIMES, nextPeriod, PLACES_MAX, placesOf, SKILLS, TIMES,
  type GroupErrors, type GroupInput, type PeriodErrors, type PeriodInput,
} from "@/lib/group-rules";
import { keep, takeKept } from "@/lib/kept-form";
import { addDays, formatThaiDay } from "@/lib/thai-date";

const FAILED = "สร้างก๊วนไม่สำเร็จ ลองอีกครั้ง";
const DRAFT = "new-group";
/** How far ahead a group can be: today, and up to this many days later */
const DAYS_AHEAD = 60;
// Made once, so typing does not build these long lists again
const startOptions = TIMES.map((time) => <option key={time}>{time}</option>);
const endOptions = END_TIMES.map((time) => <option key={time}>{time}</option>);

const never = () => () => {};

type Period = PeriodInput & { key: number };
type Values = Omit<GroupInput, "periods"> & { periods: Period[] };
export type CourtOption = { id: number; name: string; district: string; openingHours: string | null };
type Props = {
  courts: CourtOption[];
  /** The id of the member who opened the page */
  owner: string;
  /** The day it is now in Thailand */
  today: string;
  start: GroupInput;
  create: (requestId: string, input: GroupInput) => Promise<CreateResult>;
};

/** crypto.randomUUID is missing on a plain http address, such as a phone that opens a computer on the same Wi-Fi. */
function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  return [...b].map((n, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + n.toString(16).padStart(2, "0")).join("");
}
const withKeys = (input: GroupInput): Values => ({ ...input, periods: input.periods.map((p, key) => ({ ...p, key })) });
const withoutKeys = ({ periods, ...rest }: Values): GroupInput => ({
  ...rest,
  periods: periods.map(({ start, end, courts, capacity }) => ({ start, end, courts, capacity })),
});

export function GroupForm({ courts, owner, today, start, create }: Props) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  // Off until the page's script runs. Before that, typing would be lost and the browser itself would send the form,
  // with the contact in the address.
  const ready = useSyncExternalStore(never, () => true, () => false);
  const addButton = useRef<HTMLButtonElement>(null);
  const [values, setValues] = useState(() => withKeys(start));
  const [tried, setTried] = useState(0);
  // Only the server can find these. They are for the values that were sent, so any change clears them.
  const [refused, setRefused] = useState<GroupErrors>({});
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  // Stays the same until the answer arrives, also when something changes: trying again after a lost connection
  // never makes a second group, but changes the one that was made.
  const requestId = useRef("");
  const nextKey = useRef(start.periods.length);
  const focusNext = useRef("");

  // Back from login, which the server asked for in the middle of the form.
  useEffect(() => {
    const draft = takeKept<{ requestId: string; input: GroupInput }>({ name: DRAFT, owner });
    if (!draft) return;
    requestId.current = draft.requestId;
    nextKey.current = draft.input.periods.length;
    // After the first render, because the server cannot know the draft
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setValues(withKeys(draft.input));
  }, [owner]);

  useEffect(() => {
    const wrong = tried ? form.current?.querySelector<HTMLElement>('[aria-invalid], .error[tabindex="-1"]') : null;
    wrong?.focus({ preventScroll: true });
    // The whole field with its message, clear of the menu at the bottom
    (wrong?.closest(".field") ?? wrong)?.scrollIntoView({ block: "nearest" });
  }, [tried]);
  useEffect(() => {
    if (focusNext.current) document.getElementById(focusNext.current)?.focus();
    focusNext.current = "";
  }, [values.periods.length]);

  const dayOptions = useMemo(
    () =>
      Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => addDays(today, i)).map((day) => (
        <option key={day} value={day}>
          {formatThaiDay(day)}
        </option>
      )),
    [today],
  );
  const check = (input: GroupInput) =>
    checkGroup(input, { openingHours: courts.find(({ id }) => String(id) === input.courtId)?.openingHours });
  const errors: GroupErrors = tried ? { ...refused, ...check(withoutKeys(values)).errors } : {};
  const change = (part: Partial<Values>) => {
    setValues((old) => ({ ...old, ...part }));
    setRefused({});
  };
  const set = (name: Exclude<keyof GroupInput, "periods">) => ({
    name,
    value: values[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) => change({ [name]: event.target.value }),
  });
  const changePeriod = (key: number, part: Partial<PeriodInput>) =>
    change({ periods: values.periods.map((p) => (p.key === key ? { ...p, ...part } : p)) });
  const add = () => {
    const key = nextKey.current++;
    focusNext.current = `start-${key}`;
    change({ periods: [...values.periods, { ...nextPeriod(values.periods), key }] });
  };
  const remove = (key: number) => {
    addButton.current?.focus();
    change({ periods: values.periods.filter((p) => p.key !== key) });
  };

  const submit = async () => {
    if (busy.current) return;
    setMessage("");
    const input = withoutKeys(values);
    if (!check(input).group) return setTried((n) => n + 1);

    busy.current = true;
    setSaving(true);
    requestId.current ||= newId();
    let result: CreateResult;
    try {
      result = await create(requestId.current, input);
    } catch {
      result = { message: FAILED };
    }
    if (result.next) {
      if (result.keep) keep({ name: DRAFT, owner }, { requestId: requestId.current, input });
      // The button stays off while the next page opens. Back from there must not open this filled form again.
      return router.replace(result.next);
    }
    busy.current = false;
    setSaving(false);
    if (result.errors) {
      setRefused(result.errors);
      setTried((n) => n + 1);
    }
    setMessage(result.message ?? "");
  };

  const several = values.periods.length > 1;
  const total = placesOf(values.periods);
  const breaks = breaksOf(values.periods);
  return (
    <form
      ref={form}
      method="post"
      className="wrap group-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <fieldset className="ready" disabled={!ready}>
        <div className="main">
          <section className="card">
            <h2>ข้อมูลหลัก</h2>
            <Field {...set("name")} label="ชื่อก๊วน" placeholder="เช่น ก๊วนเย็นวันเสาร์" autoComplete="off" />
            <SelectField {...set("courtId")} label="สนาม" hint="คุณต้องจองสนามกับทางสนามเอง">
              <option value="">เลือกสนาม</option>
              {courts.map((court) => (
                <option key={court.id} value={court.id}>
                  {court.name} เขต{court.district}
                </option>
              ))}
            </SelectField>
            <SelectField {...set("date")} label="วันที่">
              {/* A day from before login can be gone from the list by now */}
              {values.date < today && <option value={values.date}>{formatThaiDay(values.date)}</option>}
              {dayOptions}
            </SelectField>
          </section>

          <section className={several ? "card several" : "card"}>
            <h2>เวลาและจำนวนคน</h2>
            <div className="periods">
              {values.periods.map((period, i) => (
                <PeriodFields
                  key={period.key}
                  period={period}
                  number={several ? i + 1 : undefined}
                  errors={errors.periods?.[i] ?? {}}
                  onChange={(part) => changePeriod(period.key, part)}
                  onRemove={() => remove(period.key)}
                />
              ))}
            </div>
            <button ref={addButton} type="button" className="button" onClick={add}>
              <Icon name="plus" />
              &nbsp;เพิ่มช่วงเวลา
            </button>
            {several ? (
              <>
                {breaks.map((time) => (
                  <p key={time} className="breaks" role="status">
                    มีช่วงพัก {time} น.
                  </p>
                ))}
                <div className="total">
                  <p role="status">
                    <b>
                      รวมทุกช่วง {total} จาก {PLACES_MAX} ที่
                    </b>
                  </p>
                  <div className={total > PLACES_MAX ? "bar over" : "bar"} aria-hidden="true">
                    <i style={{ width: `${Math.min(100, (total * 100) / PLACES_MAX)}%` }} />
                  </div>
                  {errors.total && <FieldError focusable>{errors.total}</FieldError>}
                  <small>นับรวมคุณเป็น 1 คนในทุกช่วง</small>
                </div>
              </>
            ) : (
              <small>
                ใช้เมื่อจำนวนคอร์ทหรือคนไม่เท่ากันตลอด
                <br />
                นับรวมคุณเป็น 1 คน
              </small>
            )}
          </section>
        </div>

        <div className="side">
          <section className="card">
            <h2>ไม่บังคับ</h2>
            <SelectField {...set("skill")} label="ระดับฝีมือ">
              <option value="">ไม่ระบุ</option>
              {SKILLS.map((skill) => (
                <option key={skill}>{skill}</option>
              ))}
            </SelectField>
            <Field {...set("fee")} label="ค่าใช้จ่ายต่อคน (บาท)" inputMode="decimal" autoComplete="off" />
            <Field
              {...set("contact")}
              label="ช่องทางติดต่อ"
              placeholder="เช่น LINE ID"
              hint="เห็นเฉพาะคนในก๊วนและผู้ดูแลระบบ"
              maxLength={CONTACT_MAX}
              autoComplete="off"
            />
          </section>
          <div className="submit">
            {message && <Note>{message}</Note>}
            <button className="button primary" aria-disabled={saving}>
              {saving ? "กำลังบันทึก" : "สร้างก๊วน"}
            </button>
          </div>
        </div>
      </fieldset>
    </form>
  );
}

type PeriodProps = {
  period: Period;
  /** Left out when the group has one period */
  number?: number;
  errors: PeriodErrors;
  onChange: (part: Partial<PeriodInput>) => void;
  onRemove: () => void;
};

function PeriodFields({ period, number, errors, onChange, onRemove }: PeriodProps) {
  const { key } = period;
  const set = (name: keyof PeriodInput) => ({
    name: `${name}-${key}`,
    value: period[name],
    error: errors[name],
    onChange: (event: { target: { value: string } }) => onChange({ [name]: event.target.value }),
  });
  const none = <option value="">เลือกเวลา</option>;
  return (
    <div className="period" role="group" aria-label={number ? `ช่วงที่ ${number}` : "เวลาและจำนวนคน"}>
      {number && (
        <div className="period-head">
          <h3>ช่วงที่ {number}</h3>
          <button type="button" className="button" aria-label={`ลบช่วงนี้ ช่วงที่ ${number}`} onClick={onRemove}>
            ลบช่วงนี้
          </button>
        </div>
      )}
      <div className="period-fields">
        <SelectField {...set("start")} label="เวลาเริ่ม">
          {none}
          {startOptions}
        </SelectField>
        <SelectField {...set("end")} label="เวลาจบ">
          {none}
          {endOptions}
        </SelectField>
        <Field {...set("courts")} label="จำนวนคอร์ท" inputMode="numeric" autoComplete="off" />
        <Field {...set("capacity")} label="รับได้กี่คน" inputMode="numeric" autoComplete="off" />
      </div>
      {errors.overlap && <FieldError focusable>{errors.overlap}</FieldError>}
    </div>
  );
}
