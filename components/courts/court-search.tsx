"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useRef, useSyncExternalStore } from "react";
import { PageHeader } from "@/components/page-header";
import { countByDistrict, type Court } from "@/lib/courts";
import { isDistrict } from "@/lib/districts";
import { CourtCard } from "./court-card";
import { DistrictPicker } from "./district-picker";

function onBackOrForward(changed: () => void) {
  window.addEventListener("popstate", changed);
  return () => window.removeEventListener("popstate", changed);
}

/**
 * The district in the address. In Safari, useSearchParams alone can miss the second of two quick Back presses,
 * and the list would then show another district than the address. So this reads the address itself.
 */
function useAskedDistrict() {
  const fromRouter = useSearchParams().get("district");
  return useSyncExternalStore(
    onBackOrForward,
    // While a link from another page opens this one, the address is still the old one.
    () => (window.location.pathname === "/courts" ? new URLSearchParams(window.location.search).get("district") : fromRouter),
    () => fromRouter,
  );
}

/** The court list. The chosen district is in the address, so links and the Back button work. */
export function CourtSearch({ courts }: { courts: Court[] }) {
  const asked = useAskedDistrict();
  const district = isDistrict(asked) ? asked : "";
  const shown = district ? courts.filter((court) => court.district === district) : courts;
  const result = useRef<HTMLDivElement>(null);

  const choose = (name: string) => {
    if (name !== district) {
      window.history.pushState(null, "", name ? `/courts?district=${encodeURIComponent(name)}` : "/courts");
    }
    result.current?.focus({ preventScroll: true });
  };

  let title = `พบ ${shown.length} สนามใน${district ? `เขต${district}` : "กรุงเทพฯ"}`;
  if (courts.length === 0) title = "ยังไม่มีสนาม";
  else if (shown.length === 0) title = "ยังไม่มีสนามในเขตนี้ ลองเลือกเขตอื่น";

  return (
    <>
      <PageHeader>
        <h1>ค้นหาสนาม</h1>
        <div className="search-row">
          <DistrictPicker
            district={district}
            counts={countByDistrict(courts)}
            total={courts.length}
            onChoose={choose}
          />
        </div>
      </PageHeader>
      <div className={`wrap content${shown.length ? "" : " nothing"}`}>
        {shown.length === 0 && <Image src="/panda.svg" alt="" width={230} height={185} unoptimized loading="eager" />}
        <div ref={result} tabIndex={-1} className="result-title" role="status">
          <h2>{title}</h2>
        </div>
        {shown.length > 0 && (
          <>
            <ul className="courts">
              {shown.map((court) => (
                <CourtCard key={court.id} court={court} />
              ))}
            </ul>
            <p className="picture-note">ภาพวาดประกอบ ไม่ใช่ภาพสนามจริง</p>
          </>
        )}
        {shown.length === 0 && courts.length > 0 && (
          <button type="button" className="button primary" onClick={() => choose("")}>
            ดูทุกเขต
          </button>
        )}
      </div>
    </>
  );
}
