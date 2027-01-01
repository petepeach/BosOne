"use client";

import { logIn } from "@/app/account-actions";
import { Note } from "@/components/account-page";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { useAccountForm } from "@/components/use-account-form";

export function LoginForm({ next }: { next?: string }) {
  const { form, result, pending, onSubmit } = useAccountForm(logIn, "เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้ง");
  const errors = result.errors ?? {};
  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      {result.message && <Note>{result.message}</Note>}
      <Field name="username" label="Username" error={errors.username} autoComplete="username" />
      <Field
        name="password"
        label="รหัสผ่าน"
        type="password"
        error={errors.password}
        autoComplete="current-password"
      />
      <SubmitButton busy="กำลังตรวจ" pending={pending}>
        เข้าสู่ระบบ
      </SubmitButton>
    </form>
  );
}
