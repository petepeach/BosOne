"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const never = () => () => {};

/** Copies the address of a group's page. When the browser refuses, it shows the address, ready to copy by hand. */
export function CopyLink({ groupId }: { groupId: string }) {
  // Presses before the page's script runs would be lost
  const ready = useSyncExternalStore(never, () => true, () => false);
  const [copied, setCopied] = useState(0); // counts, so a second press starts the 3 seconds again
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const address = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(0), 3000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    // Made here and not taken from the address bar, which may have more in it
    const link = `${window.location.origin}/groups/${groupId}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied((count) => count + 1);
    } catch {
      setCopied(0);
      button.current!.focus(); // Safari does not do this on a press, and closing the window returns to it
      address.current!.value = link;
      dialog.current!.showModal();
      address.current!.focus();
      address.current!.select();
    }
  };

  return (
    <>
      <button ref={button} type="button" className="button copy-link" disabled={!ready} onClick={copy}>
        คัดลอกลิงก์ก๊วน
      </button>
      <div role="status">{copied > 0 && <p className="short-message">คัดลอกลิงก์แล้ว</p>}</div>
      {/* A press on the dark area around the window lands on the dialog itself. */}
      <dialog
        ref={dialog}
        className="confirm"
        aria-labelledby="copy-title"
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      >
        <div>
          <h2 id="copy-title">คัดลอกให้ไม่ได้</h2>
          <div className="field">
            <label htmlFor="copy-address">เลือกลิงก์นี้แล้วคัดลอกเอง</label>
            <input ref={address} id="copy-address" readOnly onFocus={(event) => event.currentTarget.select()} />
          </div>
          <button type="button" className="button" onClick={() => dialog.current?.close()}>
            ปิด
          </button>
        </div>
      </dialog>
    </>
  );
}
