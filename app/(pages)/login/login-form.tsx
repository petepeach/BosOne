"use client";

import Link from "next/link";
import { useEffect } from "react";
import { logIn } from "@/app/account-actions";
import { FailedNote } from "@/components/failed-note";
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

/** `message`: the page opened with a message above the form, which moves the button down. */
export function LoginForm({ next, message }: { next?: string; message?: boolean }) {
  const { form, result, pending, onSubmit } = useAccountForm(logInAndTidy, "เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้ง", { name: "login" });
  const errors = result.errors ?? {};

  // On a phone the button can then start under the menu at the bottom. `scroll-padding` in globals.css keeps the menu
  // free. A button further down stays there, because the message would leave the screen.
  useEffect(() => {
    const button = message && form.current?.querySelector(".button.primary");
    if (button && button.getBoundingClientRect().top < window.innerHeight) button.scrollIntoView({ block: "nearest" });
  }, [form, message]);

  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      {result.message && <FailedNote>{result.message}</FailedNote>}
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
