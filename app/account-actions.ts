"use server";

import { checkSignup, type SignupErrors, type SignupField } from "@/lib/signup-rules";
import { safePath, withNext } from "@/lib/return-to";
import { endSession } from "@/lib/server/member";
import * as signup from "@/lib/server/signup";

const TRY_AGAIN = "ลองอีกครั้ง";
export type FormResult<Field extends string = SignupField> = {
  errors?: Partial<Record<Field, string>>;
  message?: string;
  /** The page to open next. */
  next?: string;
  /** Load `next` as a new page in place of this one: who is logged in has changed. */
  fresh?: boolean;
  /** Login ended while filling in the form: keep what was typed until the person is back. */
  keep?: boolean;
};

const log = (what: string, error: unknown) =>
  console.error(what, (error as { code?: string; message?: string }).code ?? (error as Error).message);

export async function signUp(form: FormData): Promise<FormResult> {
  if (!signup.signupOpen()) return { message: "ยังไม่เปิดให้สมัคร" };
  const { values, errors } = checkSignup({
    username: form.get("username"),
    displayName: form.get("displayName"),
    email: form.get("email"),
    password: form.get("password"),
  });
  if (Object.keys(errors).length) return { errors };
  try {
    const next = safePath(form.get("next"));
    const refused = await signup.createAccount(values, next);
    return refused ? { errors: refused } : { next: withNext("/verify", next) };
  } catch (error) {
    log("Sign up failed:", error);
    return { message: `สมัครไม่สำเร็จ ${TRY_AGAIN}` };
  }
}

export async function logIn(form: FormData): Promise<FormResult> {
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const errors: SignupErrors = {};
  if (!username) errors.username = "ใส่ username";
  if (!password) errors.password = "ใส่รหัสผ่าน";
  if (Object.keys(errors).length) return { errors };
  try {
    const next = safePath(form.get("next"));
    const result = await signup.logInWithPassword(username, password);
    if (result === "unconfirmed") return { next: withNext("/verify", next) };
    if (result === "wrong") return { message: `username หรือรหัสผ่านไม่ถูกต้อง ${TRY_AGAIN}` };
    return { next: next ?? "/", fresh: true };
  } catch (error) {
    log("Login failed:", error);
    return { message: `เข้าสู่ระบบไม่สำเร็จ ${TRY_AGAIN}` };
  }
}

export async function logOut(): Promise<FormResult> {
  try {
    await endSession();
    return { next: "/", fresh: true };
  } catch (error) {
    log("Logout failed:", error);
    return { message: `ออกจากระบบไม่สำเร็จ ${TRY_AGAIN}` };
  }
}

export async function resend(next?: string) {
  return signup.resendMail(safePath(next));
}

export async function confirmLink(token: string) {
  return signup.confirmLink(String(token));
}

export async function resendFromLink(token: string, next?: string) {
  return signup.resendFromLink(String(token), safePath(next));
}
