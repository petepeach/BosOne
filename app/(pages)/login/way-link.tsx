"use client";

import type { ReactNode } from "react";
import { forgetDrafts } from "@/lib/signup-draft";

/**
 * A button that leaves for LINE, Google or Facebook. Not a <Link>: that would leave before anyone presses it.
 * No form of ours sees this login end, so what was typed to sign up is forgotten here, before the next person can see it.
 */
export function WayLink({ href, className, children }: { href: string; className: string; children: ReactNode }) {
  return (
    <a href={href} className={className} onClick={forgetDrafts}>
      {children}
    </a>
  );
}
