import { useEffect, useRef } from "react";
import "@/lib/early-press";
import { useReady } from "./use-ready";

/** For a button that should also work when it is pressed before the page is ready: `<button {...useEarlyPress()}>`. */
export function useEarlyPress() {
  const button = useRef<HTMLButtonElement>(null);
  const ready = useReady();

  useEffect(() => {
    // A moment later, because React itself may just be handling this press. Then `onClickCapture` has forgotten it.
    const later = setTimeout(() => {
      if (window.earlyPress && window.earlyPress === button.current) button.current.click();
    });
    return () => clearTimeout(later);
  }, []);

  return {
    ref: button,
    "data-early": ready ? undefined : "",
    onClickCapture: () => void (window.earlyPress = undefined),
  };
}
