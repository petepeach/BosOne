import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { EMAIL_WRONG, USERNAME_TAKEN, type SignupErrors, type checkSignup } from "@/lib/signup-rules";
import { alreadyMail, confirmMail, sendMail } from "./mail";
import { adminClient, publicClient, setting } from "./supabase";

const COOKIE = "bos_browser";
const newSecret = () => randomBytes(32).toString("base64url");
const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");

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

function must<T>({ data, error }: { data: T; error: { message: string } | null }) {
  if (error) throw new Error(error.message);
  return data;
}

type Values = ReturnType<typeof checkSignup>["values"];

export async function createAccount({ username, displayName, email, password }: Values): Promise<SignupErrors | null> {
  const db = adminClient();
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
  await mailFor(id, email);
  return null;
}

/** Sends the right email for this sign up, at most once a minute for each address. */
async function mailFor(id: string, email: string) {
  const db = adminClient();
  if (!must(await db.rpc("take_mail_slot", { p_email: email }))) return;
  let status = "sent";
  try {
    const [account] = must(await db.rpc("account_by_email", { p_email: email }));
    if (account && !account.confirmed) {
      const token = newSecret();
      must(await db.from("email_links").insert({ token_hash: hash(token), username_id: account.id }));
      await sendMail(email, confirmMail(account.username, `${setting("SITE_URL")}/verify/link?token=${token}`));
    } else {
      await sendMail(email, alreadyMail(account?.username ?? null, `${setting("SITE_URL")}/login`));
    }
  } catch (error) {
    console.error("Sending an email failed:", (error as { code?: string }).code ?? "unknown");
    status = "failed";
    await db.from("email_sends").delete().eq("email", email);
  }
  must(await db.from("usernames").update({ mail_status: status }).eq("id", id));
}

export type Pending = {
  id: string;
  email: string;
  mail_status: "sent" | "failed" | "waiting";
  wait_seconds: number;
  confirmed: boolean;
};

/** The sign up this browser is waiting to confirm. */
export async function pendingSignup(): Promise<Pending | null> {
  const browser = await browserHash();
  if (!browser) return null;
  const [row] = must(await adminClient().rpc("pending_sign_up", { p_browser: browser }));
  return row && !row.confirmed ? row : null;
}

export async function resendMail() {
  const pending = await pendingSignup();
  if (!pending) return false;
  await mailFor(pending.id, pending.email);
  return true;
}

const linkState = async (token: string) =>
  must(await adminClient().rpc("link_state", { p_token_hash: hash(token) }))[0];

export async function confirmLink(token: string) {
  const link = await linkState(token);
  if (!link?.usable) return false;
  const { error } = await adminClient().auth.admin.updateUserById(link.user_id, { email_confirm: true });
  // Replaced by a new sign up a moment ago.
  if (error?.code === "user_not_found") return false;
  if (error) throw error;
  return true;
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
export async function resendFromLink(token: string) {
  const link = await linkState(token);
  if (link?.confirmed) return "/login?confirmed=1";
  if (link) await showPending(link.username_id);
  return (await resendMail()) ? "/verify" : "/login";
}

export async function checkLogin(username: string, password: string) {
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
  const { error } = await visitor.auth.signInWithPassword({ email: row.email, password });
  if (!error) {
    // Staying logged in comes in its own ticket.
    await visitor.auth.signOut({ scope: "local" });
    return "ok";
  }
  if (error.code === "invalid_credentials") return "wrong";
  // Supabase says this only after the password was right.
  if (error.code !== "email_not_confirmed") throw error;
  await showPending(row.id);
  return "unconfirmed";
}
