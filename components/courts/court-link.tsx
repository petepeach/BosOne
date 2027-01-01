"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "@/components/icons";

/** The court page last opened from a link in this app. Empty again when the browser loads a page anew. */
let openedFromHere = "";

/**
 * A link to one court. Not fetched ahead: a list can hold hundreds of links, and that many requests got in the way of
 * the Back button. The grey boxes still show as soon as the server answers.
 */
export function CourtLink({ id, className, children }: { id: number; className?: string; children: ReactNode }) {
  const href = `/courts/${id}`;
  return (
    <Link href={href} prefetch={false} className={className} onClick={() => (openedFromHere = href)}>
      {children}
    </Link>
  );
}

/** Goes back to the page the person came from, with its district. After a direct link that is not in this app, so it opens the list. */
export function BackLink() {
  const router = useRouter();
  return (
    <Link
      href="/courts"
      className="button court-back"
      onClick={(event) => {
        if (openedFromHere !== window.location.pathname || event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        router.back();
      }}
    >
      <Icon name="back" />
      กลับ
    </Link>
  );
}
