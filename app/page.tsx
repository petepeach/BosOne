import { DemoLinks } from "@/components/demo-links";
import { MessagePage } from "@/components/message-page";

// Temporary: the real home page comes in its own ticket.
export default function HomePage() {
  return (
    <MessagePage title="ค้นหาสนามแบดมินตัน" detail="หน้าชั่วคราว ใช้ลองเมนูและสถานะของหน้า">
      <DemoLinks />
    </MessagePage>
  );
}
