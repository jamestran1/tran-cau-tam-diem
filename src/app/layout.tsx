import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { AppShell } from "@/components/layout/AppShell";
import { LeagueSwitchBar } from "@/components/layout/LeagueSwitchBar";
import { SITE_NAME } from "@/lib/domain/site";
import "./globals.css";

// Inter ships a Vietnamese subset and tabular figures, so diacritics and
// changing scores both render cleanly.
const inter = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Trận Cầu Tâm Điểm — Trận đấu tâm điểm, Premier League, Serie A, Champions League",
    template: `%s | ${SITE_NAME}`,
  },
  description:
    "Các trận đấu tâm điểm hôm nay, lịch thi đấu, điểm nóng từng trận, bảng xếp hạng, vua phá lưới và tin tức Premier League, Serie A & Champions League theo giờ Việt Nam.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f6fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0f1d" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <AppShell leagueSwitch={<LeagueSwitchBar />}>{children}</AppShell>
      </body>
    </html>
  );
}
