import { NextResponse, type NextRequest } from "next/server";
import { loginPath, namePath, type LoginReason } from "@/lib/return-to";
import { SESSION_COOKIE, UNNAMED_COOKIE } from "@/lib/session-cookie";

/**
 * Pages that need login, with their reason. List each one here too: a page that is already loading can only send
 * guests on with a delayed reload, which wipes the login form a second later. This answers before the page starts.
 * The same goes for people who still have to choose a name.
 * Only for opening a page: what an open form sends to the same address gets its answer from the server action.
 * It is not the lock. A cookie proves nothing, so the page still calls `requireMember()`.
 */
const reasons: [path: RegExp, reason?: LoginReason][] = [
  [/^\/account(\/|$)/, "account"],
  [/^\/admin(\/|$)/],
  [/^\/groups\/new$/, "create"],
  [/^\/groups\/[^/]+\/(manage|edit)$/],
  [/^\/my-groups$/, "mine"],
];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const page = reasons.find(([path]) => path.test(pathname));
  if (!page || request.method !== "GET") return NextResponse.next();
  const path = pathname + search;
  if (!request.cookies.has(SESSION_COOKIE)) return NextResponse.redirect(new URL(loginPath(path, page[1]), request.url));
  if (request.cookies.has(UNNAMED_COOKIE)) return NextResponse.redirect(new URL(namePath(path), request.url));
  return NextResponse.next();
}

export const config = {
  matcher: ["/account/:path*", "/admin/:path*", "/groups/new", "/groups/:id/manage", "/groups/:id/edit", "/my-groups"],
};
