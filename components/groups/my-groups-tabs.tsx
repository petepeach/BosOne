"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

const TABS = [
  { tab: "joined", label: "ที่ลงชื่อไว้", href: "/my-groups" },
  { tab: "organized", label: "ที่ฉันจัด", href: "/my-groups?tab=organized" },
] as const;

/** Both lists are in the page, so changing is instant. The address keeps the choice, for Back and for a reload. */
export function MyGroupsTabs(lists: Record<(typeof TABS)[number]["tab"], ReactNode>) {
  const current = useSearchParams().get("tab") === "organized" ? "organized" : "joined";
  return (
    <>
      <nav className="period-tabs" aria-label="ก๊วนของฉัน">
        {TABS.map(({ tab, label, href }) => (
          <Link
            key={tab}
            href={href}
            replace
            prefetch={false}
            aria-current={tab === current ? "page" : undefined}
            onNavigate={(event) => {
              event.preventDefault(); // nothing to ask the server for
              window.history.replaceState(null, "", href);
            }}
          >
            {label}
          </Link>
        ))}
      </nav>
      {lists[current]}
    </>
  );
}
