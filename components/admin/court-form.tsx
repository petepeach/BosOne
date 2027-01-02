"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { CourtResult } from "@/app/admin-court-actions";
import { FailedNote } from "@/components/failed-note";
import { Field, SelectField } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { useAccountForm } from "@/components/use-account-form";
import { ADMIN_COURTS } from "@/lib/admin-courts";
import type { CourtValues } from "@/lib/court-form";
import { DISTRICTS } from "@/lib/districts";
import { AskDialog } from "./ask-dialog";
import { DateField } from "./date-field";
import { PriceFields, usePrice } from "./price-fields";

type Props = {
  /** Left out when adding a court */
  id?: number;
  court?: CourtValues;
  /** The id of the Admin who opened the page */
  owner: string;
  /** The day it is now in Thailand */
  today: string;
  save: (form: FormData) => Promise<CourtResult>;
};

export function CourtForm({ id, court, owner, today, save }: Props) {
  const { form, result, pending, onSubmit } = useAccountForm(save, "บันทึกไม่สำเร็จ ลองอีกครั้ง", {
    name: `court-${id ?? "new"}`, owner,
  });
  const price = usePrice(form, court?.price ?? null);
  const sameNameOk = useRef<HTMLInputElement>(null);
  const [answered, setAnswered] = useState<unknown>();
  const { errors } = result;

  const saveAnyway = () => {
    setAnswered(result);
    // Only for this one time: the name may be changed after another error.
    sameNameOk.current!.value = "yes";
    form.current!.requestSubmit();
    sameNameOk.current!.value = "";
  };
  return (
    <form ref={form} method="post" className="wrap court-form" noValidate autoComplete="off" onSubmit={onSubmit}>
      <input type="hidden" name="id" defaultValue={id ?? ""} />
      <input type="hidden" name="sameNameOk" ref={sameNameOk} defaultValue="" />
      <section className="card">
        <h2>ข้อมูลที่ต้องใส่</h2>
        <Field name="name" label="ชื่อสนาม" defaultValue={court?.name} error={errors?.name} aria-required />
        <SelectField name="district" label="เขต" defaultValue={court?.district ?? ""} error={errors?.district} aria-required>
          <option value="">เลือกเขต</option>
          {DISTRICTS.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </SelectField>
        <Field name="address" label="ที่อยู่" defaultValue={court?.address} error={errors?.address} aria-required />
        <DateField label="วันที่ตรวจข้อมูล" value={court?.checkedOn} today={today} error={errors?.checkedOn} />
      </section>
      <div className="court-form-side">
        <section className="card">
          <h2>ไม่บังคับ</h2>
          <p>ช่องที่เว้นไว้ ผู้ใช้จะเห็นว่า &quot;ไม่มีข้อมูล&quot;</p>
          <Field
            name="phone" label="เบอร์โทร" type="tel" placeholder="เช่น 02-000-0000"
            defaultValue={court?.phone ?? ""} error={errors?.phone}
          />
          <Field
            name="openingHours" label="เวลาเปิด" placeholder="เช่น 09:00–23:00"
            defaultValue={court?.openingHours ?? ""} error={errors?.openingHours}
          />
          <PriceFields {...price} old={court?.price ?? null} errors={errors} />
          <Field
            name="position" label="พิกัด" hint='ถ้าเว้นไว้ สนามนี้จะไม่ขึ้นใน "ใกล้ฉัน"'
            defaultValue={court && court.latitude !== null ? `${court.latitude}, ${court.longitude}` : ""}
            error={errors?.position}
          />
        </section>
        {result.message && <FailedNote>{result.message}</FailedNote>}
        <div className="court-form-buttons">
          <SubmitButton busy="กำลังบันทึก" pending={pending}>
            บันทึก
          </SubmitButton>
          <Link href={ADMIN_COURTS} className="button">
            ยกเลิก
          </Link>
        </div>
      </div>
      {result.confirm && answered !== result && (
        <AskDialog
          question={result.confirm}
          yes="บันทึกต่อ"
          no="กลับไปแก้"
          onYes={saveAnyway}
          onNo={() => {
            setAnswered(result);
            form.current!.querySelector<HTMLInputElement>("[name=name]")!.focus();
          }}
        />
      )}
    </form>
  );
}
