import type { NextRequest } from "next/server";
import { loginWays } from "@/lib/server/outside";

const GRAPH = "https://graph.facebook.com/v27.0";

/**
 * Supabase asks here who just logged in with Facebook, with the key that Facebook gave it for that person.
 * It cannot ask Facebook itself: Facebook calls the account "id" and Supabase only reads "sub".
 * Only these two fields are asked for, so an email or a picture never reaches us.
 */
export async function GET(request: NextRequest) {
  const key = request.headers.get("authorization");
  if (!(await loginWays()).ways.includes("facebook")) return new Response(null, { status: 404 });
  if (!key?.startsWith("Bearer ")) return new Response(null, { status: 401 });
  try {
    const answer = await fetch(`${process.env.FACEBOOK_GRAPH_URL || GRAPH}/me?fields=id,name`, {
      headers: { authorization: key },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000), // Supabase waits 10 seconds
    });
    const { id, name } = await answer.json();
    if (!answer.ok || typeof id !== "string" || !id) throw new Error(`status ${answer.status}`);
    return Response.json({ sub: id, name }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error("Facebook did not say who logged in:", (error as Error).message);
    return new Response(null, { status: 502 });
  }
}
