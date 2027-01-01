import Image from "next/image";
import type { ReactNode } from "react";
import "./account.css";
import { BackButton } from "./back-button";
import { Icon } from "./icons";

/** One form or message beside the panda. */
export function AccountPage({
  title,
  lead,
  back,
  children,
}: {
  title: ReactNode;
  lead?: string;
  /** Where "back" goes when the page was opened directly. */
  back?: string;
  children: ReactNode;
}) {
  return (
    <div className="auth">
      <div className="auth-picture">
        <Image src="/panda.svg" alt="" width={420} height={338} unoptimized loading="eager" />
      </div>
      <div className="auth-side">
        <div className="auth-box">
          {back && <BackButton fallback={back} />}
          <h1>{title}</h1>
          {lead && <p className="soft lead">{lead}</p>}
          {children}
        </div>
      </div>
    </div>
  );
}

/** A message box. `plain` is for text that belongs to the page, not for news a screen reader must announce. */
export function Note({ children, good, plain }: { children: ReactNode; good?: boolean; plain?: boolean }) {
  return (
    <p className={good ? "note good" : "note"} role={plain ? undefined : good ? "status" : "alert"}>
      <Icon name="warn" />
      <span>{children}</span>
    </p>
  );
}
