"use client";

import { askReset } from "@/app/account-actions";
import { FailedNote } from "@/components/failed-note";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { useAccountForm } from "@/components/use-account-form";
import { ResetSent } from "./reset-sent";

export function ForgotForm({ next }: { next?: string }) {
  const { form, result, pending, onSubmit } = useAccountForm(askReset, "ส่งลิงก์ไม่สำเร็จ ลองอีกครั้ง", { name: "forgot" });
  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      {result.message && <FailedNote>{result.message}</FailedNote>}
      {result.done && <ResetSent />}
      <Field
        name="email"
        label="อีเมล"
        type="email"
        inputMode="email"
        error={result.errors?.email}
        autoComplete="email"
      />
      <SubmitButton busy="กำลังส่ง" pending={pending}>
        ส่งลิงก์
      </SubmitButton>
    </form>
  );
}
