import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { loginFailedPath } from "@/lib/return-to";
import { arrive, takeTrip } from "@/lib/server/outside";

/** Where LINE, Google and Facebook send people back to, with a code or with an error. */
export async function GET(request: NextRequest) {
  const trip = await takeTrip();
  const code = request.nextUrl.searchParams.get("code");
  let page = loginFailedPath(trip?.next, trip?.reason);
  // Without a trip this browser did not ask for it. Someone else's link must not log anyone in.
  if (trip && code) {
    try {
      page = await arrive(code, trip);
    } catch (error) {
      console.error("Outside login failed:", (error as Error).message);
    }
  }
  // Facebook adds "#_=_" to the address, and browsers take that along to the next page unless it has its own "#".
  redirect(trip?.way === "facebook" && !page.includes("#") ? `${page}#` : page);
}
