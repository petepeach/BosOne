"use client";

import Link from "next/link";
import { useEffect } from "react";
import { signUp } from "@/app/account-actions";
import { Note } from "@/components/account-page";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { useAccountForm } from "@/components/use-account-form";
import { USERNAME_RULE } from "@/lib/signup-rules";

const DRAFT = "bos-signup";
const KEPT = ["username", "displayName", "email"] as const;

export function SignupForm({ next }: { next?: string }) {
  const { form, result, pending, onSubmit } = useAccountForm(signUp, "สมัครไม่สำเร็จ ลองอีกครั้ง");
  const errors = result.errors ?? {};

  // Keeps what was typed, never the password, while the person reads the policy or fixes their email.
  // It stays in this tab only.
  useEffect(() => {
    try {
      const draft = JSON.parse(sessionStorage.getItem(DRAFT) ?? "{}");
      for (const name of KEPT) {
        const input = form.current?.elements.namedItem(name) as HTMLInputElement | null;
        if (input && !input.value && typeof draft[name] === "string") input.value = draft[name];
      }
    } catch {
      // Storage can be switched off. The form works without it.
    }
  }, [form]);
  const save = () => {
    const data = new FormData(form.current!);
    try {
      sessionStorage.setItem(DRAFT, JSON.stringify(Object.fromEntries(KEPT.map((name) => [name, data.get(name)]))));
    } catch {}
  };

  return (
    <form ref={form} method="post" onSubmit={onSubmit} onInput={save} noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      {result.message && <Note>{result.message}</Note>}
      <Field name="username" label="Username" hint={USERNAME_RULE} error={errors.username} autoComplete="username" />
      <Field
        name="displayName"
        label="ชื่อที่แสดง"
        hint="คนในก๊วนเห็นชื่อนี้"
        error={errors.displayName}
        autoComplete="nickname"
      />
      <Field
        name="email"
        label="อีเมล"
        type="email"
        inputMode="email"
        hint="ใช้ยืนยันบัญชีและตั้งรหัสผ่านใหม่"
        error={errors.email}
        autoComplete="email"
      />
      <Field
        name="password"
        label="รหัสผ่าน"
        type="password"
        hint="อย่างน้อย 8 ตัว"
        error={errors.password}
        autoComplete="new-password"
      />
      <p className="soft" style={{ marginTop: 16 }}>
        อ่าน{" "}
        <Link href="/privacy" className="text-link">
          นโยบายความเป็นส่วนตัว
        </Link>{" "}
        ก่อนสมัคร
      </p>
      <SubmitButton busy="กำลังบันทึก" pending={pending}>
        สมัคร
      </SubmitButton>
    </form>
  );
}
