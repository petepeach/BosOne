"use server";

import {
  checkEmail, checkName, checkSignup, NAME_FAILED, passwordError, type SignupErrors, type SignupField,
} from "@/lib/signup-rules";
import { LOGIN_WAIT } from "@/lib/login-limits";
import { loginPath, safePath, withNext } from "@/lib/return-to";
import { saveName } from "@/lib/server/account";
import { mailProblem } from "@/lib/server/mail";
import { getMember } from "@/lib/server/member";
import { chooseName } from "@/lib/server/outside";
import * as reset from "@/lib/server/reset";
import * as signup from "@/lib/server/signup";

const TRY_AGAIN = "ลองอีกครั้ง";
export type FormResult<Field extends string = SignupField> = {
  errors?: Partial<Record<Field, string>>;
  message?: string;
  /** The form did its work and the page stays open. */
  done?: boolean;
  /** The page to open next. */
  next?: string;
  /** Load `next` as a new page in place of this one: who is logged in, or their name, has changed. */
  fresh?: boolean;
  /** Login ended while filling in the form: keep what was typed until the person is back. */
  keep?: boolean;
  /** A question to answer before this can be saved. */
  confirm?: string;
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
    if (result === "wait") return { message: LOGIN_WAIT };
    if (result === "wrong") return { message: `username หรือรหัสผ่านไม่ถูกต้อง ${TRY_AGAIN}` };
    return { next: next ?? "/", fresh: true };
  } catch (error) {
    log("Login failed:", error);
    return { message: `เข้าสู่ระบบไม่สำเร็จ ${TRY_AGAIN}` };
  }
}

/** The name that people who log in with LINE or Google choose the first time. */
export async function saveFirstName(form: FormData): Promise<FormResult<"displayName">> {
  const { name, error } = checkName(form.get("displayName"));
  if (error) return { errors: { displayName: error } };
  const next = safePath(form.get("next"));
  try {
    if (!(await chooseName(name))) return { next: withNext("/login", next), keep: true };
    return { next: next ?? "/", fresh: true };
  } catch (error) {
    log("Saving a first name failed:", error);
    return { message: NAME_FAILED };
  }
}

export async function changeName(form: FormData): Promise<FormResult<"displayName">> {
  const { name, error } = checkName(form.get("displayName"));
  try {
    const member = await getMember();
    if (!member) return { next: loginPath("/account/name", "account"), keep: true };
    if (error) return { errors: { displayName: error } };
    await saveName(member.id, name);
    // As a new page, so that Back does not return to this form or to the old name.
    return { next: "/account", fresh: true };
  } catch (error) {
    log("Saving a name failed:", error);
    return { message: NAME_FAILED };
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

/** Answers the same for every address, so it tells nothing about who has an account. */
export async function askReset(form: FormData): Promise<FormResult<"email">> {
  const { email, error } = checkEmail(form.get("email"));
  if (error) return { errors: { email: error } };
  try {
    await reset.sendResetLink(email, safePath(form.get("next")));
    return { done: true };
  } catch (error) {
    console.error("Asking for a new password failed:", mailProblem(error));
    return { message: `ส่งลิงก์ไม่สำเร็จ ${TRY_AGAIN}` };
  }
}

/** From a link that no longer works. False when we do not know whose link it was. */
export async function askResetAgain(token: string, next?: string) {
  try {
    return await reset.sendResetLinkAgain(String(token), safePath(next));
  } catch (error) {
    console.error("Asking for a new password failed:", mailProblem(error));
    // Next.js writes what is thrown here to the log as well, so the first error must not go further.
    throw new Error("Asking for a new password failed");
  }
}

/** `old` means the link stopped working while the page was open. */
export async function resetPassword(form: FormData): Promise<FormResult<"password"> & { old?: boolean }> {
  const password = String(form.get("password") ?? "");
  const wrong = passwordError(password);
  if (wrong) return { errors: { password: wrong } };
  try {
    if (!(await reset.setNewPassword(String(form.get("token") ?? ""), password))) return { old: true };
    return { next: withNext("/login?reset=1", safePath(form.get("next"))) };
  } catch (error) {
    log("Saving a new password failed:", error);
    return { message: `บันทึกรหัสผ่านไม่สำเร็จ ${TRY_AGAIN}` };
  }
}
