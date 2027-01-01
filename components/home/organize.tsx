import Image from "next/image";
import Link from "next/link";
import { Reveal } from "./reveal";
import "./organize.css";

/** The end of the home page: create a group, and the last links. */
export function Organize() {
  return (
    <section className="organize">
      <div className="wrap">
        <Reveal>
          <h2>
            จัดก๊วน<span>ของคุณ</span>กับ BOS
          </h2>
          <p>กำหนดช่วงเวลา จำนวนคน และเปิดรับสมาชิกได้ในที่เดียว</p>
          <Link href="/groups/new" prefetch={false} className="button">
            สร้างก๊วน
          </Link>
        </Reveal>
        <nav aria-label="ลิงก์ท้ายหน้า">
          <span className="brand">
            <Image src="/panda-face.svg" alt="" width={42} height={33} unoptimized />
            BOS
          </span>
          <Link href="/courts">ค้นหาสนาม</Link>
          <Link href="/groups">ดูก๊วน</Link>
          <Link href="/privacy">นโยบายความเป็นส่วนตัว</Link>
        </nav>
      </div>
    </section>
  );
}
