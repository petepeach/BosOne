import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { runDemo, type DemoParams } from "@/lib/demo";
import { formatThaiDate, formatThaiTime } from "@/lib/thai-date";

export const metadata: Metadata = { title: "ค้นหาสนาม" };

// Temporary: the real court list comes in its own ticket.
export default async function CourtsPage({ searchParams }: { searchParams: Promise<DemoParams> }) {
  await runDemo(await searchParams);
  const now = new Date();
  return (
    <>
      <PageHeader>
        <h1>ค้นหาสนาม</h1>
      </PageHeader>
      <div className="wrap content">
        <section className="card">
          <h2>หน้าชั่วคราว</h2>
          <p>รายการสนามกำลังจะมา</p>
          <p className="soft">
            โหลดเมื่อ {formatThaiDate(now)} เวลา {formatThaiTime(now)} น.
          </p>
        </section>
      </div>
    </>
  );
}
