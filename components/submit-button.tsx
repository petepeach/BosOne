"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * The button of a form that our script sends. Until the script is ready the browser would send the form by itself,
 * so the button, and Enter in a field, wait for it. Such a form also needs method="post":
 * then the browser can never put a password in the address.
 */
export function SubmitButton({
  children,
  busy,
  pending,
  className = "button primary",
}: {
  children: string;
  /** What the button says while the form is being sent. */
  busy: string;
  pending: boolean;
  className?: string;
}) {
  const ready = useSyncExternalStore(never, () => true, () => false);
  return (
    <button className={className} disabled={!ready} aria-disabled={pending}>
      {pending ? busy : children}
    </button>
  );
}
