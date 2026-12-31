import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { CopyNumber } from "@/components/courts/copy-number";
import { BackLink } from "@/components/courts/court-link";
import { Icon } from "@/components/icons";
import { getCourt } from "@/lib/court-data";
import { callLink, courtId, fullAddress, mapLink, pictureOf } from "@/lib/courts";
import { formatThaiDate, NO_DATA } from "@/lib/thai-date";
import "./court.css";

// The same for every court on purpose. With the name in it, a link to a court would read the database as soon as it is
// on the screen, and a quick press on it would wait without showing the grey boxes.
export const metadata: Metadata = {
  title: "รายละเอียดสนาม",
  // Stops iPhones from turning the number into their own link, which changes the page behind React's back.
  formatDetection: { telephone: false },
};

const PHONE_ID = "court-phone";

export default async function CourtPage({ params }: { params: Promise<{ id: string }> }) {
  const id = courtId((await params).id);
  const court = id === null ? null : await getCourt(id);
  if (!court) notFound();

  const call = callLink(court.phone);
  const rows: [string, ReactNode][] = [
    ["ราคา", court.price ? `${court.price} บาทต่อชั่วโมง` : NO_DATA],
    ["เวลาเปิด", court.openingHours ? `${court.openingHours} น.` : NO_DATA],
    ["ที่อยู่", fullAddress(court)],
    ["เบอร์โทร", court.phone ? <span id={PHONE_ID}>{court.phone}</span> : NO_DATA],
    ["ตรวจล่าสุด", formatThaiDate(court.checkedOn)],
  ];

  return (
    <>
      <div className="page-header court-top">
        <div className="court-top-picture">
          <Image src={pictureOf(court)} alt="" fill unoptimized loading="eager" />
        </div>
        <div className="wrap">
          <BackLink />
          <div>
            <h1>{court.name}</h1>
            <p>เขต{court.district}</p>
          </div>
        </div>
      </div>
      <div className="wrap content court-page">
        <div>
          <section className="card">
            <h2>ข้อมูลสนาม</h2>
            <dl>
              {rows.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <p className="picture-note">ภาพวาดประกอบ ไม่ใช่ภาพสนามจริง</p>
        </div>
        <section className="card">
          <h2>ติดต่อสนาม</h2>
          <p>BOS ยังไม่มีการจองสนาม กรุณาโทรจองกับสนามโดยตรง</p>
          <div className="contact">
            {call && (
              <a href={call} className="button primary">
                <Icon name="phone" />
                โทร
              </a>
            )}
            {court.phone && <CopyNumber phone={court.phone} numberId={PHONE_ID} />}
            <a href={mapLink(court)} target="_blank" rel="noopener noreferrer" className="button">
              <Icon name="map" />
              เปิดแผนที่<span className="sr-only"> (เปิดแท็บใหม่)</span>
            </a>
          </div>
        </section>
      </div>
    </>
  );
}
