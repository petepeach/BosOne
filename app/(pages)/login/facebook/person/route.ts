import type { NextRequest } from "next/server";
import { loginWays } from "@/lib/server/outside";

const GRAPH = "https://graph.facebook.com/v27.0";

/**
 * Supabase asks here who just logged in with Facebook, with the key that Facebook gave it for that person.
 * It cannot ask Facebook itself: Facebook calls the account "id" and Supabase only reads "sub".
 * Anyone can open this address, so a key that Facebook gave to another app gets no answer.
 * Only the id and the name are asked for, so an email or a picture never reaches us.
 */
export async function GET(request: NextRequest) {
  const key = request.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1];
  if (!(await loginWays()).ways.includes("facebook")) return new Response(null, { status: 404 });
  if (!key) return new Response(null, { status: 401 });

  const signal = AbortSignal.timeout(8_000); // Supabase waits 10 seconds
  const ask = async (path: string, query: Record<string, string>) => {
    const answer = await fetch(`${process.env.FACEBOOK_GRAPH_URL || GRAPH}/${path}?${new URLSearchParams(query)}`, { cache: "no-store", signal });
    return answer.ok ? answer.json() : null;
  };
  // Never log the error itself or an answer: they could hold the key or a name.
  const refuse = (why: string) => {
    console.error("Login with Facebook refused:", why);
    return new Response(null, { status: 502 });
  };
  const { FACEBOOK_APP_ID: ours, FACEBOOK_APP_SECRET: secret } = process.env;
  if (!ours || !secret) return refuse("FACEBOOK_APP_ID or FACEBOOK_APP_SECRET is missing");
  try {
    const about = (await ask("debug_token", { input_token: key, access_token: `${ours}|${secret}` }))?.data;
    if (about?.is_valid !== true || String(about.app_id) !== ours) return refuse("the key is not valid, or belongs to another app");
    const person = await ask("me", { fields: "id,name", access_token: key });
    if (typeof person?.id !== "string" || !person.id) return refuse("Facebook did not say who it is");
    return Response.json({ sub: person.id, name: person.name }, { headers: { "cache-control": "no-store" } });
  } catch {
    return refuse("no usable answer from Facebook");
  }
}
