import Image from "next/image";
import "@/components/account.css";
import { BackButton } from "@/components/back-button";
import { pictureOf } from "@/lib/courts";
import type { GroupView } from "@/lib/group-view";
import { formatThaiDay } from "@/lib/thai-date";
import "./group-view.css";

/** The top of a page about one group: the drawing of its court, its name and when it plays. */
export function GroupTop({ group, back, court }: { group: GroupView; back: string; court?: boolean }) {
  return (
    <div className="page-header group-top">
      <div className="group-top-picture">
        <Image src={pictureOf(group.court)} alt="" fill unoptimized loading="eager" />
      </div>
      <div className="wrap">
        <BackButton fallback={back} />
        <div>
          <h1>{group.name}</h1>
          <p>
            {formatThaiDay(group.date)} <span className="keep">{group.time} น.</span>
          </p>
          {court && (
            <p>
              {group.court.name} <span className="keep">เขต{group.court.district}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
