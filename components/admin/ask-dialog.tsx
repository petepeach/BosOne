"use client";

import { useEffect, useRef } from "react";

type Props = {
  question: string;
  detail?: string;
  yes: string;
  no: string;
  onYes: () => void;
  /** Also when it is closed with Escape or a press beside it. */
  onNo: () => void;
};

/** One question in a window over the page. Show it only while it is asked: it opens by itself. */
export function AskDialog({ question, detail, yes, no, onYes, onNo }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const agreed = useRef(false);
  useEffect(() => dialog.current!.showModal(), []);
  // Closing first gives the focus back to where it was. Then the page hears the answer.
  const close = (answer: boolean) => {
    agreed.current = answer;
    dialog.current!.close();
  };
  return (
    <dialog
      ref={dialog}
      className="ask"
      aria-labelledby="ask-question"
      aria-describedby={detail ? "ask-detail" : undefined}
      onClose={() => (agreed.current ? onYes() : onNo())}
      onClick={(event) => event.target === event.currentTarget && close(false)}
    >
      <div>
        <h2 id="ask-question">{question}</h2>
        {detail && <p id="ask-detail">{detail}</p>}
        <div className="ask-answers">
          <button type="button" className="button" onClick={() => close(false)}>
            {no}
          </button>
          <button type="button" className="button primary" onClick={() => close(true)}>
            {yes}
          </button>
        </div>
      </div>
    </dialog>
  );
}
