"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CreateResult } from "@/app/group-actions";
import { Note } from "@/components/account-page";
import { FailedNote, useKeepOnReload, whyFailed } from "@/components/failed-note";
import { Field, FieldError, SelectField } from "@/components/field";
import { AdminBox } from "@/components/groups/admin-box";
import { Icon } from "@/components/icons";
import { askText, EDIT_FAILED, MAIN_FIXED, noMessages, type Asked, type EditResult } from "@/lib/edit-rules";
import {
  breaksOf, CONTACT_MAX, checkGroup, END_TIMES, nextPeriod, PLACES_MAX, placesOf, SKILLS, TIMES,
  type GroupErrors, type GroupInput, type PeriodErrors, type PeriodInput, type SavedGroup,
} from "@/lib/group-rules";
import { keep, takeKept } from "@/lib/kept-form";
import { newId } from "@/lib/new-id";
import { PERIOD_LOCKED } from "@/lib/manage-rules";
import { addDays, formatThaiDay } from "@/lib/thai-date";
import "./group-view.css"; // the question

const FAILED = "สร้างก๊วนไม่สำเร็จ ลองอีกครั้ง";
const SAVING = "กำลังบันทึก";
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
} & ({ create: (requestId: string, input: GroupInput) => Promise<CreateResult>; edit?: undefined } | { edit: Edit; create?: undefined });
/** For a group that is there already. `start` is how it is now. */
type Edit = {
  groupId: string;
  /** When it last changed. Goes back with the form, so nobody writes over a change they have not seen. */
  seen: string | null;
  saved: SavedGroup;
  /** The name of the organizer, when an Admin edits it for them */
  managedFor: string | null;
  /** How many people besides the organizer are in each period, by its id */
  others: Record<string, number>;
  save: (groupId: string, seen: string | null, input: GroupInput, confirmed: string[]) => Promise<EditResult>;
};
type Draft = { requestId: string; seen?: string | null; input: GroupInput };

const withKeys = (input: GroupInput): Values => ({ ...input, periods: input.periods.map((p, key) => ({ ...p, key })) });
const withoutKeys = ({ periods, ...rest }: Values): GroupInput => ({
  ...rest,
  periods: periods.map(({ id, start, end, courts, capacity }) => ({ ...(id && { id }), start, end, courts, capacity })),
});

