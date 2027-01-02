import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/session-cookie";
import { adminClient, must } from "./supabase";

export async function saveName(userId: string, name: string) {
  must(await adminClient().from("profiles").update({ display_name: name }).eq("id", userId).select("id").single());
}

/** Deletes everything or nothing, with what that means for their groups, and logs out everywhere. */
export async function deleteAccount(userId: string) {
  must(await adminClient().rpc("delete_account", { p_user: userId }));
  // The logins are gone with the account. Only the cookie of this browser is left.
  (await cookies()).delete(SESSION_COOKIE);
}
