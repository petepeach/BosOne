import { cookies } from "next/headers";
import { Suspense, type ReactNode } from "react";
import { TopBar } from "@/components/site-shell";
import { getMember } from "@/lib/server/member";
import { SESSION_COOKIE } from "@/lib/session-cookie";

const MEMBER = "บัญชี";
const GUEST = "เข้าสู่ระบบ";

/** The cookie proves nothing: the login may have ended on the server. */
async function AccountWord() {
  try {
    return (await getMember()) ? MEMBER : GUEST;
  } catch (error) {
    console.error("Reading who is logged in failed:", (error as Error).message);
    return MEMBER;
  }
}

/** The home page with its menu on top. Nobody waits for the database: guests have no cookie, and for others the word follows. */
export default async function HomeLayout({ children }: { children: ReactNode }) {
  const mayBeMember = (await cookies()).has(SESSION_COOKIE);
  return (
    <>
      <TopBar
        account={
          mayBeMember ? (
            <Suspense fallback={MEMBER}>
              <AccountWord />
            </Suspense>
          ) : (
            GUEST
          )
        }
      />
      <main>{children}</main>
    </>
  );
}
