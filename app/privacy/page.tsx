import type { Metadata } from "next";
import { Note } from "@/components/account-page";
import { BackButton } from "@/components/back-button";
import { formatThaiDate } from "@/lib/thai-date";

export const metadata: Metadata = { title: "นโยบายความเป็นส่วนตัว" };

// Sample text. The real policy comes in its own ticket, after a legal review.
const UPDATED = "2026-12-29T00:00:00+07:00";
const POLICY = [
  ["ข้อมูลที่เราเก็บ", "ชื่อที่แสดง username อีเมล และก๊วนที่คุณลงชื่อ"],
  ["ข้อมูลที่เราไม่เก็บ", 'ตำแหน่งของคุณตอนกด "ใกล้ฉัน"'],
  ["ใครเห็นชื่อและช่องทางติดต่อ", "คนที่อยู่ในก๊วนเดียวกัน คนอื่นเห็นแค่จำนวนคน"],
  ["ผู้ดูแลระบบของ BOS", "เห็นชื่อที่แสดงและช่องทางติดต่อในทุกก๊วน และแก้รายชื่อหรือข้อมูลก๊วนได้"],
  ["วิธีลบข้อมูล", "ไปที่ บัญชี แล้วกด ลบบัญชี"],
  ["ติดต่อเรา", "privacy@example.com"],
];

export default function PrivacyPage() {
  return (
    <>
      <div className="privacy-header">
        <div className="wrap">
          <BackButton fallback="/" />
          <div>
            <h1>นโยบายความเป็นส่วนตัว</h1>
            <p>ปรับปรุงล่าสุด {formatThaiDate(UPDATED)}</p>
          </div>
        </div>
      </div>
      <div className="wrap">
        <div className="content privacy">
          <Note plain>ข้อความในหน้านี้เป็นตัวอย่าง ของจริงต้องให้ผู้รู้กฎหมายตรวจก่อน</Note>
          <div className="card">
            {POLICY.map(([title, text]) => (
              <section key={title}>
                <h2>{title}</h2>
                <p>{text}</p>
              </section>
            ))}
          </div>
          <BackButton fallback="/" plain />
        </div>
      </div>
    </>
  );
}
