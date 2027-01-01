"use client";

import Link from "next/link";
import { saveFirstName } from "@/app/account-actions";
import { Note } from "@/components/account-page";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { useAccountForm } from "@/components/use-account-form";
import { keepForm } from "@/lib/kept-form";
import { NAME_FAILED } from "@/lib/signup-rules";

const KEPT_AS = "first-name";

export function FirstNameForm({ name, next }: { name: string; next?: string }) {
  const { form, result, pending, onSubmit } = useAccountForm(saveFirstName, NAME_FAILED, KEPT_AS);
  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      {result.message && <Note>{result.message}</Note>}
      <Field
        name="displayName"
        label="ชื่อที่แสดง"
        hint="คนในก๊วนเห็นชื่อนี้ แก้ทีหลังได้ในหน้าบัญชี"
        error={result.errors?.displayName}
        autoComplete="nickname"
        defaultValue={name}
      />
      <SubmitButton busy="กำลังบันทึก" pending={pending}>
        บันทึกและไปต่อ
      </SubmitButton>
      <p className="center soft" style={{ marginTop: 14 }}>
        อ่าน{" "}
        <Link href="/privacy" className="text-link" onClick={() => keepForm(KEPT_AS, form.current!)}>
          นโยบายความเป็นส่วนตัว
        </Link>
      </p>
    </form>
  );
}
