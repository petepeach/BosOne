import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import "./admin-box.css";

/** Tells an Admin that this is the group of someone else. */
export function AdminBox({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="admin-box">
      <Icon name="shield" />
      <p>
        <b>ผู้ดูแลระบบ</b>
        <span>{children}</span>
      </p>
      {action}
    </div>
  );
}
