"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";

type Props = {
  name: string;
  /** The map to show inside this page */
  embed: string;
  /** The same place on the Google Maps site or app */
  link: string;
};

/** The button that opens Google Maps in a window on this page. The map loads only while the window is open. */
export function MapWindow({ name, embed, link }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const map = useRef<HTMLIFrameElement>(null);
  const overMap = useRef(false);
  const [open, setOpen] = useState(false);

  // After a press on the map the keyboard belongs to Google's page, and Escape would no longer close the window.
  // This takes it back after a mouse press. Someone who reaches the map with the Tab key keeps its own keys.
  useEffect(() => {
    if (!open) return;
    const takeBack = () =>
      setTimeout(() => {
        if (overMap.current && map.current && document.activeElement === map.current) dialog.current?.focus();
      });
    window.addEventListener("blur", takeBack);
    return () => window.removeEventListener("blur", takeBack);
  }, [open]);

  const close = () => dialog.current?.close();

  return (
    <>
      <button
        type="button"
        className="button"
        aria-haspopup="dialog"
        onClick={(event) => {
          event.currentTarget.focus(); // Safari does not do this on a press, and closing the window returns to it
          overMap.current = false;
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <Icon name="map" />
        เปิดแผนที่
      </button>

      {/* A press on the dark area around the window lands on the dialog itself. */}
      <dialog
        ref={dialog}
        className="picker map-window"
        aria-labelledby="map-title"
        tabIndex={-1}
        onClose={() => setOpen(false)}
        onClick={(event) => event.target === event.currentTarget && close()}
      >
        <div className="picker-head">
          <div>
            <h2 id="map-title">แผนที่ {name}</h2>
            <button type="button" className="round" aria-label="ปิด" onClick={close}>
              <Icon name="close" />
            </button>
          </div>
        </div>
        <div className="map-frame">
          <p>กำลังโหลดแผนที่</p>
          {open && (
            <iframe
              ref={map}
              src={embed}
              title={`Google Maps: ${name}`}
              allowFullScreen
              // Google checks which site uses the key, so it gets our address, but not which page is open.
              referrerPolicy="strict-origin-when-cross-origin"
              onPointerEnter={(event) => (overMap.current = event.pointerType === "mouse")}
              onPointerLeave={() => (overMap.current = false)}
            />
          )}
        </div>
        <div className="map-foot">
          <a href={link} target="_blank" rel="noopener noreferrer" className="button">
            เปิดใน Google Maps<span className="sr-only"> (เปิดแท็บใหม่)</span>
          </a>
        </div>
      </dialog>
    </>
  );
}
