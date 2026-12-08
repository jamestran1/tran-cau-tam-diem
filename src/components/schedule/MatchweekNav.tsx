"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import type { ReactNode } from "react";
import type { LeagueCode } from "@/lib/domain/types";
import type { RoundOption } from "@/lib/domain/matchweek";
import { sectionHref, type Section } from "@/lib/domain/routes";

export interface MatchweekNavProps {
  league: LeagueCode;
  section: Section;
  /** The round being shown: a matchday key (`"6"`) or a knockout stage. */
  round: string;
  /** Every round of the competition, in playing order. */
  rounds: readonly RoundOption[];
  /** The competition's current round, marked in the picker. */
  current: string | null;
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

/** Previous/next arrows and a picker for every round of the season, knockout rounds included. */
export function MatchweekNav({ league, section, round, rounds, current }: MatchweekNavProps) {
  const router = useRouter();
  const index = rounds.findIndex((option) => option.key === round);

  return (
    <nav aria-label="Chọn vòng đấu" className="flex items-center justify-between gap-2">
      <ArrowLink
        href={index > 0 ? sectionHref(section, league, rounds[index - 1].key) : null}
        label="Vòng trước"
      >
        ‹
      </ArrowLink>
      <label htmlFor={`matchweek-${section}`} className="sr-only">
        Vòng đấu
      </label>
      <select
        id={`matchweek-${section}`}
        value={round}
        onChange={(event) => {
          router.push(sectionHref(section, league, event.target.value));
        }}
        className="tnum h-10 min-w-0 flex-1 rounded-full border border-border bg-surface px-4 text-sm font-semibold"
      >
        {rounds.map((option) => (
          <option key={option.key} value={option.key}>
            {option.label}
            {option.key === current ? " (hiện tại)" : ""}
            {!option.hasFixtures ? " — chưa có lịch" : ""}
          </option>
        ))}
      </select>
      <ArrowLink
        href={index >= 0 && index < rounds.length - 1 ? sectionHref(section, league, rounds[index + 1].key) : null}
        label="Vòng sau"
      >
        ›
      </ArrowLink>
    </nav>
  );
}
