"use client";

import Link from "next/link";
import { saveFirstName } from "@/app/account-actions";
import { FailedNote } from "@/components/failed-note";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { useAccountForm } from "@/components/use-account-form";
import { useReady } from "@/components/use-ready";
import { keepForm } from "@/lib/kept-form";
import { NAME_FAILED } from "@/lib/signup-rules";

export function FirstNameForm({ name, owner, next }: { name: string; owner: string; next?: string }) {
  const kept = { name: "first-name", owner };
  const { form, result, pending, onSubmit } = useAccountForm(saveFirstName, NAME_FAILED, kept);
  const ready = useReady();
  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate>
      {next && <input type="hidden" name="next" value={next} />}
      {result.message && <FailedNote>{result.message}</FailedNote>}
      <Field
        name="displayName"
        label="ชื่อที่แสดง"
        hint="คนในก๊วนเห็นชื่อนี้ แก้ทีหลังได้ในหน้าบัญชี"
        error={result.errors?.displayName}
        autoComplete="nickname"
        defaultValue={name}
        disabled={!ready} // what is typed before could not be kept while the person reads the policy
      />
      <SubmitButton busy="กำลังบันทึก" pending={pending}>
        บันทึกและไปต่อ
      </SubmitButton>
      <p className="center soft" style={{ marginTop: 14 }}>
        อ่าน{" "}
        <Link href="/privacy" className="text-link" onClick={() => keepForm(kept, form.current!)}>
          นโยบายความเป็นส่วนตัว
        </Link>
      </p>
    </form>
  );
}
