import type { Metadata } from "next";
import { connection } from "next/server";
import { CourtSearch } from "@/components/courts/court-search";
import { getCourts } from "@/lib/court-data";
import "./courts.css";

export const metadata: Metadata = { title: "ค้นหาสนาม" };

export default async function CourtsPage() {
  await connection(); // read the courts on every visit, not when the app is built
  return <CourtSearch courts={await getCourts()} />;
}
