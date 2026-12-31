"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { MessagePage } from "@/components/message-page";

export default function ErrorPage({ retry, reset }: { error: unknown; retry: () => void; reset: () => void }) {
  const [pending, startTransition] = useTransition();

  // Next.js clears this page only when the path changes. Clear it too when only the part after
  // "?" changes, or the person stays on the error although the new address works.
  const query = useSearchParams().toString();
  const [failedQuery] = useState(query);
  useEffect(() => {
    if (query !== failedQuery) reset();
  }, [query, failedQuery, reset]);

  // Pressing a link to the address that failed, such as its menu button, loads it again.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest<HTMLAnchorElement>("a[href]");
      if (link?.href === window.location.href) startTransition(() => retry());
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [retry]);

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
