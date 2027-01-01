"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Note } from "@/components/account-page";
import { Icon } from "@/components/icons";
import type { PeriodView } from "@/lib/group-view";
import { initial } from "@/lib/initial";
import { PeriodRow } from "./period-row";

type People = { name: string; note?: string }[];

const FIRST = 5; // names shown before "show all"
const SEARCH_FROM = 20; // longer lists get a search field
const TABS = 3; // more periods than this do not fit side by side on a phone

const STARTED = { started: "เริ่มแล้ว", past: "ผ่านไปแล้ว" };
const tabText = ({ state }: Pick<PeriodView, "state">, count: string) =>
  state === "started" || state === "past" ? STARTED[state] : `${count} คน`;

/** Chooses one period: tabs, or a list when there are many. Nothing for a group with one period. */
function PeriodPicker({ id, periods, index, onChoose }: {
  id: string;
  periods: { id: string; time: string; text: string }[];
  index: number;
  onChoose: (index: number) => void;
}) {
  const tabs = useRef<HTMLDivElement>(null);
  const onArrow = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + periods.length) % periods.length;
    onChoose(next);
    tabs.current?.querySelectorAll("button")[next].focus();
  };
  if (periods.length < 2) return null;
  if (periods.length > TABS) {
    return (
      <div className="field">
        <span className="select">
          <select aria-label="เลือกช่วง" value={index} onChange={(event) => onChoose(Number(event.target.value))}>
            {periods.map(({ id, time, text }, i) => (
              <option key={id} value={i}>
                {time} น. {text}
              </option>
            ))}
          </select>
          <Icon name="down" />
        </span>
      </div>
    );
  }
  return (
    <div ref={tabs} role="tablist" aria-label="ช่วงเวลา" className="period-tabs" onKeyDown={onArrow}>
      {periods.map((period, i) => (
        <button
          key={period.id}
          type="button"
          role="tab"
          id={`${id}-tab-${i}`}
          aria-selected={i === index}
          aria-controls={`${id}-people`}
          tabIndex={i === index ? 0 : -1}
          onClick={() => onChoose(i)}
        >
          {period.time}
          <small>{period.text}</small>
        </button>
      ))}
    </div>
  );
}

/** The names of one period: the first few, then all, with a search. `top` stays in sight while scrolling through all. */
function Names({ people, top, title }: { people: People; top?: ReactNode; title?: ReactNode }) {
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState("");
  const list = useRef<HTMLUListElement>(null);
  // The button that was pressed is gone, so the keyboard goes on at the list
  useEffect(() => {
    if (all) list.current?.focus({ preventScroll: true });
  }, [all]);

  const wanted = query.trim().toLowerCase();
  const found = wanted ? people.filter(({ name }) => name.toLowerCase().includes(wanted)) : people;
  const shown = all ? found : found.slice(0, FIRST);
  return (
    <>
      <div className={top && all ? "people-top pinned" : "people-top"}>
        {top}
        {all && people.length > SEARCH_FROM && (
          <label className="people-search">
            <Icon name="search" />
            <input
              type="search"
              aria-label="ค้นหาชื่อ"
              placeholder="ค้นหาชื่อ"
              autoComplete="off"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        )}
      </div>
      {title}
      <ul ref={list} tabIndex={-1} aria-label="รายชื่อ" className="people">
        {shown.map(({ name, note }, i) => (
          <li key={i}>
            <i aria-hidden="true">{initial(name)}</i>
            <span>
              {name}
              {note && <small>{note}</small>}
            </span>
          </li>
        ))}
      </ul>
      <p role="status">{wanted && !found.length ? "ไม่พบชื่อนี้" : ""}</p>
      {!all && people.length > FIRST && (
        <button type="button" className="button" onClick={() => setAll(true)}>
          ดูทั้งหมด {people.length} คน
        </button>
      )}
    </>
  );
}

const panel = (id: string, index: number, periods: number) => ({
  id: `${id}-people`,
  ...(periods > 1 && periods <= TABS && { role: "tabpanel", "aria-labelledby": `${id}-tab-${index}` }),
});

/** The names in each period. Give it to people in the group only: everything in `periods` reaches the browser. */
export function PeopleList({ periods }: { periods: (Pick<PeriodView, "id" | "time" | "state"> & { people: People })[] }) {
  const id = useId();
  const [current, setCurrent] = useState(0);
  const index = Math.min(current, periods.length - 1);
  const { id: period, people } = periods[index];
  return (
    <>
      <PeriodPicker
        id={id}
        periods={periods.map((p) => ({ ...p, text: tabText(p, `${p.people.length}`) }))}
        index={index}
        onChoose={setCurrent}
      />
      <div {...panel(id, index, periods.length)}>
        <Names key={period} people={people} />
      </div>
    </>
  );
}

/**
 * For the organizer: the names, places and courts of one period at a time. Opens at the first one that has not ended.
 * `people` has the same order as `periods`.
 */
export function ManagePeople({ periods, people }: { periods: PeriodView[]; people: People[] }) {
  const id = useId();
  const [current, setCurrent] = useState(() => Math.max(0, periods.findIndex((p) => p.state !== "past")));
  const index = Math.min(current, periods.length - 1);
  const period = periods[index];
  const names = people[index];
  const started = ({ state }: PeriodView) => state === "started" || state === "past";
  const notice = periods.every(started) ? "ก๊วนนี้เริ่มแล้ว แก้ไขไม่ได้" : started(period) ? "ช่วงนี้เริ่มแล้ว แก้ไขไม่ได้" : undefined;
  return (
    <>
      {notice && <Note plain>{notice}</Note>}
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
              <h2>
                {periods.length > 1 ? "รายชื่อช่วง " : "คนในก๊วน "}
                {periods.length > 1 && <span className="keep">{period.time} น.</span>} <span className="keep">{names.length} คน</span>
              </h2>
            }
          />
          {names.length === 1 && <p className="soft">ยังไม่มีคนอื่นลงชื่อ</p>}
        </div>
      </section>
    </>
  );
}
