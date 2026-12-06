import type { Club } from "@/lib/domain/types";

/**
 * Compact names for narrow layouts, e.g. `Leeds` instead of `Leeds United`.
 * Anything not listed falls back to the provider's short name, which is
 * already short for most clubs.
 */
const COMPACT_NAMES: Readonly<Record<number, string>> = {
  // Premier League
  397: "Brighton", // Brighton & Hove Albion
  341: "Leeds", // Leeds United
  349: "Ipswich", // Ipswich Town
  66: "Man Utd", // Manchester United
  354: "C. Palace", // Crystal Palace
  1076: "Coventry", // Coventry City
  322: "Hull", // Hull City
  351: "Forest", // Nottingham Forest
  // Serie A
  7397: "Como", // Como 1907
  454: "Venezia", // Venezia FC
};

/** The shortest sensible name for a club, for lists on narrow screens. */
export function compactClubName(club: Pick<Club, "id" | "shortName" | "name">): string {
  return COMPACT_NAMES[club.id] ?? club.shortName ?? club.name;
}
