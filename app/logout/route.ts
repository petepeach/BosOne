import { endSession } from "@/lib/server/member";

/**
 * Not a server action: those draw the open page again at once, and an account page without its owner
 * jumps to login while we are on our way home. Other sites cannot call this for someone,
 * because the session cookie is not sent along (SameSite).
 */
export async function POST() {
  try {
    await endSession();
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Logout failed:", (error as Error).message);
    return new Response(null, { status: 500 });
  }
}
