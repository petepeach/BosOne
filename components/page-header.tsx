import Image from "next/image";
import type { ReactNode } from "react";
import { Brand } from "./brand";

/** The blue top of a page. The BOS link shows below 1024 px, where the side menu is hidden. */
export function PageHeader({ children }: { children: ReactNode }) {
  return (
    <div className="page-header">
      <div className="wrap">
        <Brand className="phone-only" />
        {children}
        <Image className="peek" src="/panda.svg" alt="" width={250} height={201} unoptimized loading="eager" />
      </div>
    </div>
  );
}
