"use client";

import { unstable_isUnrecognizedActionError } from "next/navigation";
import { useEffect } from "react";
import { LOAD_AGAIN, SITE_UPDATED } from "@/lib/messages";
import { Note } from "./account-page";

// Everything that calls a server action uses these three together, because a page can stay open while the site is updated.

/** What to say when calling a server action threw an error. `failed` is for every other reason. */
export const whyFailed = (error: unknown, failed: string) =>
  unstable_isUnrecognizedActionError(error) ? SITE_UPDATED : failed;

/** The message, with a button to load the page again when that is what helps. Nothing is sent again by itself. */
export function FailedNote({ children }: { children: string }) {
  if (children !== SITE_UPDATED) return <Note>{children}</Note>;
  return (
    <Note>
      {children}
      <button type="button" className="button" onClick={() => window.location.reload()}>
        {LOAD_AGAIN}
      </button>
    </Note>
  );
}

/** Calls `save` when the page is loaded again after that message, with our button or the browser's own. Give what it gets to `keep`. Never save a password. */
export function useKeepOnReload(message: string | undefined, save: (use: { reload: true }) => void) {
  useEffect(() => {
    if (message !== SITE_UPDATED) return;
    const leave = () => save({ reload: true });
    window.addEventListener("pagehide", leave);
    return () => window.removeEventListener("pagehide", leave);
  });
}
