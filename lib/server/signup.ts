import { cookies } from "next/headers";
import { EMAIL_WRONG, USERNAME_TAKEN, type SignupErrors, type checkSignup } from "@/lib/signup-rules";
import { LOGIN_TRIES, LOGIN_WAIT_MINUTES } from "@/lib/login-limits";
import { withNext } from "@/lib/return-to";
import { MAILS_PER_DAY, UNCONFIRMED_HOURS } from "@/lib/signup-limits";
import { alreadyMail, confirmMail, mailProblem, sendMail } from "./mail";
import { hash, newSecret, startSession } from "./member";
import { adminClient, must, publicClient, setting } from "./supabase";

const COOKIE = "bos_browser";

/**
 * Making an account takes longer than finding that the email has one, and that difference would show who has an account.
 * So every email leaves this long after the person asked, which is more than either of the two needs.
 */
const SAME_WAIT_MS = 1000;
const sameWait = () => new Promise<void>((done) => setTimeout(done, SAME_WAIT_MS));

/** Sign up stays closed until the reviewed policy is in place. Only test sites set this. */
export const signupOpen = () => process.env.SIGNUP_WITH_DRAFT_POLICY === "yes";

async function browserHash() {
  const secret = (await cookies()).get(COOKIE)?.value;
  return secret ? hash(secret) : null;
}

/** Gives this browser a secret cookie, or keeps the one it has. */
async function ensureBrowser() {
  const jar = await cookies();
  const old = jar.get(COOKIE)?.value;
  const secret = old && /^[\w-]{43}$/.test(old) ? old : newSecret();
  jar.set(COOKIE, secret, {
    httpOnly: true,
    sameSite: "lax",
    secure: setting("SITE_URL").startsWith("https:"),
    path: "/",
    maxAge: 30 * 24 * 60 * 60,
  });
  return hash(secret);
}

type Values = ReturnType<typeof checkSignup>["values"];

/** `next` is the page the person wanted before signing up. The links in our emails lead back to it. */
export async function createAccount(
  { username, displayName, email, password }: Values,
  next?: string,
): Promise<SignupErrors | null> {
  const db = adminClient();
  const wait = sameWait();
  must(await db.rpc("delete_unconfirmed", { p_hours: UNCONFIRMED_HOURS }));
  const id: string | null = must(
    await db.rpc("claim_username", { p_username: username, p_email: email, p_browser: await ensureBrowser() }),
  );
  if (!id) return { username: USERNAME_TAKEN };

  const { error } = await db.auth.admin.createUser({
    email,
    password,
    app_metadata: { username_id: id },
    user_metadata: { display_name: displayName },
  });
  // An email that already has an account looks the same to the person. Its owner gets an email instead.
  if (error && error.code !== "email_exists") {
    await db.from("usernames").delete().eq("id", id).is("user_id", null);
    if (error.code === "email_address_invalid" || error.code === "validation_failed") return { email: EMAIL_WRONG };
    throw error;
  }
  await mailFor(id, email, next, wait);
  return null;
}

/** Sends the right email for this sign up, within the limits for each address. */
async function mailFor(id: string, email: string, next?: string, wait = sameWait()) {
  const db = adminClient();
  if (!must(await db.rpc("take_mail_slot", { p_email: email, p_per_day: MAILS_PER_DAY }))) return wait;
  let status = "sent";
  try {
    const [account] = must(await db.rpc("account_by_email", { p_email: email }));
    if (account && !account.confirmed) {
      const token = newSecret();
      must(await db.from("email_links").insert({ token_hash: hash(token), username_id: account.id }));
      await wait;
      const link = withNext(`${setting("SITE_URL")}/verify/link?token=${token}`, next);
      await sendMail(email, confirmMail(account.username, link, account.id !== id));
    } else {
      await wait;
      await sendMail(email, alreadyMail(account?.username ?? null, withNext(`${setting("SITE_URL")}/login`, next)));
    }
  } catch (error) {
    console.error("Sending an email failed:", mailProblem(error));
    status = "failed";
    must(await db.rpc("return_mail_slot", { p_email: email }));
  }
  must(await db.from("usernames").update({ mail_status: status }).eq("id", id));
}

