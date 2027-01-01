"use client";

import { changeName } from "@/app/account-actions";
import { Note } from "@/components/account-page";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { useAccountForm } from "@/components/use-account-form";
import { NAME_FAILED } from "@/lib/signup-rules";

export function NameForm({ name }: { name: string }) {
  const { form, result, pending, onSubmit } = useAccountForm(changeName, NAME_FAILED, "name");
  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate className="card">
      {result.message && <Note>{result.message}</Note>}
      <Field
        name="displayName"
        label="ชื่อที่แสดง"
        hint="คนในก๊วนเห็นชื่อนี้"
        error={result.errors?.displayName}
        autoComplete="nickname"
        defaultValue={name}
      />
      <div className="actions">
        <SubmitButton busy="กำลังบันทึก" pending={pending}>
          บันทึก
        </SubmitButton>
      </div>
    </form>
  );
}
