import { createTransport } from "nodemailer";
import { setting } from "./supabase";

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

type Mail = { subject: string; lines: string[]; button: string; href: string };

export const confirmMail = (username: string, href: string): Mail => ({
  subject: "ยืนยันอีเมลของคุณกับ BOS",
  lines: [
    `มีการสมัคร BOS ด้วย username "${username}" และอีเมลนี้`,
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

export async function sendMail(to: string, { subject, lines, button, href }: Mail) {
  const transport = createTransport(setting("SMTP_URL"), { from: setting("MAIL_FROM") });
  await transport.sendMail({
    to: { name: "", address: to },
    subject,
    text: [...lines, `${button}: ${href}`].join("\n\n"),
    html: `<div lang="th" style="font:16px/1.65 sans-serif;color:#1d3557;max-width:480px">
<p style="font-size:22px;font-weight:600">BOS</p>
${lines.map((line) => `<p>${escape(line)}</p>`).join("\n")}
<p><a href="${escape(href)}" style="display:inline-block;padding:14px 26px;border-radius:99px;background:#1f55a5;color:#fff;font-weight:600;text-decoration:none">${button}</a></p>
</div>`,
  });
}
