"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition, type FormEvent, type ReactNode } from "react";
import { Note } from "@/components/account-page";
import { FailedNote, useKeepOnReload, whyFailed } from "@/components/failed-note";
import { Field, FieldError } from "@/components/field";
import { isCancelled, placesText, waiting, type PeriodView } from "@/lib/group-view";
import { keep, takeKept } from "@/lib/kept-form";
import {
  backTo, checkGuest, GROUP_CANCELLED, GROUP_FULL, GROUP_LOCKED, notAddedText, PERIOD_CANCELLED, PERIOD_FULL, PERIOD_LOCKED, reasonWhy, removeQuestion, sameName,
  type GuestErrors, type ManageResult, type Person, type RemovedPerson,
} from "@/lib/manage-rules";
import { SITE_UPDATED } from "@/lib/messages";
import { newId } from "@/lib/new-id";
import { Names, panel, PeriodPicker, PersonRow, tabText } from "./people-list";
import { PeriodRow } from "./period-row";

const never = () => () => {};
const SAVING = "กำลังบันทึก";

type Props = {
  groupId: string;
  /** The id of the member who opened the page */
  owner: string;
  /** That member is an Admin, and not the organizer */
  byAdmin: boolean;
  periods: PeriodView[];
  /** `people` and `removed` have the same order as `periods`. */
  people: Person[][];
  removed: RemovedPerson[][];
  add: (groupId: string, guestId: string, name: string, periodIds: string[]) => Promise<ManageResult>;
  remove: (groupId: string, placeId: string, every: boolean) => Promise<ManageResult>;
  addBack: (groupId: string, removedId: string, periodId: string) => Promise<ManageResult>;
  /** Above the names */
  news: ReactNode;
  /** Below the form, or beside the names on a computer */
  children: ReactNode;
};

