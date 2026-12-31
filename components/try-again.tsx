"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** Loads the data of this page again, for a part that failed on its own. */
export function TryAgain() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      className="button primary"
      aria-disabled={pending}
      onClick={() => !pending && startTransition(() => router.refresh())}
    >
      ลองอีกครั้ง
    </button>
  );
}
