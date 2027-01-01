import { connection } from "next/server";
import { TryAgain } from "@/components/try-again";
import { getCourts } from "@/lib/court-data";
import { recommend, type Court } from "@/lib/courts";
import { COURTS_ID } from "./courts-section";
import { HomeCourts } from "./home-courts";

/** Five courts. When they cannot be loaded, the rest of the home page still works. */
export async function Recommended() {
  await connection(); // read the courts on every visit, not when the app is built
  let courts: Court[] | null = null;
  try {
    courts = await getCourts();
  } catch (error) {
    console.error(error);
  }
  if (courts?.length === 0) return null;

  return (
    <section id={COURTS_ID} className="recommended">
      {courts ? (
        <HomeCourts recommended={recommend(courts)} located={courts.filter((court) => court.latitude !== null)} />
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
    <section id={COURTS_ID} className="recommended">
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
