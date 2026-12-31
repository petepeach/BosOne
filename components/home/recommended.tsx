import Link from "next/link";
import { connection } from "next/server";
import { TryAgain } from "@/components/try-again";
import { getCourts } from "@/lib/court-data";
import { recommend, type Court } from "@/lib/courts";
import { CourtPanels } from "./court-panels";

/** Recommended courts. When they cannot be loaded, the rest of the home page still works. */
export async function Recommended() {
  await connection(); // read the courts on every visit, not when the app is built
  let courts: Court[] | null = null;
  try {
    courts = recommend(await getCourts());
  } catch (error) {
    console.error(error);
  }
  if (courts?.length === 0) return null;

  return (
    <section className="recommended">
      {courts ? (
        <>
          <div className="wrap recommended-head">
            <h2>สนามแนะนำในกรุงเทพฯ</h2>
            <Link href="/courts" className="button">
              ดูสนามทั้งหมด
            </Link>
          </div>
          <CourtPanels courts={courts} />
          <p className="wrap picture-note">ภาพวาดประกอบ ไม่ใช่ภาพสนามจริง</p>
        </>
      ) : (
        <div className="wrap recommended-failed" role="alert">
          <h2>โหลดข้อมูลไม่สำเร็จ</h2>
          <TryAgain />
        </div>
      )}
    </section>
  );
}

export function RecommendedLoading() {
  return (
    <section className="recommended">
      <p role="status" className="sr-only">
        กำลังโหลด
      </p>
      <div className="wrap" aria-hidden="true" data-testid="skeleton">
        <div className="bone bone-heading" />
        <div className="bone bone-panels" />
      </div>
    </section>
  );
}