export type Pending = {
  id: string;
  email: string;
  mail_status: "sent" | "failed" | "waiting";
  wait_seconds: number;
  sent_today: number;
  confirmed: boolean;
};

/** The sign up this browser is waiting to confirm. */
export async function pendingSignup(): Promise<Pending | null> {
  const browser = await browserHash();
  if (!browser) return null;
  const [row] = must(await adminClient().rpc("pending_sign_up", { p_browser: browser }));
  return row && !row.confirmed ? row : null;
}

export async function resendMail(next?: string) {
  const pending = await pendingSignup();
  if (!pending) return false;
  await mailFor(pending.id, pending.email, next);
  return true;
}

const linkState = async (token: string) =>
  must(await adminClient().rpc("link_state", { p_token_hash: hash(token) }))[0];

/** The username of the account that is confirmed now, or null when the link does not work. Only a working link shows it. */
export async function confirmLink(token: string): Promise<string | null> {
  const link = await linkState(token);
  if (!link?.usable) return null;
  // First, because the link is used up once the email is confirmed
  const account = must(await adminClient().from("usernames").select("username").eq("id", link.username_id).maybeSingle());
  if (!account) return null;
  const { error } = await adminClient().auth.admin.updateUserById(link.user_id, { email_confirm: true });
  // Replaced by a new sign up a moment ago.
  if (error?.code === "user_not_found") return null;
  if (error) throw error;
  return account.username;
}

/** Lets this browser see the "confirm your email" page. It does not allow replacing the account. */
async function showPending(usernameId: string) {
  must(
    await adminClient()
      .from("usernames")
      .update({ login_browser: await ensureBrowser(), opened_at: new Date().toISOString() })
      .eq("id", usernameId),
  );
}

/** From a link that no longer works. Returns the page to open next. */
export async function resendFromLink(token: string, next?: string) {
  const link = await linkState(token);
  if (link?.confirmed) return withNext("/login?confirmed=1", next);
  if (link) await showPending(link.username_id);
  return withNext((await resendMail(next)) ? "/verify" : "/login", next);
}

/** Logs in with a username. An account that still waits gets the "confirm your email" page instead. */
export async function logInWithPassword(username: string, password: string) {
  const db = adminClient();
  // Before anything else, and the same for a username that nobody has
  const limits = { p_username: username, p_tries: LOGIN_TRIES, p_minutes: LOGIN_WAIT_MINUTES };
  if (!must(await db.rpc("take_login_try", limits))) return "wait";
  try {
    const result = await checkPassword(username, password);
    if (result === "wrong") return result;
    must(await db.rpc("forget_login_tries", { p_username: username }));
    if ("userId" in result) {
      await startSession(result.userId);
      return "ok";
    }
    await showPending(result.unconfirmed);
    return "unconfirmed";
  } catch (error) {
    await db.rpc("return_login_try", { p_username: username });
    throw error;
  }
}

/** Gives the account when the password is right, or the id of its username when its email is not confirmed yet. */
async function checkPassword(username: string, password: string): Promise<"wrong" | { userId: string } | { unconfirmed: string }> {
  const row = must(
    await adminClient()
      .from("usernames")
      .select("id, email")
      .eq("username", username)
      .not("user_id", "is", null)
      .maybeSingle(),
  );
  if (!row) return "wrong";
  const visitor = publicClient();
  const { data, error } = await visitor.auth.signInWithPassword({ email: row.email, password });
  if (!error) {
    // We keep our own session: Supabase cannot end one after 30 days on every plan.
    await visitor.auth.signOut({ scope: "local" });
    return { userId: data.user.id };
  }
  if (error.code === "invalid_credentials") return "wrong";
  // Supabase says this only after the password was right.
  if (error.code !== "email_not_confirmed") throw error;
  return { unconfirmed: row.id };
}
