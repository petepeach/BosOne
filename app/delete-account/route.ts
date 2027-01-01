import type { FormResult } from "@/app/account-actions";
import { DELETE_FAILED, DELETE_IN_USE, DELETE_WORD, DELETE_WORD_WRONG } from "@/lib/delete-account";
import { loginPath } from "@/lib/return-to";
import { deleteAccount } from "@/lib/server/account";
import { getMember } from "@/lib/server/member";
import { fromOwnSite } from "@/lib/server/own-site";

const answer = (result: FormResult<"confirm">) => Response.json(result);

/** Not a server action, for the same reason as logging out: see app/logout/route.ts. */
export async function POST(request: Request) {
  if (!fromOwnSite(request)) return new Response(null, { status: 403 });
  try {
    const word = (await request.formData()).get("confirm");
    const member = await getMember();
    if (!member) return answer({ next: loginPath("/account/delete", "account") });
    if (typeof word !== "string" || word.trim() !== DELETE_WORD) return answer({ errors: { confirm: DELETE_WORD_WRONG } });
    if (!(await deleteAccount(member.id))) return answer({ message: DELETE_IN_USE });
    return answer({ next: "/", fresh: true });
  } catch (error) {
    console.error("Deleting an account failed:", (error as Error).message);
    return answer({ message: DELETE_FAILED });
  }
}
