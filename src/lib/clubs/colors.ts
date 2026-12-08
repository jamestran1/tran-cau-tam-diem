import type { LeagueCode } from "@/lib/domain/types";

export interface BadgeColors {
  /** Badge background. */
  background: string;
  /** Text colour. Must stay readable against `background` (enforced by the unit test). */
  foreground: string;
}

// Three reds are a shade darker than the clubs' own (Arsenal, Sunderland, Milan): at the clubs'
// brightness, white initials fell just short of the 4.5:1 contrast the unit test asks for.
/** Used for clubs that are not in the map, e.g. a newly promoted side. */
export const NEUTRAL_BADGE_COLORS: BadgeColors = { background: "#475569", foreground: "#FFFFFF" };

/**
 * Colours of the initials badge shown when a club crest cannot load.
 * Keys are the provider's club ids, for the 40 clubs of the 2026/27
 * Premier League and Serie A seasons.
 */
export const CLUB_BADGE_COLORS: Readonly<Record<number, BadgeColors>> = {
  // Premier League
  57: { background: "#EE0107", foreground: "#FFFFFF" }, // Arsenal
  65: { background: "#6CABDD", foreground: "#062A4A" }, // Manchester City
  64: { background: "#C8102E", foreground: "#FFFFFF" }, // Liverpool
  397: { background: "#0057B8", foreground: "#FFFFFF" }, // Brighton & Hove Albion
  341: { background: "#FFFFFF", foreground: "#1D428A" }, // Leeds United
  402: { background: "#E30613", foreground: "#FFFFFF" }, // Brentford
  61: { background: "#034694", foreground: "#FFFFFF" }, // Chelsea
  1044: { background: "#DA291C", foreground: "#FFFFFF" }, // AFC Bournemouth
  322: { background: "#F5A12D", foreground: "#1A1A1A" }, // Hull City
  67: { background: "#241F20", foreground: "#FFFFFF" }, // Newcastle United
  73: { background: "#FFFFFF", foreground: "#132257" }, // Tottenham Hotspur
  58: { background: "#670E36", foreground: "#FFFFFF" }, // Aston Villa
  62: { background: "#003399", foreground: "#FFFFFF" }, // Everton
  1076: { background: "#87CEEB", foreground: "#062A4A" }, // Coventry City
  351: { background: "#DD0000", foreground: "#FFFFFF" }, // Nottingham Forest
  63: { background: "#FFFFFF", foreground: "#111111" }, // Fulham
  349: { background: "#0044A9", foreground: "#FFFFFF" }, // Ipswich Town
  66: { background: "#DA291C", foreground: "#FFFFFF" }, // Manchester United
  71: { background: "#EA172B", foreground: "#FFFFFF" }, // Sunderland
  354: { background: "#1B458F", foreground: "#FFFFFF" }, // Crystal Palace
  // Serie A
  110: { background: "#87D8F7", foreground: "#062A4A" }, // Lazio
  100: { background: "#8E1F2F", foreground: "#FFFFFF" }, // Roma
  108: { background: "#0068A8", foreground: "#FFFFFF" }, // Inter
  98: { background: "#ED090A", foreground: "#FFFFFF" }, // Milan
  7397: { background: "#003C71", foreground: "#FFFFFF" }, // Como 1907
  470: { background: "#FFED00", foreground: "#062A4A" }, // Frosinone
  103: { background: "#1A2F48", foreground: "#FFFFFF" }, // Bologna
  109: { background: "#FFFFFF", foreground: "#111111" }, // Juventus
  102: { background: "#1E71B8", foreground: "#FFFFFF" }, // Atalanta
  113: { background: "#12A0D7", foreground: "#062A4A" }, // Napoli
  107: { background: "#A6192E", foreground: "#FFFFFF" }, // Genoa
  104: { background: "#1A2F48", foreground: "#FFFFFF" }, // Cagliari
  586: { background: "#8A1E2D", foreground: "#FFFFFF" }, // Torino
  5911: { background: "#E30613", foreground: "#FFFFFF" }, // Monza
  5890: { background: "#FFD200", foreground: "#1A2F48" }, // Lecce
  99: { background: "#4B2E83", foreground: "#FFFFFF" }, // Fiorentina
  115: { background: "#FFFFFF", foreground: "#111111" }, // Udinese
  471: { background: "#007A3D", foreground: "#FFFFFF" }, // Sassuolo
  112: { background: "#FFD700", foreground: "#062A4A" }, // Parma
  454: { background: "#F26422", foreground: "#1A1A1A" }, // Venezia
};

export const LEAGUE_BADGE_COLORS: Readonly<Record<LeagueCode, BadgeColors>> = {
  PL: { background: "#38003C", foreground: "#FFFFFF" },
  SA: { background: "#0B2F6B", foreground: "#FFFFFF" },
  CL: { background: "#0B1B5E", foreground: "#FFFFFF" },
};

export function clubBadgeColors(clubId: number): BadgeColors {
  return CLUB_BADGE_COLORS[clubId] ?? NEUTRAL_BADGE_COLORS;
}
