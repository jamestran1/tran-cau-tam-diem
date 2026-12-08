"use client";

import Link from "next/link";
import { LEAGUE_LIST, type LeagueDefinition } from "@/lib/domain/leagues";
import { sectionHref, type AppLocation } from "@/lib/domain/routes";
import type { LeagueCode } from "@/lib/domain/types";
import { LeagueLogo } from "@/components/brand/LeagueLogo";
import { useLocation } from "./nav-state";

export interface LeagueSwitchViewProps {
  /** Where the visitor is, so the league they are reading stays highlighted. */
  location: AppLocation;
  /** Leagues the data plan can read; undefined shows every configured league (the static fallback). */
  available?: readonly LeagueCode[];
}

/**
 * The competition switch: one pill per covered league, linking to the section
 * the visitor is in. Competitions the data plan cannot read are left out, so a
 * configured-but-unlicensed league is excluded from navigation instead of
 * leading to empty pages.
 */
export function LeagueSwitchView({ location, available }: LeagueSwitchViewProps) {
  const section = location.section === "match" ? "schedule" : location.section === "club" ? "standings" : location.section;
  const leagues = available ? LEAGUE_LIST.filter((league) => available.includes(league.code)) : LEAGUE_LIST;
  return (
    <div role="group" aria-label="Giải đấu" className="flex gap-2">
      {leagues.map((league: LeagueDefinition) => {
        const active = location.league !== null && league.code === location.league;
        return (
          <Link
            key={league.code}
            href={sectionHref(section ?? "schedule", league.code, location.round)}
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

/** The live switch: reads the URL for the highlight and shows only readable leagues. */
export function LeagueSwitch({ available }: { available?: readonly LeagueCode[] }) {
  return <LeagueSwitchView location={useLocation()} available={available} />;
}
