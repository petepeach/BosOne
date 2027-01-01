import { randomBytes, createHash } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { loginPath, type LoginReason } from "@/lib/return-to";
import { SESSION_COOKIE } from "@/lib/session-cookie";
import { adminClient, must, setting } from "./supabase";

/** People log in again after this many days, however often they visit. */
export const SESSION_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

export const newSecret = () => randomBytes(32).toString("base64url");
export const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");

export type Member = { id: string; display_name: string; username: string | null; is_admin: boolean };

const sessionHash = async () => {
  const secret = (await cookies()).get(SESSION_COOKIE)?.value;
  return secret ? hash(secret) : null;
};

/** The person who is logged in, or null. Asks the database once for each request. */
export const getMember = cache(async (): Promise<Member | null> => {
  const token = await sessionHash();
  if (!token) return null;
  return must(await adminClient().rpc("session_member", { p_token_hash: token }))[0] ?? null;
});

/**
 * For pages that need login. Guests go to the login page and come back to `path`. Add the page to proxy.ts too.
 * Server actions must check too, with `getMember()`, and answer `{ next: loginPath(path) }` to guests:
 * a page that is already open says nothing about who is logged in now.
 */
export async function requireMember(path: string, reason?: LoginReason): Promise<Member> {
  const member = await getMember();
  if (!member) redirect(loginPath(path, reason));
  return member;
}

/** Logs this browser in. Only call it after the person has proved who they are. */
export async function startSession(userId: string) {
  const db = adminClient();
  const old = await sessionHash();
  if (old) must(await db.from("sessions").delete().eq("token_hash", old));
  must(await db.from("sessions").delete().lt("expires_at", new Date().toISOString()));

  const secret = newSecret();
  const expires = new Date(Date.now() + SESSION_DAYS * DAY);
  must(await db.from("sessions").insert({ token_hash: hash(secret), user_id: userId, expires_at: expires.toISOString() }));
  (await cookies()).set(SESSION_COOKIE, secret, {
    httpOnly: true,
    sameSite: "lax",
    secure: setting("SITE_URL").startsWith("https:"),
    path: "/",
    expires,
  });
}

/** Logs out this browser only. */
export async function endSession() {
  const token = await sessionHash();
  if (token) must(await adminClient().from("sessions").delete().eq("token_hash", token));
  (await cookies()).delete(SESSION_COOKIE);
}