/** Makes a new group, or with `edit` changes one. */
export function GroupForm({ courts, owner, today, start, create, edit }: Props) {
  const draftName = edit ? `edit-group:${edit.groupId}` : DRAFT;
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
  const seen = useRef(edit?.seen ?? null);
  const [outdated, setOutdated] = useState(false);
  const [asked, setAsked] = useState<Asked[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const nextKey = useRef(start.periods.length);
  const focusNext = useRef("");

  // Back from login, which the server asked for in the middle of the form, or loaded again after an update of the site
  useEffect(() => {
    const draft = takeKept<Draft>({ name: draftName, owner });
    if (!draft) return;
    requestId.current = draft.requestId;
    seen.current = draft.seen ?? null;
    nextKey.current = draft.input.periods.length;
    // After the first render, because the server cannot know the draft
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setValues(withKeys(draft.input));
  }, [draftName, owner]);
  // `seen` stays the one of the values: after loading again, nobody writes over a change they have not seen.
  const keepDraft = (use?: { reload: true }) =>
    keep({ name: draftName, owner }, { requestId: requestId.current, seen: seen.current, input: withoutKeys(values) } satisfies Draft, use);
  useKeepOnReload(message, keepDraft);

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
    checkGroup(input, { saved: edit?.saved, openingHours: courts.find(({ id }) => String(id) === input.courtId)?.openingHours });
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

  /** `confirmed` are periods that may be cancelled although others are in them. */
  const submit = async (confirmed: string[] = []) => {
    if (busy.current) return;
    setMessage("");
    const input = withoutKeys(values);
    if (!check(input).group) return setTried((n) => n + 1);

    busy.current = true;
    setSaving(true);
    requestId.current ||= newId();
    let result: EditResult;
    try {
      result = edit ? await edit.save(edit.groupId, seen.current, input, confirmed) : await create(requestId.current, input);
    } catch (error) {
      result = { message: whyFailed(error, edit ? EDIT_FAILED : FAILED) };
    }
    if (result.next) {
      if (result.keep) keepDraft();
      // The button stays off while the next page opens. Back from there must not open this filled form again.
      return router.replace(result.next);
    }
    busy.current = false;
    setSaving(false);
    if (result.ask) {
      setAsked(result.ask);
      dialog.current?.showModal();
      return;
    }
    dialog.current?.close();
    setOutdated(Boolean(result.reload));
    if (result.errors) {
      setRefused(result.errors);
      setTried((n) => n + 1);
    }
    setMessage(result.message ?? "");
  };

  /** "No" keeps the periods, so they come back in the form. */
  const keepPeriods = () => {
    const back = withKeys(start).periods.filter(({ id }) => asked.some((p) => p.id === id) && !values.periods.some((p) => p.id === id));
    change({ periods: [...back.map((p) => ({ ...p, key: nextKey.current++ })), ...values.periods].sort((a, b) => a.start.localeCompare(b.start)) });
    dialog.current?.close();
  };

  const started = (id?: string) => Boolean(edit?.saved.periods.find((p) => p.id === id)?.started);
  const fixed = Boolean(edit?.saved.periods.some((p) => p.started));
  const byAdmin = typeof edit?.managedFor === "string";
  const organizer = byAdmin ? "คนจัด" : "คุณ";
  const question = askText(asked);
  const last = addDays(today, DAYS_AHEAD);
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
          {byAdmin && <AdminBox>กำลังแก้ก๊วนของ {edit.managedFor}</AdminBox>}
          {edit && <Note plain>{noMessages(byAdmin)}</Note>}
          <section className="card">
            <h2>ข้อมูลหลัก</h2>
            {fixed && <Note plain>{MAIN_FIXED}</Note>}
            <Field {...set("name")} disabled={fixed} label="ชื่อก๊วน" placeholder="เช่น ก๊วนเย็นวันเสาร์" autoComplete="off" />
            <SelectField {...set("courtId")} disabled={fixed} label="สนาม" hint={`${organizer}ต้องจองสนามกับทางสนามเอง`}>
              <option value="">เลือกสนาม</option>
              {courts.map((court) => (
                <option key={court.id} value={court.id}>
                  {court.name} เขต{court.district}
                </option>
              ))}
            </SelectField>
            <SelectField {...set("date")} disabled={fixed} label="วันที่">
              {/* A day from before login can be gone from the list by now */}
              {(values.date < today || values.date > last) && <option value={values.date}>{formatThaiDay(values.date)}</option>}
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
                  others={edit?.others[period.id ?? ""]}
                  started={started(period.id)}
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
                  <small>นับรวม{organizer}เป็น 1 คนในทุกช่วง</small>
                </div>
              </>
            ) : (
              <small>
                ใช้เมื่อจำนวนคอร์ทหรือคนไม่เท่ากันตลอด
                <br />
                นับรวม{organizer}เป็น 1 คน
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
            {message && <FailedNote>{message}</FailedNote>}
            {outdated ? (
              // A new visit: a reload would let Firefox put the old values back
              <button type="button" className="button primary" onClick={() => window.location.replace(window.location.pathname)}>
                ดูข้อมูลล่าสุด
              </button>
            ) : (
              <button className="button primary" aria-disabled={saving}>
                {saving ? SAVING : edit ? "บันทึก" : "สร้างก๊วน"}
              </button>
            )}
          </div>
        </div>
      </fieldset>

      {edit && (
        // A press on the dark area around the question lands on the dialog itself.
        <dialog
          ref={dialog} className="confirm" aria-labelledby="delete-title" aria-describedby="delete-detail"
          onCancel={(event) => {
            event.preventDefault();
            if (!saving) keepPeriods();
          }}
          onClick={(event) => event.target === event.currentTarget && !saving && keepPeriods()}
        >
          <div>
            <h2 id="delete-title">{question.title}</h2>
            <p id="delete-detail">{question.detail}</p>
            <div className="confirm-buttons">
              <button type="button" className="button danger" aria-disabled={saving} onClick={() => void submit(asked.map((p) => p.id))}>
                {saving ? SAVING : "ลบช่วง"}
              </button>
              <button type="button" className="button" aria-disabled={saving} onClick={() => !saving && keepPeriods()}>
                ไม่ลบ
              </button>
            </div>
          </div>
        </dialog>
      )}
    </form>
  );
}

type PeriodProps = {
  period: Period;
  /** Left out when the group has one period */
  number?: number;
  errors: PeriodErrors;
  /** People in it besides the organizer, when it is there already */
  others?: number;
  /** Nothing in it can change any more */
  started: boolean;
  onChange: (part: Partial<PeriodInput>) => void;
  onRemove: () => void;
};

function PeriodFields({ period, number, errors, others = 0, started, onChange, onRemove }: PeriodProps) {
  const { key } = period;
  const set = (name: keyof PeriodInput) => ({
    name: `${name}-${key}`,
    value: period[name],
    error: errors[name],
    disabled: started,
    onChange: (event: { target: { value: string } }) => onChange({ [name]: event.target.value }),
  });
  const none = <option value="">เลือกเวลา</option>;
  return (
    <div className="period" role="group" aria-label={number ? `ช่วงที่ ${number}` : "เวลาและจำนวนคน"}>
      {number && (
        <div className="period-head">
          <h3>ช่วงที่ {number}</h3>
          {!started && (
            <button type="button" className="button" aria-label={`ลบช่วงนี้ ช่วงที่ ${number}`} onClick={onRemove}>
              ลบช่วงนี้
            </button>
          )}
        </div>
      )}
      <div className="period-fields">
        <SelectField {...set("start")} label="เวลาเริ่ม">
          {none}
          {period.start && !TIMES.includes(period.start) && <option>{period.start}</option>}
          {startOptions}
        </SelectField>
        <SelectField {...set("end")} label="เวลาจบ">
          {none}
          {period.end && !END_TIMES.includes(period.end) && <option>{period.end}</option>}
          {endOptions}
        </SelectField>
        <Field {...set("courts")} label="จำนวนคอร์ท" inputMode="numeric" autoComplete="off" />
        <Field {...set("capacity")} label="รับได้กี่คน" inputMode="numeric" autoComplete="off" />
      </div>
      {started ? <small>{PERIOD_LOCKED}</small> : others > 0 && <small>มีคนอื่น {others} คนลงช่วงนี้แล้ว อย่าลืมบอกเขา</small>}
      {errors.overlap && <FieldError focusable>{errors.overlap}</FieldError>}
    </div>
  );
}
