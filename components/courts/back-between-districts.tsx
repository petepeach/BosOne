"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { shownIn } from "@/lib/shown";

const LIST = "/courts";

/**
 * Back and Forward between two districts need nothing from the server: every court is already in the page. After a
 * reload Next.js asks for the page again all the same, and on a slow connection it can then open the whole page a
 * second time, which drops a district chosen in the meantime. So this answers such a press before Next.js does.
 *
 * It belongs in the layout: browsers call the listener that was added first, and only there ours is before the one
 * of Next.js.
 */
export function BackBetweenDistricts() {
  const pathname = usePathname();
  const open = useRef(pathname);
  useLayoutEffect(() => {
    open.current = pathname;
  }, [pathname]);

  useLayoutEffect(() => {
    const moved = (event: PopStateEvent) => {
      if (!event.state || open.current !== LIST || window.location.pathname !== LIST) return;
      event.stopImmediatePropagation();
      const shown = shownIn(event.state);
      // Without its old state, the entry gets the new address and Next.js keeps the page that is open. The first call
      // is the browser's own, the second the one of Next.js. How many courts were shown stays.
      History.prototype.replaceState.call(window.history, null, "");
      window.history.replaceState({ shown }, "", window.location.href);
      // For the list. Next.js does nothing when there is no state.
      window.dispatchEvent(new PopStateEvent("popstate"));
    };
    window.addEventListener("popstate", moved);
    return () => window.removeEventListener("popstate", moved);
  }, []);
  return null;
}
