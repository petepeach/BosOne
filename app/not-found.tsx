import type { Metadata } from "next";
import { CannotOpen } from "@/components/cannot-open";

export const metadata: Metadata = { title: "ไม่พบหน้านี้" };

export default function NotFound() {
  return <CannotOpen reason="not-found" />;
}
