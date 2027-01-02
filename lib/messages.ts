// New sentences that can still change. They are only here, so changing one is one edit.

/** The page is from before the last update, so the server no longer knows what it asks for. */
export const SITE_UPDATED = "เว็บเพิ่งอัปเดต โหลดหน้าใหม่แล้วส่งอีกครั้ง";
export const LOAD_AGAIN = "โหลดหน้าใหม่";

/** After confirming an email */
export const accountUses = (username: string) =>
  `บัญชีของคุณใช้ username "${username}" เข้าสู่ระบบด้วยรหัสผ่านที่ตั้งไว้ตอนสมัครชื่อนี้`;
export const FORGOT = "ลืมรหัสผ่าน";
/** In the email to someone who signed up again before confirming */
export const signedUpBefore = (username: string) =>
  `อีเมลนี้เคยสมัครไว้แล้วด้วย username "${username}" ให้ใช้ username และรหัสผ่านเดิม ถ้าจำรหัสผ่านไม่ได้ ยืนยันอีเมลก่อน แล้วกด "${FORGOT}"`;
