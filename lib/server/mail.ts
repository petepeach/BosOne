import { createTransport } from "nodemailer";
import { signedUpBefore } from "@/lib/messages";
import { setting } from "./supabase";

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

type Mail = { subject: string; lines: string[]; button: string; href: string };

/** `again`: for a sign up with an email that already waits for this. The first username and password stay. */
export const confirmMail = (username: string, href: string, again = false): Mail => ({
  subject: "ยืนยันอีเมลของคุณกับ BOS",
  lines: [
    again ? signedUpBefore(username) : `มีการสมัคร BOS ด้วย username "${username}" และอีเมลนี้`,
    "ถ้าเป็นคุณ กดปุ่มด้านล่างเพื่อยืนยันอีเมล ลิงก์ใช้ได้ 24 ชั่วโมง",
    "ถ้าไม่ใช่คุณ ไม่ต้องกดลิงก์นี้",
  ],
  button: "ยืนยันอีเมล",
  href,
});

/** For someone who signs up again with an email that already has an account. */
export const alreadyMail = (username: string | null, href: string): Mail => ({
  subject: "อีเมลนี้มีบัญชี BOS อยู่แล้ว",
  lines: [
    "มีคนสมัคร BOS ด้วยอีเมลนี้อีกครั้ง เราไม่ได้สร้างบัญชีใหม่",
    username ? `บัญชีเดิมของคุณใช้ username "${username}"` : "คุณเข้าสู่ระบบด้วยบัญชีเดิมได้เลย",
    "ถ้าไม่ใช่คุณ ไม่ต้องทำอะไร บัญชีของคุณไม่เปลี่ยน",
  ],
  button: "ไปหน้า login",
  href,
});

export const resetMail = (username: string, href: string): Mail => ({
  subject: "ตั้งรหัสผ่านใหม่ของ BOS",
  lines: [
    `มีการขอตั้งรหัสผ่านใหม่ของบัญชี BOS ที่ใช้ username "${username}"`,
    "ถ้าเป็นคุณ กดปุ่มด้านล่างเพื่อตั้งรหัสผ่านใหม่ ลิงก์ใช้ได้ 1 ชั่วโมง และใช้ได้ครั้งเดียว",
    "ถ้าไม่ใช่คุณ ไม่ต้องทำอะไร รหัสผ่านของคุณไม่เปลี่ยน",
  ],
  button: "ตั้งรหัสผ่านใหม่",
  href,
});

/** Our own mark for what went wrong at Resend, next to the codes of the mail server library. */
const refused = (status: number, name = "", message = "") =>
  Object.assign(new Error([name, message].filter(Boolean).join(": ")), { code: `RESEND_${status}`, reason: name });

/**
 * Through Resend we use its https address, because sending to its mail server failed on Cloudflare.
 * The password for that mail server is the same key. Every other mail server, like the one for tests, gets null.
 */
function resend() {
  const { hostname, password } = URL.parse(setting("SMTP_URL")) ?? {};
  if (hostname !== "smtp.resend.com") return null;
  const from = setting("MAIL_FROM");
  return async (method: "GET" | "POST", path: string, mail?: object) => {
    const answer = await fetch(`${process.env.RESEND_API_URL || "https://api.resend.com"}/${path}`, {
      method,
      // Resend refuses requests without a name, and Cloudflare does not add one.
      headers: { Authorization: `Bearer ${decodeURIComponent(password!)}`, "Content-Type": "application/json", "User-Agent": "BosOne" },
      body: mail && JSON.stringify({ from, ...mail }),
      signal: AbortSignal.timeout(15_000),
    });
    const body = await answer.json().catch(() => null);
    if (!answer.ok) throw refused(answer.status, body?.name, body?.message);
  };
}

const mailServer = () => createTransport(setting("SMTP_URL"), { from: setting("MAIL_FROM") });

/** Fails when emails cannot be sent now. Sends nothing. */
export async function checkMailServer() {
  const ask = resend();
  if (!ask) return void (await mailServer().verify());
  await ask("GET", "domains").catch((error) => {
    // A key that may only send cannot read this list. This answer says that the key itself is good.
    // With 403 the same name means that the key is switched off.
    if (error.code !== "RESEND_401" || error.reason !== "restricted_api_key") throw error;
  });
}

/** What went wrong, for the log: without email addresses, links or keys, which the message of a mail server can hold. */
export function mailProblem(error: unknown) {
  const { code, message, cause } = (error ?? {}) as { code?: unknown; message?: string; cause?: { code?: unknown } };
  const text = (message || "no reason given")
    .replace(/\S*:\/\/\S+/g, "(link)")
    .replace(/[^\s<>()]+@[^\s<>()]+/g, "(email)")
    .replace(/\bre_\w+/g, "(key)")
    .replace(/[\w+/=-]{30,}/g, "(hidden)")
    .replace(/\s+/g, " ")
    .slice(0, 300);
  return `${code || cause?.code || "unknown"}: ${text}`;
}

export async function sendMail(to: string, { subject, lines, button, href }: Mail) {
  const mail = {
    subject,
    text: [...lines, `${button}: ${href}`].join("\n\n"),
    html: `<div lang="th" style="font:16px/1.65 sans-serif;color:#1d3557;max-width:480px">
<p style="font-size:22px;font-weight:600">BOS</p>
${lines.map((line) => `<p>${escape(line)}</p>`).join("\n")}
<p><a href="${escape(href)}" style="display:inline-block;padding:14px 26px;border-radius:99px;background:#1f55a5;color:#fff;font-weight:600;text-decoration:none">${button}</a></p>
</div>`,
  };
  const ask = resend();
  if (ask) await ask("POST", "emails", { to: [to], ...mail });
  else await mailServer().sendMail({ to: { name: "", address: to }, ...mail });
}
