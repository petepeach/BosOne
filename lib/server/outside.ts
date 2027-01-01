import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { inLineApp, isWay, waysFrom, type Way } from "@/lib/outside-login";
import { namePath, reasonText, safePath, type LoginReason } from "@/lib/return-to";
import { UNNAMED_COOKIE } from "@/lib/session-cookie";
import { newSecret, outsideAccount, startSession } from "./member";
import { signupOpen } from "./signup";
import { adminClient, must, setting } from "./supabase";

// What this browser needs to remember while the person is at LINE, Google or Facebook.
const COOKIE = "bos_outside";
const MINUTES = 15;
type Trip = { verifier: string; way: Way; next?: string; reason?: LoginReason };

/** Which buttons to show here. A first login makes an account, so they wait for sign up to open too. */
export async function loginWays() {
  const on = signupOpen() ? waysFrom(process.env.LOGIN_WITH) : [];
  const lineApp = inLineApp((await headers()).get("user-agent"));
  const ways = lineApp ? on.filter((way) => way === "line") : on;
  return { ways, useBrowser: ways.length < on.length };
}

const authAddress = (path: string, query: Record<string, string>) =>
  `${setting("SUPABASE_URL")}/auth/v1/${path}?${new URLSearchParams(query)}`;

/** The page of LINE, Google or Facebook to open. We ask for it here, so that an error never shows in the browser as code. */
export async function leaveFor(way: Way, next?: string, reason?: string) {
  const verifier = newSecret();
  const answer = await fetch(
    authAddress("authorize", {
      provider: `custom:${way}`,
      redirect_to: `${setting("SITE_URL")}/login/back`,
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "s256",
    }),
    { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(10_000) },
  );
  const page = answer.headers.get("location");
  if (!page?.startsWith("https://")) throw new Error(`No login page for ${way}: ${answer.status}`);

  const trip: Trip = { verifier, way, next, reason: reasonText(reason) ? (reason as LoginReason) : undefined };
  (await cookies()).set(COOKIE, JSON.stringify(trip), {
    httpOnly: true,
    sameSite: "lax",
    secure: setting("SITE_URL").startsWith("https:"),
    path: "/login",
    maxAge: MINUTES * 60,
  });
  return page;
}

/** What this browser was doing when it left. It works once. */
export async function takeTrip(): Promise<Trip | null> {
  const jar = await cookies();
  const value = jar.get(COOKIE)?.value;
  jar.delete({ name: COOKIE, path: "/login" });
  try {
    const { verifier, way, next, reason } = JSON.parse(value ?? "");
    if (typeof verifier !== "string" || !isWay(way)) return null;
    return { verifier, way, next: safePath(next), reason: reasonText(reason) ? reason : undefined };
  } catch {
    return null;
  }
}

/** Logs in with what LINE, Google or Facebook sent back, and returns the page to open next. The code only works together with the secret of this browser. */
export async function arrive(code: string, trip: Trip) {
  const answer = await fetch(authAddress("token", { grant_type: "pkce" }), {
    method: "POST",
    headers: { apikey: setting("SUPABASE_PUBLISHABLE_KEY"), "content-type": "application/json" },
    body: JSON.stringify({ auth_code: code, code_verifier: trip.verifier }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const { access_token, user } = await answer.json();
  if (!answer.ok || user?.app_metadata?.provider !== `custom:${trip.way}`) throw new Error(`Login refused: ${answer.status}`);
  // We keep our own session, as for a username.
  const db = adminClient();
  await db.auth.admin.signOut(access_token, "local");
  const named = must(await db.from("profiles").select("id").eq("id", user.id).maybeSingle()) !== null;
  await startSession(user.id, !named);
  return named ? (trip.next ?? "/") : namePath(trip.next);
}

/** The first name of an account, or a new one when it was just chosen in another tab. False when login has ended. */
export async function chooseName(name: string) {
  const account = await outsideAccount();
  if (!account) return false;
  must(await adminClient().from("profiles").upsert({ id: account.id, display_name: name }));
  (await cookies()).delete(UNNAMED_COOKIE);
  return true;
}
