"use client";

import { Note } from "@/components/account-page";
import { SubmitButton } from "@/components/submit-button";
import { useAccountForm } from "@/components/use-account-form";

async function logOut() {
  const answer = await fetch("/logout", { method: "POST" });
  if (!answer.ok) throw new Error("Logout failed");
  return { next: "/", fresh: true };
}

export function LogoutButton() {
  const { form, result, pending, onSubmit } = useAccountForm(logOut, "ออกจากระบบไม่สำเร็จ ลองอีกครั้ง");
  return (
    <form ref={form} method="post" onSubmit={onSubmit} className="logout">
      {result.message && <Note>{result.message}</Note>}
      <SubmitButton busy="กำลังออกจากระบบ" pending={pending} className="button">
        ออกจากระบบ
      </SubmitButton>
    </form>
  );
}
