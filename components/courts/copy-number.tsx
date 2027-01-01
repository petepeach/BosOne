"use client";

import { useEffect, useState } from "react";

/** Copies the phone number. When the browser refuses, it selects the number on the page, ready to copy by hand. */
export function CopyNumber({ phone, numberId }: { phone: string; numberId: string }) {
  const [copied, setCopied] = useState(0); // counts, so a second press starts the 3 seconds again

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(0), 3000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopied((count) => count + 1);
    } catch {
      setCopied(0);
      const number = document.getElementById(numberId);
      if (number) window.getSelection()?.selectAllChildren(number);
    }
  };

  return (
    <>
      <button type="button" className="button computer-only" onClick={copy}>
        คัดลอกเบอร์
      </button>
      <div role="status">{copied > 0 && <p className="short-message">คัดลอกเบอร์แล้ว</p>}</div>
    </>
  );
}
