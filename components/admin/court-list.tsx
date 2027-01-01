"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { FailedNote, useKeepOnReload, whyFailed } from "@/components/failed-note";
import { Icon } from "@/components/icons";
import { ADMIN_COURTS, searchByName, type AdminCourt } from "@/lib/admin-courts";
import { keep, takeKept } from "@/lib/kept-form";
import { SITE_UPDATED } from "@/lib/messages";
import { formatThaiDate } from "@/lib/thai-date";
import { AskDialog } from "./ask-dialog";

type Props = {
  courts: AdminCourt[];
  setHidden: (id: number, hidden: boolean) => Promise<{ next?: string; failed?: boolean }>;
};

const SEARCH = { name: "court-search" };

/** Every court with its state, searched by name. Hiding asks first, showing again does not. */
export function CourtList({ courts, setHidden }: Props) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [asking, setAsking] = useState<AdminCourt>();
  const [changing, setChanging] = useState<number>();
  const [failed, setFailed] = useState<{ id: number; message: string }>();
  const [news, setNews] = useState("");
  const [pending, startTransition] = useTransition();
  const found = searchByName(courts, text);

  // After the first render, because the server cannot know it
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setText((now) => now || (takeKept<string>(SEARCH) ?? "")), []);
  useKeepOnReload(failed?.message, (use) => keep(SEARCH, text, use));

  const change = (court: AdminCourt, hidden: boolean) => {
    if (pending) return;
    setChanging(court.id);
    setFailed(undefined);
    setNews("");
    startTransition(async () => {
      const sorry = `${hidden ? "ซ่อน" : "แสดง"}สนามไม่สำเร็จ ลองอีกครั้ง`;
      const result: { next?: string; message?: string } = await setHidden(court.id, hidden).then(
        ({ next, failed }) => ({ next, message: failed ? sorry : undefined }),
        (error) => ({ message: whyFailed(error, sorry) }),
      );
      startTransition(() => {
        if (result.next) router.push(result.next);
        else if (result.message) setFailed({ id: court.id, message: result.message });
        else setNews(hidden ? "ซ่อนสนามแล้ว" : "แสดงสนามแล้ว");
      });
    });
  };

  if (courts.length === 0) {
    return (
      <div className="wrap content nobody">
        <Image src="/panda.svg" alt="" width={230} height={185} unoptimized loading="eager" />
        <h2>ยังไม่มีสนาม</h2>
      </div>
    );
  }
  return (
    <div className="wrap content">
      <label className="admin-search">
        <Icon name="search" />
        <input
          type="text"
          value={text}
          placeholder="ค้นหาชื่อสนาม"
          aria-label="ค้นหาชื่อสนาม"
          autoComplete="off"
          enterKeyHint="search"
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <div role="status" className="admin-count">
        <h2>{found.length === 0 ? "ไม่พบสนามชื่อนี้" : `${text.trim() ? "พบ" : "ทั้งหมด"} ${found.length} สนาม`}</h2>
        {found.length > 0 && <span className="soft">ตรวจนานที่สุดก่อน</span>}
      </div>
      <p role="status" className="sr-only">
        {news}
      </p>
      {found.length > 0 && (
        <ul className="admin-courts">
          {found.map((court) => {
            const busy = pending && changing === court.id;
            const action = court.hidden ? "แสดงอีกครั้ง" : "ซ่อน";
            return (
              <li key={court.id}>
                <div className="admin-court-text">
                  <h3>{court.name}</h3>
                  <p className="soft">
                    ตรวจ {formatThaiDate(court.checkedOn)} · <span className="keep">เขต{court.district}</span>
                  </p>
                </div>
                <span className={court.hidden ? "state hidden" : "state"}>{court.hidden ? "ซ่อนอยู่" : "แสดงอยู่"}</span>
                <div className="admin-court-buttons">
                  <Link href={`${ADMIN_COURTS}/${court.id}`} className="button" aria-label={`แก้ไข ${court.name}`}>
                    แก้ไข
                  </Link>
                  <button
                    type="button"
                    className="button"
                    aria-disabled={pending}
                    aria-label={`${busy ? "กำลังบันทึก" : action} ${court.name}`}
                    onClick={(event) => {
                      if (pending) return;
                      event.currentTarget.focus(); // Safari does not do this on a press, and the question returns to it
                      if (court.hidden) change(court, false);
                      else setAsking(court);
                    }}
                  >
                    {busy ? "กำลังบันทึก" : action}
                  </button>
                </div>
                {failed?.id === court.id &&
                  (failed.message === SITE_UPDATED ? (
                    <FailedNote>{failed.message}</FailedNote>
                  ) : (
                    <p className="error" role="alert">
                      <Icon name="warn" />
                      <span>{failed.message}</span>
                    </p>
                  ))}
              </li>
            );
          })}
        </ul>
      )}
      {asking && (
        <AskDialog
          question={`ซ่อน${asking.name}?`}
          detail="คนอื่นจะไม่เห็นสนามนี้ และเลือกสร้างก๊วนใหม่ไม่ได้ แสดงอีกครั้งได้ทุกเมื่อ"
          yes="ซ่อนสนาม"
          no="ไม่ซ่อน"
          onYes={() => {
            setAsking(undefined);
            change(asking, true);
          }}
          onNo={() => setAsking(undefined)}
        />
      )}
    </div>
  );
}
