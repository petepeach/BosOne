"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { locate, type Answer, type Here } from "@/lib/near";
import { Icon } from "./icons";
import { useEarlyPress } from "./use-early-press";

type State = { finding: boolean; here: Here | null; problem: string | null };
const START: State = { finding: false, here: null, problem: null };

/** Finds the person. The position lives only in this page's memory and is gone when the page closes. */
export function useNear() {
  const [state, setState] = useState(START);
  const turn = useRef(0);

  /** Gives null when the person did something else in the meantime. */
  const find = useCallback(async (): Promise<Answer | null> => {
    const mine = ++turn.current;
    setState((old) => ({ ...old, finding: true, problem: null }));
    const answer = await locate();
    if (mine !== turn.current) return null;
    setState((old) => ({ finding: false, here: old.here, problem: null, ...answer }));
    return answer;
  }, []);

  const stop = useCallback(() => {
    turn.current++;
    setState(START);
  }, []);

  useEffect(() => () => void turn.current++, []); // the page closed: ignore a late answer
  return { ...state, find, stop };
}

const Shared = createContext<ReturnType<typeof useNear> | null>(null);

/** Lets the button at the top of the home page and the courts further down share one search. */
export function NearProvider({ children }: { children: ReactNode }) {
  return <Shared value={useNear()}>{children}</Shared>;
}

export function useSharedNear() {
  const near = useContext(Shared);
  if (!near) throw new Error("useSharedNear needs a NearProvider around it");
  return near;
}

type ButtonProps = { label: string; finding: boolean; primary?: boolean; onPress: () => void };

export function NearButton({ label, finding, primary, onPress }: ButtonProps) {
  const early = useEarlyPress();
  return (
    <button
      {...early}
      type="button"
      className={`button near-button${primary ? " primary" : ""}`}
      aria-disabled={finding}
      onClick={() => !finding && onPress()}
    >
      <Icon name="near" />
      <span>
        {finding ? (
          <>
            <span className="keep">กำลังหา</span>
            <span className="keep">ตำแหน่ง</span>
          </>
        ) : (
          label
        )}
      </span>
    </button>
  );
}

/** A yellow box. Put it inside an element with role="status", so screen readers read it out. */
export function Notice({ text }: { text: string | null }) {
  return (
    text && (
      <p className="notice">
        <Icon name="warn" />
        <span>{text}</span>
      </p>
    )
  );
}
