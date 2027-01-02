import Image from "next/image";
import { Icon } from "@/components/icons";
import { isOnePrice, priceTimes } from "@/lib/court-price";
import { pictureOf, type Court } from "@/lib/courts";
import { distanceText } from "@/lib/near";
import { formatThaiDate, NO_DATA } from "@/lib/thai-date";
import { CourtLink } from "./court-link";
import { PriceTimes } from "./price-times";

export const hoursText = ({ openingHours }: Court) =>
  openingHours ? `เปิด ${openingHours} น.` : `เวลาเปิด: ${NO_DATA}`;

export function CourtCard({ court }: { court: Court & { km?: number } }) {
  const times = priceTimes(court.price);
  return (
    <li className="court">
      <div className="court-picture">
        <Image src={pictureOf(court)} alt="" fill unoptimized />
      </div>
      <div className="court-text">
        <h3>
          <CourtLink id={court.id}>{court.name}</CourtLink>
        </h3>
        <p>
          {court.address} <span className="keep">เขต{court.district}</span>
        </p>
        {court.km !== undefined && (
          <p className="court-hours km">
            <Icon name="near" />
            <span>{distanceText(court.km)}</span>
          </p>
        )}
        <p className="court-hours">
          <Icon name="clock" />
          <span>{hoursText(court)}</span>
        </p>
        <p className="court-checked">ตรวจข้อมูลล่าสุด {formatThaiDate(court.checkedOn)}</p>
      </div>
      <div className="court-price">
        {court.price ? (
          <>
            {times ? <PriceTimes times={times} /> : <b className={isOnePrice(court.price) ? undefined : "long"}>{court.price}</b>}{" "}
            <span>บาทต่อชั่วโมง</span>
          </>
        ) : (
          `ราคา: ${NO_DATA}`
        )}
      </div>
    </li>
  );
}
