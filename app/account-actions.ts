"use server";

import { checkSignup, type SignupErrors } from "@/lib/signup-rules";
import * as signup from "@/lib/server/signup";

const TRY_AGAIN = "ลองอีกครั้ง";
export type FormResult = { errors?: SignupErrors; message?: string; next?: string };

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
    const refused = await signup.createAccount(values);
    return refused ? { errors: refused } : { next: "/verify" };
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
    const result = await signup.checkLogin(username, password);
    if (result === "unconfirmed") return { next: "/verify" };
    if (result === "wrong") return { message: `username หรือรหัสผ่านไม่ถูกต้อง ${TRY_AGAIN}` };
    return { message: "บัญชีนี้พร้อมใช้แล้ว การเข้าสู่ระบบกำลังจะเปิดให้ใช้" };
  } catch (error) {
    log("Login failed:", error);
    return { message: `เข้าสู่ระบบไม่สำเร็จ ${TRY_AGAIN}` };
  }
}

export async function resend() {
  return signup.resendMail();
}

export async function confirmLink(token: string) {
  return signup.confirmLink(String(token));
}

export async function resendFromLink(token: string) {
  return signup.resendFromLink(String(token));
}
