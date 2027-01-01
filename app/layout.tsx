import type { Metadata, Viewport } from "next";
import { Anuphan } from "next/font/google";
import type { ReactNode } from "react";
import { BackBetweenDistricts } from "@/components/courts/back-between-districts";
import { SiteShell } from "@/components/site-shell";
import { REMEMBER_EARLY_PRESS } from "@/lib/early-press";
import "./globals.css";

const anuphan = Anuphan({ subsets: ["thai", "latin"], variable: "--font-anuphan", display: "swap" });

export const metadata: Metadata = {
  title: { default: "BOS", template: "BOS: %s" },
  description: "ค้นหาสนามแบดมินตันในกรุงเทพฯ",
};

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#DCEBF7" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="th" className={anuphan.variable}>
      <body>
        {/* First, so that it is there before any button is */}
        <script dangerouslySetInnerHTML={{ __html: REMEMBER_EARLY_PRESS }} />
        <BackBetweenDistricts />
        <SiteShell>{children}</SiteShell>
      </body>
    </html>
  );
}
