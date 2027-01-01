import { endSession } from "@/lib/server/member";
import { fromOwnSite } from "@/lib/server/own-site";

/**
 * Not a server action: those draw the open page again at once, and an account page without its owner
 * jumps to login while we are on our way home. Only for our own pages: the browser sends no
 * session cookie along with a form of another site (SameSite), but it would still obey our answer and drop the cookie.
 */
export async function POST(request: Request) {
  if (!fromOwnSite(request)) return new Response(null, { status: 403 });
  try {
    await endSession();
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Logout failed:", (error as Error).message);
    return new Response(null, { status: 500 });
  }
}
