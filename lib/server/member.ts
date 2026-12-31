/**
 * The person who is logged in, or null.
 * Staying logged in is built in its own ticket. Until that is merged nobody is logged in,
 * so every page and action that asks here stays closed.
 */
export async function currentMember(): Promise<{ id: string } | null> {
  return null;
}

/** The login page, which brings the person back to `path`. */
export const loginPath = (path: string) => `/login?next=${encodeURIComponent(path)}`;
