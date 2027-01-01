import { Note } from "@/components/account-page";

/** The same words for every address, so they tell nothing about who has an account. */
export const ResetSent = () => (
  <Note good>
    ถ้าอีเมลนี้มีบัญชีแบบ username เราส่งลิงก์ให้แล้ว ถ้าเคยใช้ LINE, Google หรือ Facebook ให้กลับไป login ด้วยวิธีนั้น
  </Note>
);
