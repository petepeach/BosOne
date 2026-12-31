import type { Metadata, Viewport } from "next";
import { Anuphan } from "next/font/google";
import type { ReactNode } from "react";
import { SiteShell } from "@/components/site-shell";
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
        <SiteShell>{children}</SiteShell>
      </body>
    </html>
  );
}
