import { NextResponse, type NextRequest } from "next/server";
import { loginPath, type LoginReason } from "@/lib/return-to";
import { SESSION_COOKIE } from "@/lib/session-cookie";

/**
 * Pages that need login, with their reason. List each one here too: a page that is already loading can only send
 * guests on with a delayed reload, which wipes the login form a second later. This answers before the page starts.
 * Only for opening a page: what an open form sends to the same address gets its answer from the server action.
 * It is not the lock. A cookie proves nothing, so the page still calls `requireMember()`.
 */
const reasons: [path: RegExp, reason?: LoginReason][] = [
  [/^\/account$/, "account"],
  [/^\/groups\/new$/, "create"],
  [/^\/groups\/[^/]+\/(manage|edit)$/],
  [/^\/my-groups$/, "mine"],
];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const page = reasons.find(([path]) => path.test(pathname));
  if (!page || request.method !== "GET" || request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  return NextResponse.redirect(new URL(loginPath(pathname + search, page[1]), request.url));
}

export const config = { matcher: ["/account", "/groups/new", "/groups/:id/manage", "/groups/:id/edit", "/my-groups"] };
