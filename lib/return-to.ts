// Where to go after login. Everything here comes from an address, so anyone may have changed it.

/** Why a page asks to log in. Add a line for each page that needs its own words. */
export const LOGIN_REASONS = {
  account: "เข้าสู่ระบบเพื่อดูบัญชีของคุณ",
  join: "เข้าสู่ระบบเพื่อเข้าร่วมก๊วน",
  create: "เข้าสู่ระบบเพื่อสร้างก๊วน",
  mine: "เข้าสู่ระบบเพื่อดูก๊วนของคุณ",
} as const;
export type LoginReason = keyof typeof LOGIN_REASONS;

export const reasonText = (reason: unknown) =>
  typeof reason === "string" && Object.hasOwn(LOGIN_REASONS, reason) ? LOGIN_REASONS[reason as LoginReason] : undefined;

const HERE = "http://here.invalid";

/** The path when it is a page of this site, or nothing. */
export function safePath(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith("/") || value.length > 1000) return;
  let url: URL;
  try {
    url = new URL(value, HERE);
  } catch {
    return;
  }
  const path = url.pathname + url.search + url.hash;
  // Checked again after cleaning up: "/..//other.example" turns into "//other.example".
  if (url.origin !== HERE || path.startsWith("//")) return;
  // Login would lead to itself.
  if (/^\/login(\/|$)/.test(url.pathname)) return;
  return path;
}

/** Adds the page to return to. Leaves the address alone when there is none. */
export function withNext(href: string, next: unknown) {
  const path = safePath(next);
  return path ? `${href}${href.includes("?") ? "&" : "?"}next=${encodeURIComponent(path)}` : href;
}

/** The login page that explains why and then returns to `next`. */
export const loginPath = (next: string, reason?: LoginReason) =>
  withNext(reason ? `/login?for=${reason}` : "/login", next);

/** The login page after LINE or Google did not work out. It keeps the page to return to and the reason. */
export const loginFailedPath = (next?: string, reason?: string) =>
  withNext(`/login?failed=1${reasonText(reason) ? `&for=${reason}` : ""}`, next);

/** Where people choose their name after a first login with LINE or Google. */
export const namePath = (next?: string) => withNext("/login/name", next);
