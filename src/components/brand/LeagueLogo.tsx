"use client";

import type { LeagueCode } from "@/lib/domain/types";
import { LEAGUES } from "@/lib/domain/leagues";
import { LEAGUE_BADGE_COLORS } from "@/lib/clubs/colors";
import { Emblem } from "./Emblem";

interface LeagueLogoProps {
  league: LeagueCode;
  /** Emblem URL as reported by the provider; the bundled one is used otherwise. */
  emblemUrl?: string | null;
  /** Accessible name. Defaults to the league's Vietnamese name; pass `""` when it is printed alongside. */
  alt?: string;
  size?: number;
  className?: string;
}

/** A league's logo, or a badge with the league code when the logo is unavailable. */
export function LeagueLogo({ league, emblemUrl, alt, size = 20, className }: LeagueLogoProps) {
  const definition = LEAGUES[league];
  return (
    <Emblem
      src={emblemUrl || definition.emblemPath}
      alt={alt ?? definition.nameVi}
      initials={league}
      colors={LEAGUE_BADGE_COLORS[league]}
      title={definition.nameVi}
      size={size}
      onLightTile
      className={className}
    />
  );
}
