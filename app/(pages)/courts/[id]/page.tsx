import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { CopyNumber } from "@/components/courts/copy-number";
import { BackLink } from "@/components/courts/court-link";
import { MapCredit } from "@/components/courts/map-credit";
import { MapWindow } from "@/components/courts/map-window";
import { PriceTimes } from "@/components/courts/price-times";
import { Icon } from "@/components/icons";
import { getCourt } from "@/lib/court-data";
import { priceTimes } from "@/lib/court-price";
import { callLink, courtId, fullAddress, mapEmbed, mapLink, mapPlace, pictureOf } from "@/lib/courts";
import { formatThaiDate, NO_DATA } from "@/lib/thai-date";
import "../courts.css"; // the look of the window
import "./court.css";

// The same for every court on purpose. With the name in it, a press on a court would wait for the database before
// anything changes on the screen, instead of showing the grey boxes.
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
  const place = mapPlace(court);
  const times = priceTimes(court.price);
  const mapKey = process.env.GOOGLE_MAPS_EMBED_KEY;
  const rows: [string, ReactNode][] = [
    ["ราคา", times ? <><PriceTimes times={times} /> บาทต่อชั่วโมง</> : court.price ? `${court.price} บาทต่อชั่วโมง` : NO_DATA],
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
          {place && <MapCredit />}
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
            {!place ? (
              <button type="button" className="button off" disabled>
                <Icon name="map" />
                เปิดแผนที่
              </button>
            ) : mapKey ? (
              <MapWindow name={court.name} embed={mapEmbed(place, mapKey)} link={mapLink(place)} />
            ) : (
              <a href={mapLink(place)} target="_blank" rel="noopener noreferrer" className="button">
                <Icon name="map" />
                เปิดแผนที่<span className="sr-only"> (เปิดแท็บใหม่)</span>
              </a>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
