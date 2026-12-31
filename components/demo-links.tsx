"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FAIL_MS } from "@/lib/demo";

/** Only on the temporary home page. See lib/demo.ts. */
export function DemoLinks() {
  const router = useRouter();
  return (
    <div className="actions">
      <Link href="/courts" className="button primary">
        ดูสนาม
      </Link>
      <Link href="/courts?demo=slow" className="button">
        ลองโหลดช้า
      </Link>
      <button
        type="button"
        className="button"
        onClick={() => router.push(`/courts?failUntil=${Date.now() + FAIL_MS}`)}
      >
        ลองโหลดไม่สำเร็จ
      </button>
      <Link href="/no-such-page" className="button" prefetch={false}>
        ลองลิงก์ผิด
      </Link>
    </div>
  );
}
