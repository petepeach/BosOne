"use client";

import Link from "next/link";
import { logIn } from "@/app/account-actions";
import { Note } from "@/components/account-page";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { useAccountForm } from "@/components/use-account-form";
import { withNext } from "@/lib/return-to";
import { forgetDrafts } from "@/lib/signup-draft";

async function logInAndTidy(form: FormData) {
  const result = await logIn(form);
  // The next person in this browser must not see what was typed to sign up.
  if (result.fresh) forgetDrafts();
  return result;
}

export function LoginForm({ next }: { next?: string }) {
  const { form, result, pending, onSubmit } = useAccountForm(logInAndTidy, "เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้ง");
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
      <Link href={withNext("/forgot", next)} className="text-link forgot">
        ลืมรหัสผ่าน
      </Link>
      <SubmitButton busy="กำลังตรวจ" pending={pending}>
        เข้าสู่ระบบ
      </SubmitButton>
    </form>
  );
}
