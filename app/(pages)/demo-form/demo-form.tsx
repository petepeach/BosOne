"use client";

import { FailedNote } from "@/components/failed-note";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { useAccountForm } from "@/components/use-account-form";
import { saveDemo } from "./actions";

export function DemoForm({ owner }: { owner: string }) {
  const { form, result, pending, onSubmit } = useAccountForm(saveDemo, "บันทึกไม่สำเร็จ ลองอีกครั้ง", { name: "demo", owner });
  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate>
      {result.message && <FailedNote>{result.message}</FailedNote>}
      <Field name="note" label="ข้อความ" error={result.errors?.note} />
      <SubmitButton busy="กำลังบันทึก" pending={pending}>
        บันทึก
      </SubmitButton>
    </form>
  );
}
