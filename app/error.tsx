"use client";

import { useTransition } from "react";
import { MessagePage } from "@/components/message-page";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const [pending, startTransition] = useTransition();
  return (
    <div role="alert">
      <MessagePage title="โหลดข้อมูลไม่สำเร็จ">
        <button
          type="button"
          className="button primary"
          aria-disabled={pending}
          onClick={() => !pending && startTransition(() => retry())}
        >
          ลองอีกครั้ง
        </button>
      </MessagePage>
    </div>
  );
}
