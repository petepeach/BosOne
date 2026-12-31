"use client";

import { Note } from "@/components/account-page";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { useAccountForm } from "@/components/use-account-form";
import { saveDemo } from "./actions";

export function DemoForm() {
  const { form, result, pending, onSubmit } = useAccountForm(saveDemo, "บันทึกไม่สำเร็จ ลองอีกครั้ง", "demo");
  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate>
      {result.message && <Note>{result.message}</Note>}
      <Field name="note" label="ข้อความ" error={result.errors?.note} />
      <SubmitButton busy="กำลังบันทึก" pending={pending}>
        บันทึก
      </SubmitButton>
    </form>
  );
}
