import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/session-cookie";
import { adminClient, must } from "./supabase";

export async function saveName(userId: string, name: string) {
  must(await adminClient().from("profiles").update({ display_name: name }).eq("id", userId).select("id").single());
}

/** Deletes everything or nothing, and logs out everywhere. False when the person still has a group. */
export async function deleteAccount(userId: string) {
  const answer = must(await adminClient().rpc("delete_account", { p_user: userId }));
  if (answer === "in_use") return false;
  // The logins are gone with the account. Only the cookie of this browser is left.
  (await cookies()).delete(SESSION_COOKIE);
  return true;
}
