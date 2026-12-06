import type { LeagueCode } from "@/lib/domain/types";

/**
 * Every name a club is called by in the press, so an article can be tied to
 * the clubs it mentions. The official name is not enough: headlines say
 * `Man Utd`, `MU`, `Spurs`, `Juve`, `Chích chòe`.
 *
 * A name belongs here only when it means this club and no other. Generic
 * nicknames are left out on purpose: `City` (Hull and Coventry are "City"
 * too), `United`, `Eagles`, `The Blues`.
 */
export interface ClubAliases {
  id: number;
  league: LeagueCode;
  aliases: readonly Alias[];
}

export type Alias =
  | string
  /** The name, except where `notAfter` follows it: `Inter` of `Inter Miami` is not the Italian club. */
  | { name: string; notAfter?: string };

const PL: LeagueCode = "PL";
const SA: LeagueCode = "SA";

export const CLUB_ALIASES: readonly ClubAliases[] = [
  // Premier League
  { id: 57, league: PL, aliases: ["Arsenal", "Gunners", "Pháo thủ"] },
  { id: 65, league: PL, aliases: ["Manchester City", "Man City", "Man xanh"] },
  { id: 64, league: PL, aliases: ["Liverpool"] },
  { id: 397, league: PL, aliases: ["Brighton", "Brighton & Hove Albion", "Brighton and Hove Albion", "Seagulls", "Hải âu"] },
  { id: 341, league: PL, aliases: ["Leeds", "Leeds United"] },
  { id: 402, league: PL, aliases: ["Brentford", "Bees"] },
  { id: 61, league: PL, aliases: ["Chelsea"] },
  { id: 1044, league: PL, aliases: ["Bournemouth", "AFC Bournemouth", "Cherries"] },
  { id: 322, league: PL, aliases: ["Hull", "Hull City"] },
  { id: 73, league: PL, aliases: ["Tottenham", "Tottenham Hotspur", "Spurs", "Chích chòe"] },
  { id: 58, league: PL, aliases: ["Aston Villa", "Villa", "Villans"] },
  { id: 67, league: PL, aliases: ["Newcastle", "Newcastle United", "Magpies", "Toon"] },
  { id: 62, league: PL, aliases: ["Everton", "Toffees"] },
  { id: 1076, league: PL, aliases: ["Coventry", "Coventry City", "Sky Blues"] },
  { id: 351, league: PL, aliases: ["Nottingham Forest", "Nottm Forest", "Forest"] },
  { id: 63, league: PL, aliases: ["Fulham", "Cottagers"] },
  { id: 349, league: PL, aliases: ["Ipswich", "Ipswich Town", "Tractor Boys"] },
  { id: 71, league: PL, aliases: ["Sunderland", "Black Cats"] },
  { id: 66, league: PL, aliases: ["Manchester United", "Manchester Utd", "Man Utd", "Man United", "MU", "M.U", "M.U.", "Red Devils", "Quỷ đỏ"] },
  { id: 354, league: PL, aliases: ["Crystal Palace", "Palace"] },
  // Serie A
  { id: 110, league: SA, aliases: ["Lazio", "Biancocelesti"] },
  { id: 100, league: SA, aliases: ["Roma", "AS Roma", "Giallorossi", "Lupi"] },
  { id: 108, league: SA, aliases: [{ name: "Inter", notAfter: "Miami" }, "Inter Milan", "Internazionale", "Nerazzurri"] },
  { id: 98, league: SA, aliases: ["Milan", "AC Milan", "Rossoneri"] },
  { id: 7397, league: SA, aliases: ["Como", "Como 1907", "Lariani"] },
  { id: 470, league: SA, aliases: ["Frosinone", "Ciociari"] },
  { id: 103, league: SA, aliases: ["Bologna"] },
  { id: 109, league: SA, aliases: ["Juventus", "Juve", "Bianconeri"] },
  { id: 113, league: SA, aliases: ["Napoli", "Partenopei"] },
  { id: 102, league: SA, aliases: ["Atalanta", "La Dea", "Orobici"] },
  { id: 107, league: SA, aliases: ["Genoa", "Grifoni"] },
  { id: 104, league: SA, aliases: ["Cagliari", "Isolani"] },
  { id: 586, league: SA, aliases: ["Torino", "Toro", "Granata"] },
  { id: 5911, league: SA, aliases: ["Monza", "Biancorossi", "Brianzoli"] },
  { id: 5890, league: SA, aliases: ["Lecce", "Salentini"] },
  { id: 99, league: SA, aliases: ["Fiorentina", "Viola"] },
  { id: 115, league: SA, aliases: ["Udinese", "Zebrette", "Friulani"] },
  { id: 471, league: SA, aliases: ["Sassuolo", "Neroverdi"] },
  { id: 112, league: SA, aliases: ["Parma", "Crociati", "Ducali"] },
  { id: 454, league: SA, aliases: ["Venezia", "Venezia FC", "Lagunari", "Arancioneroverdi"] },
];

