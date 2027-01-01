"use client";

import Link from "next/link";
import type { FormResult } from "@/app/account-actions";
import { Note } from "@/components/account-page";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { useAccountForm } from "@/components/use-account-form";
import { DELETE_FAILED, DELETE_WORD } from "@/lib/delete-account";

async function deleteAccount(form: FormData): Promise<FormResult<"confirm">> {
  const answer = await fetch("/delete-account", { method: "POST", body: form });
  if (!answer.ok) throw new Error("Deleting failed");
  return answer.json();
}

export function DeleteForm() {
  const { form, result, pending, onSubmit } = useAccountForm(deleteAccount, DELETE_FAILED);
  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate className="card">
      {result.message && <Note>{result.message}</Note>}
      <Field name="confirm" label={`พิมพ์ "${DELETE_WORD}" เพื่อยืนยัน`} error={result.errors?.confirm} autoComplete="off" />
      <div className="actions">
        <SubmitButton busy="กำลังลบบัญชี" pending={pending} className="button danger">
          ลบบัญชีของฉัน
        </SubmitButton>
        <Link href="/account" className="button">
          ไม่ลบ
        </Link>
      </div>
    </form>
  );
}
