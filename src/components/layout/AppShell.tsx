"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, type ComponentType, type ReactNode } from "react";
import { LEAGUE_LIST, type LeagueDefinition } from "@/lib/domain/leagues";
import { SITE_NAME } from "@/lib/domain/site";
import { parseAppPath, sectionHref, type AppLocation, type Section } from "@/lib/domain/routes";
import type { LeagueCode } from "@/lib/domain/types";
import { LeagueLogo } from "@/components/brand/LeagueLogo";

type Icon = ComponentType<{ className?: string }>;

function strokeProps(className?: string) {
  return {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
}

const CalendarIcon: Icon = ({ className }) => (
  <svg {...strokeProps(className)}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </svg>
);

const FlameIcon: Icon = ({ className }) => (
  <svg {...strokeProps(className)}>
    <path d="M12 3c.6 3.2 4.5 4.6 4.5 9a4.5 4.5 0 0 1-9 0c0-1.6.7-2.8 1.7-3.8.3 1 .9 1.7 1.8 2.1C11 8.2 11.6 5.6 12 3z" />
  </svg>
);

const TableIcon: Icon = ({ className }) => (
  <svg {...strokeProps(className)}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
    <path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10" />
  </svg>
);

const TrophyIcon: Icon = ({ className }) => (
  <svg {...strokeProps(className)}>
    <path d="M8 4h8v4.5a4 4 0 0 1-8 0V4zM8 6H5.2a2.8 2.8 0 0 0 2.9 3.6M16 6h2.8a2.8 2.8 0 0 1-2.9 3.6M12 12.5V16M8.5 20h7M10 16h4v4h-4z" />
  </svg>
);

const NewsIcon: Icon = ({ className }) => (
  <svg {...strokeProps(className)}>
    <path d="M4 5.5h13v13H6a2 2 0 0 1-2-2v-11zM17 9h3v7.5a2 2 0 0 1-2 2M7 9h7M7 12.5h7M7 16h4" />
  </svg>
);

const BrandMark: Icon = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="10.5" fill="var(--accent)" />
    <path
      d="M12 6.6l4.1 3-1.6 4.8H9.5l-1.6-4.8 4.1-3zM12 1.5v5.1M16.1 9.6l4.9-1.6M14.5 14.4l3 4.2M9.5 14.4l-3 4.2M7.9 9.6L3 8"
      fill="none"
      stroke="#fff"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    <path d="M12 6.6l4.1 3-1.6 4.8H9.5l-1.6-4.8 4.1-3z" fill="#fff" />
  </svg>
);

const NAV: ReadonlyArray<{ section: Section; label: string; shortLabel: string; Icon: Icon }> = [
  { section: "schedule", label: "Lịch trận", shortLabel: "Lịch trận", Icon: CalendarIcon },
  { section: "hotness", label: "Độ nóng", shortLabel: "Độ nóng", Icon: FlameIcon },
  { section: "standings", label: "Bảng xếp hạng", shortLabel: "Bảng XH", Icon: TableIcon },
  { section: "scorers", label: "Vua phá lưới", shortLabel: "Phá lưới", Icon: TrophyIcon },
  { section: "news", label: "Tin tức", shortLabel: "Tin tức", Icon: NewsIcon },
];

/** What the navigation shows before the URL is known: every link works, nothing is highlighted. */
const UNKNOWN_LOCATION: AppLocation = { section: null, league: null, matchday: null, id: null, board: null };

/** The section a detail page belongs to, so its entry in the navigation stays highlighted. */
function activeSectionOf(location: AppLocation): Section | null {
  if (location.section === "match") {
    return "schedule";
  }
  if (location.section === "club") {
    return "standings";
  }
  return location.section;
}

function LeagueSwitchView({ location }: { location: AppLocation }) {
  const section = activeSectionOf(location);
  return (
    <div role="group" aria-label="Giải đấu" className="flex gap-2">
      {LEAGUE_LIST.map((league: LeagueDefinition) => {
        const active = location.league !== null && league.code === location.league;
        return (
          <Link
            key={league.code}
            href={sectionHref(section ?? "schedule", league.code, location.matchday)}
            aria-current={active ? "page" : undefined}
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
              active
                ? "border-accent bg-accent text-accent-foreground"
                : "border-border bg-surface text-foreground hover:border-accent"
            }`}
          >
            <LeagueLogo league={league.code} alt="" size={18} />
            {league.nameVi}
          </Link>
        );
      })}
    </div>
  );
}

function DesktopNavView({ location }: { location: AppLocation }) {
  const league: LeagueCode = location.league ?? "PL";
  const activeSection = activeSectionOf(location);
  return (
    <>
      {NAV.map(({ section, label, Icon }) => {
        const active = section === activeSection;
        return (
          <Link
            key={section}
            href={sectionHref(section, league)}
            aria-current={active ? "page" : undefined}
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              active ? "bg-accent text-accent-foreground" : "text-muted hover:bg-surface-muted hover:text-foreground"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        );
      })}
    </>
  );
}

function MobileNavView({ location }: { location: AppLocation }) {
  const league: LeagueCode = location.league ?? "PL";
  const activeSection = activeSectionOf(location);
  return (
    <ul className="grid grid-cols-5">
      {NAV.map(({ section, shortLabel, Icon }) => {
        const active = section === activeSection;
        return (
          <li key={section}>
            <Link
              href={sectionHref(section, league)}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium ${
                active ? "text-accent-strong" : "text-muted"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate">{shortLabel}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function useLocation(): AppLocation {
  return parseAppPath(usePathname() ?? "");
}

/**
 * The three navigation pieces read the URL, which is runtime data on routes
 * with unknown params. Each sits in its own `<Suspense>` boundary so the
 * static shell can still be prerendered; the neutral fallback keeps the layout
 * stable while the highlighted state streams in.
 */
function DesktopNav() {
  return <DesktopNavView location={useLocation()} />;
}

function MobileNav() {
  return <MobileNavView location={useLocation()} />;
}

function LeagueSwitch() {
  return <LeagueSwitchView location={useLocation()} />;
}

/** Header, league switch, main area and the mobile tab bar. Content is passed through untouched. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-foreground"
      >
        Chuyển tới nội dung chính
      </a>

      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4">
          <Link href="/" className="flex items-center gap-2 py-3 text-base font-bold tracking-tight sm:text-lg">
            <BrandMark className="h-7 w-7" />
            <span>{SITE_NAME}</span>
          </Link>
          <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 sm:flex">
            <Suspense fallback={<DesktopNavView location={UNKNOWN_LOCATION} />}>
              <DesktopNav />
            </Suspense>
          </nav>
        </div>
        <div className="mx-auto w-full max-w-5xl px-4 pb-2.5">
          <Suspense fallback={<LeagueSwitchView location={UNKNOWN_LOCATION} />}>
            <LeagueSwitch />
          </Suspense>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-4 outline-none sm:pb-10">
        {children}
      </main>

      <footer className="mx-auto hidden w-full max-w-5xl px-4 pb-6 text-xs text-muted sm:block">
        Thời gian hiển thị theo giờ Việt Nam (UTC+7). Dữ liệu giải đấu do football-data.org cung cấp.
      </footer>

      <nav
        aria-label="Điều hướng chính"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur sm:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <Suspense fallback={<MobileNavView location={UNKNOWN_LOCATION} />}>
          <MobileNav />
        </Suspense>
      </nav>
    </>
  );
}