/** Abbreviations written in capitals keep their case: `MU` is the club, `mu` is an ordinary Vietnamese syllable. */
const CASE_SENSITIVE = /^[A-Z0-9.]+$/;

/** Letters and digits, in any script: nothing narrower may touch a name for it to count as a word. */
const BEFORE = "(?<![\\p{L}\\p{N}])";
const AFTER = "(?![\\p{L}\\p{N}])";

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Drops the accents and marks of a text, so `dự đoán` and `du doan` compare
 * equal. `đ` is not a `d` with a mark in Unicode but a letter of its own, so
 * it is rewritten by hand.
 */
export function foldDiacritics(text: string): string {
  return text.normalize("NFD").replace(/\p{M}+/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D");
}

interface CompiledAlias {
  clubId: number;
  league: LeagueCode;
  pattern: RegExp;
}

function compile(club: ClubAliases, alias: Alias): CompiledAlias {
  const name = typeof alias === "string" ? alias : alias.name;
  const body = escapeRegExp(foldDiacritics(name)).replace(/ /g, "\\s+");
  // Both checks must hold: the name ends at a word boundary, and it is not the start of an excluded longer name.
  const guard = typeof alias === "string" || !alias.notAfter ? "" : `(?!(?:\\s+${escapeRegExp(foldDiacritics(alias.notAfter))})${AFTER})`;
  const flags = CASE_SENSITIVE.test(name) ? "gu" : "giu";
  return { clubId: club.id, league: club.league, pattern: new RegExp(`${BEFORE}(?:${body})${guard}${AFTER}`, flags) };
}

const INDEX: readonly CompiledAlias[] = CLUB_ALIASES.flatMap((club) => club.aliases.map((alias) => compile(club, alias)));

/** The clubs whose names appear in `text`, by id. A longer name wins over a name inside it: `Inter Milan` is not `Milan`. */
export function matchClubs(text: string, leagues?: readonly LeagueCode[]): number[] {
  const haystack = foldDiacritics(text.replace(/\s+/g, " "));
  const hits: Array<{ clubId: number; start: number; end: number }> = [];
  for (const { clubId, league, pattern } of INDEX) {
    if (leagues && !leagues.includes(league)) {
      continue;
    }
    for (const match of haystack.matchAll(pattern)) {
      const start = match.index ?? 0;
      hits.push({ clubId, start, end: start + match[0].length });
    }
  }

  // Longest first, so a short name nested in another club's longer name is dropped when it is reached.
  hits.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const kept = hits.filter((hit) =>
    !hits.some((outer) => outer.clubId !== hit.clubId && outer.end - outer.start > hit.end - hit.start && hit.start >= outer.start && hit.end <= outer.end),
  );
  return [...new Set(kept.map((hit) => hit.clubId))].sort((a, b) => a - b);
}

/** The league a club's aliases are filed under, or null for a club the app does not cover. */
export function clubLeague(clubId: number): LeagueCode | null {
  return CLUB_ALIASES.find((club) => club.id === clubId)?.league ?? null;
}
