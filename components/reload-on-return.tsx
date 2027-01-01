"use client";

import { useEffect } from "react";

/**
 * For pages that need login. Some browsers bring back an old copy of a page when "back" is pressed,
 * even after logging out. This asks the server again.
 */
export function ReloadOnReturn() {
  useEffect(() => {
    const check = (event: PageTransitionEvent) => event.persisted && window.location.reload();
    window.addEventListener("pageshow", check);
    return () => window.removeEventListener("pageshow", check);
  }, []);
  return null;
}