/** The names, places and courts of one period at a time, with everything the organizer can change. Opens at the first one that goes on. */
export function ManagePeople({ groupId, owner, byAdmin, periods, people, removed, add, remove, addBack, news, children }: Props) {
  const router = useRouter();
  const id = useId();
  // Presses before the page's script runs would be lost
  const ready = useSyncExternalStore(never, () => true, () => false);
  const [current, setCurrent] = useState(() => Math.max(0, periods.findIndex((p) => p.state !== "past" && p.state !== "cancelled")));
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string>();
  /** Says that it worked. Counts, so that the same words twice start the 3 seconds again. */
  const [done, setDone] = useState({ text: "", count: 0 });
  const [asking, setAsking] = useState<{ remove: Person } | { back: RemovedPerson }>();
  /** The answer that is ticked: a period, or "every" */
  const [answer, setAnswer] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLDivElement>(null);

  const several = periods.length > 1;
  const index = Math.min(current, periods.length - 1);
  const period = periods[index];
  const open = waiting({ periods });
  const canChange = open.includes(period);
  const notice =
    isCancelled({ periods }) ? GROUP_CANCELLED
    : !open.length ? GROUP_LOCKED
    : canChange ? undefined
    : period.state === "cancelled" ? PERIOD_CANCELLED
    : PERIOD_LOCKED;

  useEffect(() => {
    if (!done.text) return;
    const timer = setTimeout(() => setDone((old) => ({ ...old, text: "" })), 3000);
    return () => clearTimeout(timer);
  }, [done]);
  useEffect(() => {
    if (message) alert.current?.scrollIntoView({ block: "nearest" });
  }, [message]);

  /** Sends one change at a time. `then` gets the answer once the page shows the new names. */
  const send = (change: () => Promise<ManageResult>, then: (result: ManageResult) => void) => {
    if (pending) return;
    setMessage(undefined);
    startTransition(async () => {
      let result: ManageResult;
      try {
        result = await change();
      } catch (error) {
        result = { reason: whyFailed(error, "failed") === SITE_UPDATED ? "updated" : "failed" };
      }
      startTransition(() => {
        then(result);
        if (result.next) router.push(result.next);
      });
    });
  };
  const say = (text: string) => setDone(({ count }) => ({ text, count: count + 1 }));
  const sendForPerson = (change: () => Promise<ManageResult>, worked: string) =>
    send(change, ({ reason, next }) => {
      dialog.current?.close();
      if (reason) setMessage(reasonWhy(reason, several));
      else if (!next) say(worked);
      // The button that was pressed is gone, so the keyboard and screen readers go on at the list
      title.current?.focus({ preventScroll: true });
    });

  const ask = (button: HTMLButtonElement, question: NonNullable<typeof asking>, first: string) => {
    button.focus(); // Safari does not do this on a press, and closing the question returns to it
    setAsking(question);
    setAnswer(first);
    dialog.current?.showModal();
  };
  const sendBack = (person: RemovedPerson, to: string) => sendForPerson(() => addBack(groupId, person.id, to), "เพิ่มกลับแล้ว");
  const onBack = (button: HTMLButtonElement, person: RemovedPerson) => {
    if (pending) return;
    const choices = backTo(periods, person);
    if (choices.length === 1 && choices[0] === period) return sendBack(person, period.id);
    ask(button, { back: person }, (choices.find((p) => p === period) ?? choices[0]).id);
  };
  const onYes = () => {
    if (!asking) return;
    if ("remove" in asking) sendForPerson(() => remove(groupId, asking.remove.id, answer === "every"), "นำออกแล้ว");
    else if (answer) sendBack(asking.back, answer);
  };

  const typed = byAdmin ? "เพิ่มโดยพิมพ์ชื่อ" : "คุณเพิ่มชื่อเอง";
  const names = people[index].map((p) => (p.guest ? { ...p, note: typed } : p));
  const removedHere = removed[index];
  const question = asking && "remove" in asking ? removeQuestion(asking.remove, several, byAdmin) : undefined;
  const options =
    !asking ? []
    : "back" in asking ? backTo(periods, asking.back).map((p) => ({ value: p.id, text: `${p.time} น. ${placesText(p)}` }))
    : several ? [{ value: period.id, text: `เฉพาะ ${period.time} น.` }, { value: "every", text: "ทุกช่วงที่ยังไม่เริ่ม" }]
    : [];
  return (
    <>
      <div>
        {news}
        {notice && <Note plain>{notice}</Note>}
        {message && <div ref={alert}><FailedNote>{message}</FailedNote></div>}
        <section className="card">
          <PeriodPicker
            id={id}
            periods={periods.map((p) => ({ ...p, text: tabText(p, `${p.people}/${p.capacity}`) }))}
            index={index}
            onChoose={setCurrent}
          />
          <div {...panel(id, index, periods.length)}>
            <Names
              key={period.id}
              people={names}
              top={<PeriodRow period={period} />}
              title={
                <h2 ref={title} tabIndex={-1}>
                  {several ? "รายชื่อช่วง " : "คนในก๊วน "}
                  {several && <span className="keep">{period.time} น.</span>} <span className="keep">{names.length} คน</span>
                </h2>
              }
              action={(person) =>
                canChange && !person.organizer && (
                  <button
                    type="button"
                    className="button"
                    aria-label={`นำ${person.name}ออก`}
                    disabled={!ready}
                    aria-disabled={pending}
                    onClick={(event) => !pending && ask(event.currentTarget, { remove: person }, period.id)}
                  >
                    นำออก
                  </button>
                )
              }
            />
            {names.length === 1 && <p className="soft">ยังไม่มีคนอื่นลงชื่อ</p>}
          </div>
        </section>
        {removedHere.length > 0 && (
          <section className="card">
            <h2>{several ? "นำออกจากช่วงนี้แล้ว" : "นำออกแล้ว"} <span className="keep">{removedHere.length} คน</span></h2>
            <ul className="people" aria-label="นำออกแล้ว">
              {removedHere.map((person) => {
                const possible = backTo(periods, person).length > 0;
                return (
                  <PersonRow
                    key={person.id}
                    name={person.name}
                    note={person.guest ? typed : person.blocked ? "เข้าร่วมก๊วนนี้เองอีกไม่ได้" : undefined}
                    action={
                      // Someone taken out of a period that has started can still be added to a later one
                      (canChange || possible) && (
                        <button
                          type="button"
                          className={possible ? "button" : "button off"}
                          aria-label={`เพิ่ม${person.name}กลับ`}
                          disabled={!ready || !possible}
                          aria-disabled={pending}
                          onClick={(event) => onBack(event.currentTarget, person)}
                        >
                          เพิ่มกลับ
                        </button>
                      )
                    }
                  />
                );
              })}
            </ul>
          </section>
        )}
      </div>
      {(open.length > 0 || children) && (
        <div>
          {open.length > 0 && (
            <AddPerson
              owner={owner} groupId={groupId} open={open} several={several} tab={period.id} ready={ready} pending={pending}
              taken={people.flat()} pageMessage={message} send={send} add={add} onAdded={() => say("เพิ่มชื่อแล้ว")}
            />
          )}
          {children}
        </div>
      )}

      <div role="status">{done.text && <p key={done.count} className="short-message">{done.text}</p>}</div>
      {/* A press on the dark area around the question lands on the dialog itself. */}
      <dialog
        ref={dialog}
        className="confirm"
        aria-labelledby={`${id}-question`}
        aria-describedby={question && `${id}-detail`}
        onCancel={(event) => pending && event.preventDefault()}
        onClick={(event) => event.target === event.currentTarget && !pending && event.currentTarget.close()}
      >
        {asking && (
          <div>
            <h2 id={`${id}-question`}>{question ? question.title : `เพิ่ม${"back" in asking ? asking.back.name : ""}กลับในช่วงไหน?`}</h2>
            {options.length > 0 && (
              <ul className="group-periods" role="radiogroup" aria-labelledby={`${id}-question`}>
                {options.map(({ value, text }) => (
                  <li key={value} role="presentation">
                    <label className="choose">
                      <input
                        type="radio" name={`${id}-answer`} disabled={pending}
                        checked={answer === value} onChange={() => setAnswer(value)}
                      />
                      <span>{text}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {question && <p id={`${id}-detail`}>{question.detail}</p>}
            <div className="confirm-buttons">
              <button type="button" className={question ? "button danger" : "button primary"} aria-disabled={pending} onClick={onYes}>
                {pending ? SAVING : "remove" in asking ? `นำ${asking.remove.name}ออก` : "เพิ่มกลับ"}
              </button>
              <button type="button" className="button" aria-disabled={pending} onClick={() => !pending && dialog.current?.close()}>
                {question ? "ไม่นำออก" : "ไม่เพิ่ม"}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

/** Adds someone by typing a name, to one or more periods. */
function AddPerson({ owner, groupId, open, several, tab, ready, pending, taken, pageMessage, send, add, onAdded }: {
  owner: string;
  groupId: string;
  /** The periods that have not started */
  open: PeriodView[];
  several: boolean;
  /** The period that is open above. It is ticked until the organizer chooses. */
  tab: string;
  ready: boolean;
  pending: boolean;
  /** Everyone in the group now */
  taken: { name: string }[];
  /** What went wrong beside this form */
  pageMessage?: string;
  send: (change: () => Promise<ManageResult>, then: (result: ManageResult) => void) => void;
  add: Props["add"];
  onAdded: () => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [ticked, setTicked] = useState<string[]>();
  const [errors, setErrors] = useState<GuestErrors>({});
  const [message, setMessage] = useState<string>();
  // Stays the same while nothing changes in the form, so trying again after a lost connection never adds a name twice
  const guestId = useRef("");
  const kept = `add-person:${groupId}`;

  const room = open.filter((p) => p.state === "open");
  const chosen = several ? room.filter((p) => (ticked ?? [tab]).includes(p.id)).map((p) => p.id) : room.map((p) => p.id);

  // Back from login, which the server asked for when the name was sent
  useEffect(() => {
    const typed = takeKept<{ name: string; chosen: string[] }>({ name: kept, owner });
    if (!typed?.name) return;
    // After the first render, because the server cannot know it
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setName(typed.name);
    setTicked(typed.chosen);
  }, [kept, owner]);
  const keepTyped = (use?: { reload: true }) => keep({ name: kept, owner }, { name, chosen }, use);
  useKeepOnReload(message === SITE_UPDATED ? message : pageMessage, keepTyped);
  useEffect(() => {
    const wrong = form.current?.querySelector<HTMLElement>('[aria-invalid], .error[tabindex="-1"]');
    wrong?.focus({ preventScroll: true });
    (wrong?.closest(".field") ?? wrong)?.scrollIntoView({ block: "nearest" });
  }, [errors]);
  useEffect(() => {
    if (message) form.current?.querySelector("[role=alert]")?.scrollIntoView({ block: "nearest" });
  }, [message]);

  const clear = () => {
    setErrors({});
    setMessage(undefined);
  };
  const change = () => {
    clear();
    guestId.current = "";
  };
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (pending || !room.length) return;
    clear();
    const checked = checkGuest(name, chosen);
    if (checked.errors) return setErrors(checked.errors);
    const twice = taken.some((person) => sameName(person.name, checked.name));
    guestId.current ||= newId();
    send(() => add(groupId, guestId.current, checked.name, chosen), (result) => {
      if (result.next) return keepTyped();
      if (result.errors) return setErrors(result.errors);
      if (result.refused) return setMessage(notAddedText(result.refused, several));
      if (result.reason) return setMessage(reasonWhy(result.reason, several));
      guestId.current = "";
      setName("");
      setTicked(undefined);
      if (twice) setMessage(`เพิ่มแล้ว แต่ในก๊วนมีชื่อ ${checked.name} อยู่แล้ว`);
      onAdded();
      form.current?.querySelector("input")?.focus({ preventScroll: true }); // for the next name
    });
  };
  return (
    <section className="card add-person">
      <h2>เพิ่มคน</h2>
      <form ref={form} method="post" noValidate onSubmit={onSubmit}>
        <Field
          name="guest-name" label="ชื่อที่ใช้เรียก" placeholder="พิมพ์ชื่อที่ใช้เรียก" autoComplete="off"
          disabled={!ready || !room.length} readOnly={pending} value={name} error={errors.name}
          onChange={(event) => {
            setName(event.target.value);
            change();
          }}
        />
        {several ? (
          <>
            <ul className="group-periods" aria-label="ช่วงที่จะเพิ่ม">
              {open.map((period) => {
                const text = (
                  <span>
                    {period.time} น.
                    <small>{period.state === "full" ? PERIOD_FULL : placesText(period)}</small>
                  </span>
                );
                return period.state === "full" ? (
                  <li key={period.id} className="full">{text}</li>
                ) : (
                  <li key={period.id}>
                    <label className="choose">
                      <input
                        type="checkbox" disabled={!ready || pending} checked={chosen.includes(period.id)}
                        onChange={({ target }) => {
                          setTicked(target.checked ? [...chosen, period.id] : chosen.filter((id) => id !== period.id));
                          change();
                        }}
                      />
                      {text}
                    </label>
                  </li>
                );
              })}
            </ul>
            {errors.periods && <div className="field"><FieldError focusable={!errors.name}>{errors.periods}</FieldError></div>}
          </>
        ) : (
          !room.length && <Note plain>{GROUP_FULL}</Note>
        )}
        {message && <FailedNote>{message}</FailedNote>}
        <button className={room.length ? "button primary" : "button off"} disabled={!ready || !room.length} aria-disabled={pending}>
          {pending ? SAVING : "เพิ่ม"}
        </button>
      </form>
    </section>
  );
}
