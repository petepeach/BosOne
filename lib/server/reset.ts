import { after } from "next/server";
import { withNext } from "@/lib/return-to";
import { MAILS_PER_DAY } from "@/lib/signup-limits";
import { checkMailServer, resetMail, sendMail } from "./mail";
import { hash, newSecret } from "./member";
import { adminClient, must, setting } from "./supabase";

const now = () => new Date().toISOString();

/**
 * Sends a link to a username account with a confirmed email. Other addresses get nothing.
 * Everything before `after` is the same for every address, and the rest happens when the answer is already on its way:
 * neither the answer nor the time it takes shows who has an account.
 */
export async function sendResetLink(email: string, next?: string) {
  const db = adminClient();
  await checkMailServer();
  // Counted apart from sign up emails: confirming an account must not delay a new password.
  if (!must(await db.rpc("take_mail_slot", { p_email: `reset:${email}`, p_per_day: MAILS_PER_DAY }))) return;

  after(async () => {
    try {
      const [account] = must(await db.rpc("account_by_email", { p_email: email }));
      if (!account?.confirmed) return;
      // Old links are kept for a day, so that their page can send a new one.
      const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      must(await db.from("reset_links").delete().lt("created_at", dayAgo));
      const token = newSecret();
      must(await db.from("reset_links").insert({ token_hash: hash(token), username_id: account.id }));
      await sendMail(email, resetMail(account.username, withNext(`${setting("SITE_URL")}/forgot/link?token=${token}`, next)));
    } catch (error) {
      console.error("Sending a reset link failed:", (error as { code?: string }).code ?? "unknown");
    }
  });
}

export async function sendResetLinkAgain(token: string, next?: string) {
  const link = must(
    await adminClient().from("reset_links").select("usernames(email)").eq("token_hash", hash(token)).maybeSingle(),
  ) as { usernames: { email: string } } | null;
  if (!link) return false;
  await sendResetLink(link.usernames.email, next);
  return true;
}

/** Looking does not use up the link: email scanners open links by themselves. */
export async function resetLinkWorks(token: string) {
  const link = must(
    await adminClient()
      .from("reset_links").select("token_hash").eq("token_hash", hash(token)).is("used_at", null).gt("expires_at", now()).maybeSingle(),
  );
  return link !== null;
}

/** False when the link no longer works. */
export async function setNewPassword(token: string, password: string) {
  const db = adminClient();
  const links = () => db.from("reset_links");
  // Takes the link in one step, so it cannot be used twice at the same moment.
  const link = must(
    await links().update({ used_at: now() }).eq("token_hash", hash(token)).is("used_at", null).gt("expires_at", now())
      .select("username_id, usernames(user_id)").maybeSingle(),
  ) as { username_id: string; usernames: { user_id: string } } | null;
  if (!link) return false;
  try {
    const userId = link.usernames.user_id;
    const { error } = await db.auth.admin.updateUserById(userId, { password });
    if (error) throw error;
    // Whoever knew the old password is logged out everywhere, and other links stop working.
    must(await db.from("sessions").delete().eq("user_id", userId));
    must(await links().update({ used_at: now() }).eq("username_id", link.username_id).is("used_at", null));
  } catch (error) {
    // The person can press the button again.
    await links().update({ used_at: null }).eq("token_hash", hash(token));
    throw error;
  }
  return true;
}
