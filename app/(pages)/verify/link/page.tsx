import type { Metadata } from "next";
import { safePath } from "@/lib/return-to";
import { ConfirmLink } from "./confirm-link";

// The address holds a secret, so it is never passed on to another site.
export const metadata: Metadata = { title: "ยืนยันอีเมล", referrer: "no-referrer", robots: { index: false } };

export default async function LinkPage({ searchParams }: { searchParams: Promise<{ token?: string | string[]; next?: string | string[] }> }) {
  const { token, next } = await searchParams;
  return <ConfirmLink token={typeof token === "string" ? token : ""} next={safePath(next)} />;
}
