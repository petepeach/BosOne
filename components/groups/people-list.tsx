"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/icons";
import type { PeriodView } from "@/lib/group-view";
import { initial } from "@/lib/initial";

type Period = Pick<PeriodView, "id" | "time" | "state"> & { people: { name: string; note?: string }[] };

const FIRST = 5; // names shown before "show all"
const SEARCH_FROM = 20; // longer lists get a search field
const TABS = 3; // more periods than this do not fit side by side on a phone

const countText = ({ state, people }: Period) =>
  state === "started" ? "เริ่มแล้ว" : state === "past" ? "ผ่านไปแล้ว" : `${people.length} คน`;

/** The names in each period. Give it to people in the group only: everything in `periods` reaches the browser. */
export function PeopleList({ periods }: { periods: Period[] }) {
  const id = useId();
  const [current, setCurrent] = useState(0);
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  // The button that was pressed is gone, so the keyboard goes on at the list
  useEffect(() => {
    if (all) list.current?.focus({ preventScroll: true });
  }, [all]);

  const choose = (index: number) => {
    setCurrent(index);
    setAll(false);
    setQuery("");
  };
  const onArrow = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (current + step + periods.length) % periods.length;
    choose(next);
    tabs.current?.querySelectorAll("button")[next].focus();
  };

  const index = Math.min(current, periods.length - 1);
  const { people } = periods[index];
  const wanted = query.trim().toLowerCase();
  const found = wanted ? people.filter(({ name }) => name.toLowerCase().includes(wanted)) : people;
  const shown = all ? found : found.slice(0, FIRST);
  const tabbed = periods.length > 1 && periods.length <= TABS;
  return (
    <>
      {tabbed && (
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
              onClick={() => choose(i)}
            >
              {period.time}
              <small>{countText(period)}</small>
            </button>
          ))}
        </div>
      )}
      {periods.length > TABS && (
        <div className="field">
          <span className="select">
            <select aria-label="เลือกช่วง" value={index} onChange={(event) => choose(Number(event.target.value))}>
              {periods.map((period, i) => (
                <option key={period.id} value={i}>
                  {period.time} น. {countText(period)}
                </option>
              ))}
            </select>
            <Icon name="down" />
          </span>
        </div>
      )}
      <div id={`${id}-people`} {...(tabbed && { role: "tabpanel", "aria-labelledby": `${id}-tab-${index}` })}>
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
      </div>
    </>
  );
}
