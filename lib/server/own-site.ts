/**
 * True when a page of this site sent the request. Server actions check this by themselves, route handlers must ask.
 * The login cookie is not enough: another site can still send a form here, and our answer can remove that cookie.
 */
export function fromOwnSite({ headers }: Request) {
  const origin = headers.get("origin");
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  return Boolean(origin && host && URL.canParse(origin) && new URL(origin).host === host);
}
