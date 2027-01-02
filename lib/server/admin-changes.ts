import type { AdminChange } from "@/lib/admin-changes";
import { adminClient } from "./supabase";

const TIMEOUT_MS = 8000;

/** What Admins changed in the group of someone else in the last year, the newest first. The database refuses anyone who is not Admin. */
export async function getAdminChanges(adminId: string, groupId: string): Promise<AdminChange[]> {
  const { data, error } = await adminClient()
    .rpc("admin_changes_of", { p_user: adminId, p_group: groupId })
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
  if (error) throw new Error(error.message);
  return (data as { changed_at: string; what: AdminChange["what"]; admin_name: string | null }[])
    .map(({ changed_at, what, admin_name }) => ({ at: changed_at, what, admin: admin_name }));
}
