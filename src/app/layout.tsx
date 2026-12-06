import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { AppShell } from "@/components/layout/AppShell";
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
    default: "Trận Cầu Tâm Điểm — Lịch trận & độ nóng Premier League, Serie A",
    template: `%s | ${SITE_NAME}`,
  },
  description:
    "Lịch thi đấu, điểm nóng từng trận, bảng xếp hạng, vua phá lưới và tin tức Premier League & Serie A theo giờ Việt Nam.",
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
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
