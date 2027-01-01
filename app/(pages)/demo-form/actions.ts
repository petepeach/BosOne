"use server";

import type { FormResult } from "@/app/account-actions";
import { loginPath } from "@/lib/return-to";
import { getMember } from "@/lib/server/member";

/** Saves nothing. It only answers who would have saved what. */
export async function saveDemo(form: FormData): Promise<FormResult<"note">> {
  if (process.env.TEST_PAGES !== "yes") return {};
  const member = await getMember();
  if (!member) return { next: loginPath("/demo-form"), keep: true };
  const note = String(form.get("note") ?? "").trim();
  if (!note) return { errors: { note: "ใส่ข้อความ" } };
  return { message: `${member.display_name} บันทึก: ${note}` };
}
