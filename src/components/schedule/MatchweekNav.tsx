"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";
import type { LeagueCode } from "@/lib/domain/types";
import { sectionHref, type Section } from "@/lib/domain/routes";

export interface MatchweekNavProps {
  league: LeagueCode;
  section: Section;
  matchday: number;
  total: number;
  /** The league's current matchweek, marked in the picker. */
  current: number | null;
  /** Matchweeks that have published fixtures. */
  available: readonly number[];
}

function ArrowLink({ href, label, children }: { href: string | null; label: string; children: ReactNode }) {
  if (!href) {
    return (
      <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full border border-border text-muted opacity-40">
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href}
      aria-label={label}
      className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-lg leading-none hover:border-accent"
    >
      <span aria-hidden="true">{children}</span>
    </Link>
  );
}

/** Previous/next arrows and a picker for every matchweek of the season. */
export function MatchweekNav({ league, section, matchday, total, current, available }: MatchweekNavProps) {
  const router = useRouter();
  const hasFixtures = new Set(available);

  return (
    <nav aria-label="Chọn vòng đấu" className="flex items-center justify-between gap-2">
      <ArrowLink href={matchday > 1 ? sectionHref(section, league, matchday - 1) : null} label="Vòng trước">
        ‹
      </ArrowLink>
      <label htmlFor={`matchweek-${section}`} className="sr-only">
        Vòng đấu
      </label>
      <select
        id={`matchweek-${section}`}
        value={matchday}
        onChange={(event) => {
          router.push(sectionHref(section, league, Number(event.target.value)));
        }}
        className="tnum h-10 min-w-0 flex-1 rounded-full border border-border bg-surface px-4 text-sm font-semibold"
      >
        {Array.from({ length: total }, (_, index) => index + 1).map((value) => (
          <option key={value} value={value}>
            Vòng {value}
            {value === current ? " (hiện tại)" : ""}
            {!hasFixtures.has(value) ? " — chưa có lịch" : ""}
          </option>
        ))}
      </select>
      <ArrowLink href={matchday < total ? sectionHref(section, league, matchday + 1) : null} label="Vòng sau">
        ›
      </ArrowLink>
    </nav>
  );
}
