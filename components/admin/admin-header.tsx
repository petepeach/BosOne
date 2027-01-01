import Link from "next/link";
import type { ReactNode } from "react";
import "@/components/account.css";
import { Icon } from "@/components/icons";
import "./admin.css";

/** The blue top of an Admin page. "Back" always goes one level up, never into a form that was just saved. */
export function AdminHeader({ title, lead, back, children }: { title: string; lead?: string; back: string; children?: ReactNode }) {
  return (
    <div className="admin-header">
      <div className="wrap">
        <Link href={back} className="back glass">
          <Icon name="back" />
          <span>กลับ</span>
        </Link>
        <div className="admin-title">
          <div>
            <h1>{title}</h1>
            {lead && <p>{lead}</p>}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
