"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { askResetAgain, resetPassword } from "@/app/account-actions";
import { AccountPage } from "@/components/account-page";
import { FailedNote, whyFailed } from "@/components/failed-note";
import { Field } from "@/components/field";
import { SubmitButton } from "@/components/submit-button";
import { useAccountForm } from "@/components/use-account-form";
import { withNext } from "@/lib/return-to";
import { ResetSent } from "../reset-sent";

type Props = { token: string; next?: string };

export function NewPassword({ token, works, next }: Props & { works: boolean }) {
  // Keeps the first answer: after saving, this page is drawn once more on the way to login, and the link is used by then.
  const [worked] = useState(works);
  const [old, setOld] = useState(false);
  if (!worked || old) return <OldLink token={token} next={next} />;
  return (
    <AccountPage title="ตั้งรหัสผ่านใหม่" back={withNext("/login", next)}>
      <PasswordForm token={token} next={next} onOld={() => setOld(true)} />
    </AccountPage>
  );
}

function PasswordForm({ token, next, onOld }: Props & { onOld: () => void }) {
  const { form, result, pending, onSubmit } = useAccountForm(async (data: FormData) => {
    const answer = await resetPassword(data);
    if (answer.old) onOld();
    return answer;
  }, "บันทึกรหัสผ่านไม่สำเร็จ ลองอีกครั้ง");
  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate>
      <input type="hidden" name="token" value={token} />
      {next && <input type="hidden" name="next" value={next} />}
      {result.message && <FailedNote>{result.message}</FailedNote>}
      <Field
        name="password"
        label="รหัสผ่านใหม่"
        type="password"
        hint="อย่างน้อย 8 ตัว"
        error={result.errors?.password}
        autoComplete="new-password"
      />
      <SubmitButton busy="กำลังบันทึก" pending={pending}>
        บันทึกรหัสผ่านใหม่
      </SubmitButton>
    </form>
  );
}

function OldLink({ token, next }: Props) {
  const router = useRouter();
  const [state, setState] = useState<{ sent?: boolean; message?: string }>({});
  const [pending, startTransition] = useTransition();
  const sendNew = () => {
    if (pending) return;
    startTransition(async () => {
      try {
        const known = await askResetAgain(token, next);
        startTransition(() => {
          if (known) setState({ sent: true });
          else router.push(withNext("/forgot", next));
        });
      } catch (error) {
        startTransition(() => setState({ message: whyFailed(error, "ส่งลิงก์ไม่สำเร็จ ลองอีกครั้ง") }));
      }
    });
  };
  return (
    <AccountPage title="ลิงก์นี้ใช้ไม่ได้แล้ว" lead="ลิงก์อาจหมดอายุ หรือเคยใช้ไปแล้ว" back={withNext("/login", next)}>
      {state.message && <FailedNote>{state.message}</FailedNote>}
      {state.sent ? (
        <ResetSent />
      ) : (
        <button type="button" className="button primary" aria-disabled={pending} onClick={sendNew}>
          {pending ? "กำลังส่ง" : "ส่งลิงก์ใหม่"}
        </button>
      )}
    </AccountPage>
  );
}
