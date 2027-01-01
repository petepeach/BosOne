import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safePath } from "@/lib/return-to";
import { UNNAMED_COOKIE } from "@/lib/session-cookie";

/**
 * Where the name page sends people who have a name already, maybe chosen in another browser.
 * A page cannot remove a cookie. With the old one, proxy.ts would send them back to the name page, without end.
 */
export async function GET(request: NextRequest) {
  (await cookies()).delete(UNNAMED_COOKIE);
  redirect(safePath(request.nextUrl.searchParams.get("next")) ?? "/");
}
