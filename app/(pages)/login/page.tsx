import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccountPage, Note } from "@/components/account-page";
import { namePath, reasonText, safePath, withNext } from "@/lib/return-to";
import { WAYS } from "@/lib/outside-login";
import { getMember, outsideAccount } from "@/lib/server/member";
import { loginWays } from "@/lib/server/outside";
import { LoginForm } from "./login-form";
import { WayLink } from "./way-link";

export const metadata: Metadata = { title: "เข้าสู่ระบบ" };

type Params = Partial<Record<"confirmed" | "reset" | "failed" | "next" | "for", string | string[]>>;

export default async function LoginPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const next = safePath(params.next);
  // Right after a login this page is drawn once more, while the form already opens the next page. Leave that to the form.
  const justLoggedIn = (await headers()).has("next-action");
  if (!justLoggedIn) {
    if (await getMember()) redirect(next ?? "/");
    // Logged in with LINE, Google or Facebook, but left before choosing a name.
    if (await outsideAccount()) redirect(namePath(next));
  }
  const { ways, useBrowser } = await loginWays();
  const reason = reasonText(params.for) ? `?for=${params.for}` : "";
  return (
    <AccountPage title="เข้าสู่ระบบ" lead={reasonText(params.for)} back="/">
      {params.confirmed === "1" && <Note good>อีเมลนี้ยืนยันแล้ว เข้าสู่ระบบได้เลย</Note>}
      {params.reset === "1" && <Note good>ตั้งรหัสผ่านใหม่แล้ว เข้าสู่ระบบด้วยรหัสใหม่ได้เลย</Note>}
      {params.failed === "1" && <Note>เข้าสู่ระบบไม่สำเร็จ ลองอีกครั้งหรือใช้วิธีอื่น</Note>}
      <p className="soft">เคยสมัครด้วยวิธีไหน ให้ใช้วิธีเดิม เพราะแต่ละวิธีเป็นคนละบัญชี</p>
      {ways.length > 0 && (
        <div className="ways">
          {ways.map((way) => (
            <WayLink key={way} href={withNext(`/login/with/${way}${reason}`, next)} className={`way ${way}`}>
              {/* The logos and colours follow the rules of LINE and Google. Facebook's logo has to come from Meta, after accepting its terms. */}
              {way !== "facebook" && (
                <Image src={`/login/${way}.png`} alt="" width={way === "line" ? 44 : 20} height={way === "line" ? 44 : 20} unoptimized loading="eager" />
              )}
              เข้าสู่ระบบด้วย {WAYS[way]}
            </WayLink>
          ))}
          {useBrowser && <p className="soft center">ถ้าจะใช้ Google หรือ Facebook ให้เปิดหน้านี้ในเบราว์เซอร์</p>}
          <p className="or soft">หรือใช้ username</p>
        </div>
      )}
      <LoginForm next={next} message={[params.confirmed, params.reset, params.failed].includes("1")} />
      <p className="center">
        ยังไม่มีบัญชี{" "}
        <Link href={withNext("/signup", next)} className="text-link">
          สมัครด้วย username
        </Link>
      </p>
      <p className="center soft">
        อ่าน{" "}
        <Link href="/privacy" className="text-link">
          นโยบายความเป็นส่วนตัว
        </Link>{" "}
        ก่อนสมัคร
      </p>
    </AccountPage>
  );
}
