"use client";

import { logOut } from "@/app/account-actions";
import { Note } from "@/components/account-page";
import { useAccountForm } from "@/components/use-account-form";

export function LogoutButton() {
  const { form, result, pending, onSubmit } = useAccountForm(logOut, "ออกจากระบบไม่สำเร็จ ลองอีกครั้ง");
  return (
    <form ref={form} onSubmit={onSubmit} className="logout">
      {result.message && <Note>{result.message}</Note>}
      <button className="button" aria-disabled={pending}>
        {pending ? "กำลังออกจากระบบ" : "ออกจากระบบ"}
      </button>
    </form>
  );
}
