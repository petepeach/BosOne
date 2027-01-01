import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { isWay } from "@/lib/outside-login";
import { loginFailedPath, safePath } from "@/lib/return-to";
import { leaveFor, loginWays } from "@/lib/server/outside";

/** Leaves for LINE, Google or Facebook. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ way: string }> }) {
  const { way } = await params;
  const next = safePath(request.nextUrl.searchParams.get("next"));
  const reason = request.nextUrl.searchParams.get("for") ?? undefined;
  let page = loginFailedPath(next, reason);
  try {
    // The button may be hidden here, but anyone can open its address.
    if (isWay(way) && (await loginWays()).ways.includes(way)) page = await leaveFor(way, next, reason);
  } catch (error) {
    console.error("Leaving for an outside login failed:", (error as Error).message);
  }
  redirect(page);
}
