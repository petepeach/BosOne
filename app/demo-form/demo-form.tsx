"use client";

import { Note } from "@/components/account-page";
import { Field } from "@/components/field";
import { useAccountForm } from "@/components/use-account-form";
import { saveDemo } from "./actions";

export function DemoForm() {
  const { form, result, pending, onSubmit } = useAccountForm(saveDemo, "บันทึกไม่สำเร็จ ลองอีกครั้ง", "demo");
  return (
    <form ref={form} onSubmit={onSubmit} noValidate>
      {result.message && <Note>{result.message}</Note>}
      <Field name="note" label="ข้อความ" error={result.errors?.note} />
      <button className="button primary" aria-disabled={pending}>
        {pending ? "กำลังบันทึก" : "บันทึก"}
      </button>
    </form>
  );
}
