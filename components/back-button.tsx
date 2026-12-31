"use client";

import { useRouter } from "next/navigation";

import { Icon } from "./icons";

/** Goes to the page before this one, or to `fallback` when this page was opened directly. */
export function BackButton({ fallback, plain = false }: { fallback: string; plain?: boolean }) {
  const router = useRouter();
  const goBack = () => {
    // The browser keeps the referrer of the first page only, so also look at how far we moved.
    const inside = document.referrer.startsWith(window.location.origin) || window.history.length > 2;
    if (inside) router.back();
    else router.push(fallback);
  };
  return (
    <button type="button" className={plain ? "button" : "back glass"} onClick={goBack}>
      {!plain && <Icon name="back" />}
      <span>กลับ</span>
    </button>
  );
}
