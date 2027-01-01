"use client";

import Link from "next/link";
import { useEffect } from "react";
import { NearButton, Notice, useSharedNear } from "@/components/near";
import type { Court } from "@/lib/courts";
import { isAllowed, nearest, noticeFor, STRAIGHT_LINE } from "@/lib/near";
import { CourtPanels } from "./court-panels";
import { COURTS_TITLE_ID, focusCourtsTitle } from "./courts-section";

type Props = { recommended: Court[]; /** Every court that has a position */ located: Court[] };

/** Recommended courts, or the five nearest ones once the position is known. */
export function HomeCourts({ recommended, located }: Props) {
  const { here, problem, finding, find } = useSharedNear();
  const found = here ? nearest(located, here).slice(0, 5) : [];
  const near = found.length > 0;

  // Someone who allowed it before sees the nearest courts at once. Anyone else is not asked.
  useEffect(() => {
    let open = true;
    isAllowed().then((allowed) => {
      if (allowed && open) find();
    });
    return () => {
      open = false;
    };
  }, [find]);

  return (
    <>
      <div className="wrap recommended-head">
        <div>
          <h2 id={COURTS_TITLE_ID} tabIndex={-1}>
            {near ? "สนามใกล้คุณ" : "สนามแนะนำในกรุงเทพฯ"}
          </h2>
          <p>{near ? STRAIGHT_LINE : "เปิดตำแหน่งเพื่อดูสนามที่ใกล้คุณที่สุด"}</p>
        </div>
        <div className="recommended-buttons">
          {!near && (
            <NearButton label="ใช้ตำแหน่ง" finding={finding} onPress={async () => (await find()) && focusCourtsTitle()} />
          )}
          <Link href="/courts" className="button">
            ดูสนามทั้งหมด
          </Link>
        </div>
      </div>
      <div className="wrap" role="status">
        <Notice text={noticeFor(found, here, problem)} />
      </div>
      <CourtPanels key={String(near)} courts={near ? found : recommended} />
      <p className="wrap picture-note">ภาพวาดประกอบ ไม่ใช่ภาพสนามจริง</p>
    </>
  );
}
