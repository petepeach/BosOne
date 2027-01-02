"use client";

import { useSyncExternalStore, type RefObject } from "react";
import { flushSync } from "react-dom";
import { shownIn, STEP } from "@/lib/shown";
import { useEarlyPress } from "./use-early-press";

const listeners = new Set<() => void>();

function onChange(changed: () => void) {
  listeners.add(changed);
  window.addEventListener("popstate", changed);
  return () => {
    listeners.delete(changed);
    window.removeEventListener("popstate", changed);
  };
}

/** How many of a list to show. One list for each page: the number belongs to the address that is open. */
export const useShown = () =>
  useSyncExternalStore(
    onChange,
    () => shownIn(window.history.state),
    () => STEP,
  );

function setShown(shown: number) {
  window.history.replaceState({ ...window.history.state, shown }, "");
  listeners.forEach((changed) => changed());
}

/** Back to the first ten, for a list that is sorted or chosen anew. */
export const showFirst = () => setShown(STEP);

type Props = { shown: number; total: number; /** What is counted, such as "สนาม" */ unit: string; list: RefObject<HTMLUListElement | null> };

/**
 * The button below a list that shows ten more. Each item of the list needs a link. The first new one gets the focus,
 * so a keyboard goes on from there, also when the button is gone.
 */
export function ShowMore({ shown, total, unit, list }: Props) {
  const more = (byKeyboard: boolean) => {
    flushSync(() => setShown(shown + STEP));
    // A press with a finger or mouse must not move the page. With a keyboard the focus has to be in sight.
    list.current?.children[shown]?.querySelector("a")?.focus({ preventScroll: !byKeyboard });
  };
  if (total <= STEP) return null;
  return (
    <div className="show-more">
      {shown < total && <MoreButton unit={unit} onPress={more} />}
      <p className="sr-only" role="status">
        {shown > STEP && `แสดง ${Math.min(shown, total)} จาก ${total} ${unit}`}
      </p>
    </div>
  );
}

function MoreButton({ unit, onPress }: { unit: string; onPress: (byKeyboard: boolean) => void }) {
  const early = useEarlyPress();
  return (
    <button {...early} type="button" className="button" onClick={(event) => onPress(event.detail === 0)}>
      ดูเพิ่มอีก {STEP} {unit}
    </button>
  );
}
