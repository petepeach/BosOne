// Shared by the tests about accounts: made-up people, their emails and the pages they use.
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, type Browser, type Page } from "@playwright/test";
import { heading } from "./helpers";

export { heading };

const PORT = Number(process.env.PORT ?? 3177);
export const BROKEN = `http://localhost:${PORT + 1}`; // sign up closed, email not working
export const db = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

export const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
export const invalid = (page: Page, label: string, message: string) =>
  expect(field(page, label)).toHaveAccessibleDescription(new RegExp(message.replace(/[()]/g, "\\$&")));

export function person() {
  const id = randomUUID().replaceAll("-", "").slice(0, 14);
  return { username: `t_${id}`, name: "มายด์ ทดสอบ", email: `t${id}@example.com`, password: "a-password" };
}
export type Person = ReturnType<typeof person>;

export async function fill(page: Page, who: Person) {
  await field(page, "Username").fill(who.username);
  await field(page, "ชื่อที่แสดง").fill(who.name);
  await field(page, "อีเมล").fill(who.email);
  await field(page, "รหัสผ่าน").fill(who.password);
}
export const submit = (page: Page) => page.getByRole("button", { name: "สมัคร", exact: true }).click();

export async function signUp(page: Page, who: Person) {
  await page.goto("/signup");
  await fill(page, who);
  await submit(page);
  await expect(heading(page, "ไปกดลิงก์ในอีเมล")).toBeVisible();
}
export async function logIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await field(page, "Username").fill(username);
  await field(page, "รหัสผ่าน").fill(password);
  await page.getByRole("button", { name: "เข้าสู่ระบบ" }).click();
}

type Mail = { Subject: string; Text: string };
/** All emails sent to an address, newest first. */
export async function mails(address: string): Promise<Mail[]> {
  const box = process.env.MAILBOX_URL!;
  const found = await (await fetch(`${box}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`)).json();
  return Promise.all(found.messages.map(async (m: { ID: string }) => (await fetch(`${box}/api/v1/message/${m.ID}`)).json()));
}
export async function links(address: string) {
  return (await mails(address)).flatMap((m) => m.Text.match(/http\S+\/verify\/link\?token=\S+/g) ?? []);
}
export async function resetLinks(address: string) {
  return (await mails(address)).flatMap((m) => m.Text.match(/http\S+\/forgot\/link\?token=\S+/g) ?? []);
}
export const accounts = async (who: { username: string }) =>
  (await db.from("usernames").select("id, user_id, email").eq("username", who.username)).data!;
/** Pretends the last email to this address was sent long ago. */
export const letMinutePass = (email: string) =>
  db.from("email_sends").update({ sent_at: "2020-01-01T00:00:00Z" }).eq("email", email).throwOnError();
export const otherBrowser = async (browser: Browser) => (await browser.newContext({ ignoreHTTPSErrors: true })).newPage();

/** An account that has already confirmed its email. */
export async function member() {
  const who = person();
  const { data } = await db.from("usernames")
    .insert({ username: who.username, email: who.email, signup_browser: "test" }).select("id").single().throwOnError();
  const { data: made, error } = await db.auth.admin.createUser({
    email: who.email, password: who.password, email_confirm: true,
    app_metadata: { username_id: data.id }, user_metadata: { display_name: who.name },
  });
  if (error) throw error;
  return { ...who, id: made.user.id };
}
