"use client";

import { changeName } from "@/app/account-actions";
import { FailedNote } from "@/components/failed-note";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { useAccountForm } from "@/components/use-account-form";
import { NAME_FAILED } from "@/lib/signup-rules";

export function NameForm({ name, owner }: { name: string; owner: string }) {
  const { form, result, pending, onSubmit } = useAccountForm(changeName, NAME_FAILED, { name: "name", owner });
  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate className="card">
      {result.message && <FailedNote>{result.message}</FailedNote>}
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
