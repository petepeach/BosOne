import Image from "next/image";
import Link from "next/link";
import { MENU } from "@/lib/menu";
import { Reveal } from "./reveal";

const SERVICES = [
  { picture: "find", title: "หาสนาม", text: "ดูที่อยู่ เวลาเปิด และราคา แล้วโทรจองกับสนามโดยตรง", href: "/courts" },
  { picture: "join", title: "เข้าก๊วน", text: "ลงชื่อเฉพาะช่วงเวลาที่คุณสะดวก", href: "/groups" },
  {
    picture: "organize",
    title: "จัดก๊วน",
    text: "กำหนดจำนวนคนในแต่ละช่วงเวลา ตามจำนวนคอร์ทที่จองได้",
    href: "/groups/new",
  },
  { picture: "mine", title: "ก๊วนของฉัน", text: "รวมก๊วนที่ลงชื่อไว้และก๊วนที่คุณจัดไว้ที่เดียว", href: "/my-groups" },
];

// A box becomes a link when its page is marked ready in lib/menu.ts. /groups/new follows /groups.
const isReady = (href: string) => MENU.some((item) => item.ready && (href === item.href || href.startsWith(`${item.href}/`)));

export function Services() {
  return (
    <section className="services wrap">
      <Reveal>
        <h2>บริการของ BOS</h2>
        <div className="service-grid">
          {SERVICES.map(({ picture, title, text, href }) => {
            const content = (
              <>
                <i />
                <Image src={`/services/${picture}.svg`} alt="" width={150} height={150} unoptimized />
                <h3>{title}</h3>
                <p>{text}</p>
              </>
            );
            return isReady(href) ? (
              <Link key={href} href={href} className="service">
                {content}
              </Link>
            ) : (
              <div key={href} className="service">
                {content}
              </div>
            );
          })}
        </div>
      </Reveal>
    </section>
  );
}
