import { useEffect, useRef, useState, type RefObject } from "react";
import { Field, FieldError, SelectField } from "@/components/field";
import { Icon } from "@/components/icons";
import { useReady } from "@/components/use-ready";
import type { CourtErrors } from "@/lib/court-form";
import { emptyRow, MAX_TIMES, parsePriceInput, priceInput, type PriceInput, type PriceRow } from "@/lib/court-price";
import { DAY_NAMES } from "@/lib/court-text";
import { END_TIMES, TIMES } from "@/lib/group-rules";

/**
 * What is typed about the price. Call it after `useAccountForm`, which gives a kept form back to the page:
 * this then reads the price from the field it was kept in.
 */
export function usePrice(form: RefObject<HTMLFormElement | null>, price: string | null) {
  const [input, setInput] = useState(() => priceInput(price));
  useEffect(() => {
    const kept = form.current!.querySelector<HTMLInputElement>("[name=price]")!.value;
    // After the first render, because the server cannot know what was kept
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInput((now) => (kept === JSON.stringify(now) ? now : parsePriceInput(kept)));
  }, [form]);
  return { input, setInput };
}

type Props = {
  input: PriceInput;
  setInput: (input: PriceInput) => void;
  /** The price in the database */
  old: string | null;
  errors?: CourtErrors;
};

/** One price, or a price for each time. Everything travels in the field "price", which nobody sees. */
export function PriceFields({ input, setInput, old, errors }: Props) {
  const ready = useReady();
  const { kind, one, rows } = input;
  // The errors are about the rows that were sent. After adding or removing one, the numbers no longer fit.
  const [outdated, setOutdated] = useState<CourtErrors>();
  const shown = errors === outdated ? undefined : errors;
  const focusNext = useRef("");
  useEffect(() => {
    if (focusNext.current) document.getElementById(focusNext.current)?.focus();
    focusNext.current = "";
  }, [rows.length]);

  const change = (part: Partial<PriceInput>) => {
    setOutdated(errors);
    setInput({ ...input, ...part });
  };
  const changeRow = (index: number, part: Partial<PriceRow>) =>
    setInput({ ...input, rows: rows.map((row, i) => (i === index ? { ...row, ...part } : row)) });

  return (
    <fieldset className="prices" disabled={!ready}>
      <input type="text" name="price" value={JSON.stringify(input)} readOnly hidden />
      <SelectField
        name="priceKind" label="แบบราคา" value={kind}
        hint={kind === "old" ? `ผู้ใช้เห็นราคาเดิม "${old}" ถ้าต้องการแก้ ให้เลือกแบบอื่น` : undefined}
        onChange={(event) => change({ kind: event.target.value as PriceInput["kind"] })}
      >
        <option value="one">ราคาเดียว</option>
        <option value="times">หลายราคาตามช่วงเวลา</option>
        {priceInput(old).kind === "old" && <option value="old">ใช้ข้อความเดิม</option>}
      </SelectField>
      {kind === "one" && (
        <Field
          name="onePrice" label="ราคา (บาทต่อชั่วโมง)" placeholder="เช่น 190 หรือ 150–180" value={one}
          onChange={(event) => setInput({ ...input, one: event.target.value })} error={shown?.price}
        />
      )}
      {kind === "times" && (
        <>
          <div className="price-slots">
            {rows.map((row, i) => (
              <PriceSlot
                key={i}
                row={row}
                index={i}
                errors={shown}
                onChange={(part) => changeRow(i, part)}
                onRemove={
                  rows.length > 2
                    ? () => {
                        focusNext.current = "add-price";
                        change({ rows: rows.filter((_, other) => other !== i) });
                      }
                    : undefined
                }
              />
            ))}
          </div>
          {shown?.price && <FieldError>{shown.price}</FieldError>}
          {rows.length < MAX_TIMES && (
            <button
              id="add-price"
              type="button"
              className="button"
              onClick={() => {
                focusNext.current = `price-${rows.length}`;
                change({ rows: [...rows, emptyRow] });
              }}
            >
              <Icon name="plus" />
              &nbsp;เพิ่มช่วงเวลา
            </button>
          )}
        </>
      )}
    </fieldset>
  );
}

type SlotProps = {
  row: PriceRow;
  index: number;
  errors?: CourtErrors;
  onChange: (part: Partial<PriceRow>) => void;
  /** Left out when there are only two */
  onRemove?: () => void;
};

function PriceSlot({ row, index, errors, onChange, onRemove }: SlotProps) {
  const number = index + 1;
  const wrongTime = errors?.[`time-${index}`];
  const set = (name: keyof PriceRow) => ({
    name: `${name}-${index}`,
    value: row[name],
    onChange: (event: { target: { value: string } }) => onChange({ [name]: event.target.value }),
  });
  const days = DAY_NAMES.map((day, i) => (
    <option key={day} value={i}>
      {day}
    </option>
  ));
  const time = (name: "from" | "to", label: string, times: string[], error?: string) => (
    <SelectField {...set(name)} label={label} error={error}>
      <option value="">เลือกเวลา</option>
      {row[name] && !times.includes(row[name]) && <option>{row[name]}</option>}
      {times.map((text) => (
        <option key={text}>{text}</option>
      ))}
    </SelectField>
  );
  return (
    <div className="price-slot" role="group" aria-label={`ช่วงที่ ${number}`}>
      <div className="price-slot-head">
        <h3>ช่วงที่ {number}</h3>
        {onRemove && (
          <button type="button" className="button" aria-label={`ลบช่วงนี้ ช่วงที่ ${number}`} onClick={onRemove}>
            ลบช่วงนี้
          </button>
        )}
      </div>
      <div className="price-slot-fields">
        <div className="wide">
          <Field {...set("price")} label="ราคา (บาทต่อชั่วโมง)" error={errors?.[`price-${index}`]} />
        </div>
        <div className={row.firstDay ? undefined : "wide"}>
          <SelectField {...set("firstDay")} label="ราคานี้ใช้วัน" onChange={(event) => onChange({ firstDay: event.target.value, lastDay: "" })}>
            <option value="">ทุกวัน</option>
            {days}
          </SelectField>
        </div>
        {row.firstDay && (
          <SelectField {...set("lastDay")} label="ถึงวัน">
            <option value="">วันเดียว</option>
            {days}
          </SelectField>
        )}
        <div className={row.kind === "between" ? "wide" : undefined}>
          <SelectField {...set("kind")} label="ช่วงเวลา">
            <option value="before">ก่อนเวลา</option>
            <option value="after">หลังเวลา</option>
            <option value="between">ตั้งแต่เวลาเริ่มถึงเวลาจบ</option>
          </SelectField>
        </div>
        {row.kind === "before" && time("to", "เวลา", TIMES.slice(1), wrongTime)}
        {row.kind === "after" && time("from", "เวลา", TIMES.slice(1), wrongTime)}
        {row.kind === "between" && time("from", "เวลาเริ่ม", TIMES)}
        {row.kind === "between" && time("to", "เวลาจบ", END_TIMES.slice(1), wrongTime)}
      </div>
    </div>
  );
}
