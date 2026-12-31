import Link from "next/link";
import { MessagePage } from "./message-page";

type Props =
  | { reason: "not-found" | "no-permission" }
  /** Someone else's group: they may still read its details page. */
  | { reason: "organizer-only"; groupHref: string };

/** Says why a page cannot be opened. It must never show anything from that page. */
export function CannotOpen(props: Props) {
  if (props.reason === "organizer-only") {
    return (
      <MessagePage
        title={
          <>
            <span className="keep">เฉพาะคนจัดก๊วน</span>
            <span className="keep">และผู้ดูแลระบบ</span>
            <span className="keep">ที่เปิดหน้านี้ได้</span>
          </>
        }
      >
        <Link href={props.groupHref} className="button primary">
          ดูรายละเอียดก๊วน
        </Link>
        <Link href="/" className="button">
          กลับหน้าแรก
        </Link>
      </MessagePage>
    );
  }

  const missing = props.reason === "not-found";
  return (
    <MessagePage
      title={missing ? "ไม่พบหน้านี้" : "คุณไม่มีสิทธิ์เปิดหน้านี้"}
      detail={missing ? "ลิงก์อาจผิด หรือหน้านี้ไม่มีแล้ว" : undefined}
    >
      <Link href="/" className="button primary">
        กลับหน้าแรก
      </Link>
    </MessagePage>
  );
}
