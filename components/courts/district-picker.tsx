"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { useEarlyPress } from "@/components/use-early-press";
import { searchDistricts } from "@/lib/districts";

type Props = {
  /** "" means every district */
  district: string;
  counts: Map<string, number>;
  total: number;
  onChoose: (district: string) => void;
};

/** The field that shows the chosen district, and the full list it opens. */
export function DistrictPicker({ district, counts, total, onChoose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const early = useEarlyPress();
  const [text, setText] = useState("");
  const found = searchDistricts(text);
  // The longest name does not fit on one line of a small phone, and browsers do not know where it may break.
  const [start, end] = district === "ป้อมปราบศัตรูพ่าย" ? ["ป้อมปราบ", "ศัตรูพ่าย"] : [district, ""];

  const open = (button: HTMLButtonElement) => {
    setText("");
    button.focus(); // Safari does not do this on a press, and closing the list returns to it
    dialog.current?.showModal();
    list.current?.scrollTo(0, 0);
  };
  const choose = (name: string) => {
    dialog.current?.close();
    onChoose(name);
  };
  const option = (name: string, label: string, count: number) => (
    <button key={name} type="button" aria-current={name === district || undefined} onClick={() => choose(name)}>
      <b>{label}</b>
      <span className={count && name ? "has" : undefined}>{count ? `${count} สนาม` : "ยังไม่มีสนาม"}</span>
    </button>
  );

  return (
    <>
      <button
        {...early}
        type="button"
        className="district-field glass"
        aria-haspopup="dialog"
        onClick={(event) => open(event.currentTarget)}
      >
        <Icon name="pin" />
        <span>
          <span className="sr-only">เลือกเขต </span>
          {district ? `เขต${start}` : "ทุกเขต"}
          {end && <wbr />}
          {end}
        </span>
        <Icon name="down" />
      </button>

      {/* A press on the dark area around the list lands on the dialog itself. */}
      <dialog
        ref={dialog}
        className="picker"
        aria-labelledby="picker-title"
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      >
        <div className="picker-head">
          <div>
            <h2 id="picker-title">เลือกเขต</h2>
            <button type="button" className="round" aria-label="ปิด" onClick={() => dialog.current?.close()}>
              <Icon name="close" />
            </button>
          </div>
          <label>
            <Icon name="search" />
            <input
              ref={input}
              type="text"
              value={text}
              placeholder="พิมพ์ชื่อเขต เช่น บาง"
              aria-label="พิมพ์ชื่อเขต"
              autoComplete="off"
              enterKeyHint="search"
              onChange={(event) => {
                setText(event.target.value);
                list.current?.scrollTo(0, 0);
              }}
            />
          </label>
        </div>
        <div ref={list} className="picker-list">
          {!text.trim() && option("", "ทุกเขต", total)}
          {found.map((name) => option(name, name, counts.get(name) ?? 0))}
          <div role="status">{found.length === 0 && <span className="sr-only">ไม่พบเขตนี้</span>}</div>
          {found.length === 0 && (
            <div className="nothing">
              <Image src="/panda.svg" alt="" width={230} height={185} unoptimized />
              <h3>ไม่พบเขตนี้</h3>
              <button
                type="button"
                className="button"
                onClick={() => {
                  setText("");
                  input.current?.focus();
                }}
              >
                ล้าง
              </button>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
