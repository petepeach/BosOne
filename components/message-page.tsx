import Image from "next/image";
import type { ReactNode } from "react";

/** A full page with the panda, one message and what to do next. */
export function MessagePage({
  title,
  detail,
  children,
}: {
  title: ReactNode;
  detail?: string;
  children: ReactNode;
}) {
  return (
    <div className="message-page">
      <div>
        <Image src="/panda.svg" alt="" width={230} height={185} unoptimized loading="eager" />
        <h1>{title}</h1>
        {detail && <p>{detail}</p>}
        <div className="actions">{children}</div>
      </div>
    </div>
  );
}
