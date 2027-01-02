"use client";

import Image from "next/image";
import { useState } from "react";
import { hoursText } from "@/components/courts/court-card";
import { CourtLink } from "@/components/courts/court-link";
import { PriceTimes } from "@/components/courts/price-times";
import { priceTimes } from "@/lib/court-price";
import { pictureOf, type Court } from "@/lib/courts";
import { distanceText } from "@/lib/near";
import { NO_DATA } from "@/lib/thai-date";

/** Up to five courts side by side (stacked on a phone). One is open at a time. */
export function CourtPanels({ courts }: { courts: (Court & { km?: number })[] }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="panels">
      {courts.map((court, index) => (
        <article key={court.id} className="panel" data-open={index === open}>
          <Image src={pictureOf(court)} alt="" fill unoptimized />
          <button
            type="button"
            aria-expanded={index === open}
            aria-label={`${court.name} เขต${court.district}`}
            onClick={() => setOpen(index)}
            onFocus={(event) => event.target.matches(":focus-visible") && setOpen(index)}
            onPointerEnter={(event) =>
              event.pointerType === "mouse" && window.matchMedia("(min-width: 1024px)").matches && setOpen(index)
            }
          >
            <span>{court.name}</span>
          </button>
          <div className="panel-info">
            <h3>{court.name}</h3>
            <p>
              เขต{court.district}
              {court.km !== undefined && <span className="km keep">{distanceText(court.km)}</span>}
            </p>
            <PanelDetails court={court} />
            <CourtLink id={court.id} className="button">
              ดูสนาม<span className="sr-only"> {court.name}</span>
            </CourtLink>
          </div>
        </article>
      ))}
    </div>
  );
}

function PanelDetails({ court }: { court: Court }) {
  const times = priceTimes(court.price);
  return (
    <>
      <p>
        <span>{hoursText(court)}</span>{" "}
        {!times && <span>{court.price ? `${court.price} บาทต่อชั่วโมง` : `ราคา: ${NO_DATA}`}</span>}
      </p>
      {times && (
        <div>
          <PriceTimes times={times} /> <span>บาทต่อชั่วโมง</span>
        </div>
      )}
    </>
  );
}
