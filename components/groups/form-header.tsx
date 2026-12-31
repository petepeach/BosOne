import type { ReactNode } from "react";
import { BackButton } from "@/components/back-button";
import "@/components/account.css";
import "./groups.css";

/** The blue top of a page with a form: back, title and one line. */
export function FormHeader({ title, back, children }: { title: string; back: string; children?: ReactNode }) {
  return (
    <div className="form-header">
      <div className="wrap">
        <BackButton fallback={back} />
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
    </div>
  );
}
