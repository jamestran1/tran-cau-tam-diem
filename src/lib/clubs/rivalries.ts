/**
 * Curated historical rivalries, keyed by the two clubs' provider ids in
 * ascending order.
 *
 * Supersedes `derbies.ts`: besides the derbies supporters on both sides would
 * name, the registry carries the classic one-off grudge matches (Derby
 * d'Italia, El Clásico) and the Champions League pairings whose meetings have
 * become their own story (Real Madrid – Bayern, Liverpool – Real Madrid). Each
 * entry's `intensity` in `(0, 1]` says how much of the rivalry factor's share
 * of the hotness score the pairing earns.
 *
 * Keyed by id, never by name: the ids are the provider's, so the registry
 * keeps working when a club is renamed. Change with care — every entry is
 * pinned by `rivalries.test.ts` and listed in `docs/hotness.md`.
 */

export type RivalryScope = "derby" | "domestic" | "european";

export interface Rivalry {
  /** The pairing's name in Vietnamese, as it appears in a verdict reason. */
  nameVi: string;
  /** Share of the rivalry factor this pairing earns, between 0 and 1. */
  intensity: number;
  /** What kind of grudge it is: a named local derby, a domestic classic, or a European feud. */
  scope: RivalryScope;
}

/** Intensity of a full-blown, named-on-both-sides rivalry. */
export const RIVALRY_FULL_INTENSITY = 1.0;

/** Intensity of the classic grudge matches and major cross-border feuds. */
export const RIVALRY_CLASSIC_INTENSITY = 0.75;

/** Intensity of the quieter regional derbies. */
export const RIVALRY_REGIONAL_INTENSITY = 0.55;

export const RIVALRIES: Readonly<Record<string, Rivalry>> = {
  // Premier League: the derbies and the long-running grudge matches.
  "57-73": { nameVi: "Derby Bắc London", intensity: RIVALRY_FULL_INTENSITY, scope: "derby" }, // Arsenal – Tottenham Hotspur
  "62-64": { nameVi: "Derby Merseyside", intensity: RIVALRY_FULL_INTENSITY, scope: "derby" }, // Everton – Liverpool
  "64-66": { nameVi: "Derby Tây Bắc", intensity: RIVALRY_FULL_INTENSITY, scope: "derby" }, // Liverpool – Manchester United
  "65-66": { nameVi: "Derby Manchester", intensity: RIVALRY_FULL_INTENSITY, scope: "derby" }, // Manchester City – Manchester United
  "57-66": { nameVi: "Kinh điển Anh: Arsenal – Man United", intensity: RIVALRY_CLASSIC_INTENSITY, scope: "domestic" }, // Arsenal – Manchester United
  "57-61": { nameVi: "Derby London", intensity: RIVALRY_CLASSIC_INTENSITY, scope: "domestic" }, // Arsenal – Chelsea
  "61-73": { nameVi: "Derby London", intensity: RIVALRY_CLASSIC_INTENSITY, scope: "domestic" }, // Chelsea – Tottenham Hotspur
  "61-64": { nameVi: "Kinh điển Anh: Chelsea – Liverpool", intensity: RIVALRY_CLASSIC_INTENSITY, scope: "domestic" }, // Chelsea – Liverpool
  "64-65": { nameVi: "Kinh điển Anh: Liverpool – Man City", intensity: RIVALRY_CLASSIC_INTENSITY, scope: "domestic" }, // Liverpool – Manchester City
  "61-63": { nameVi: "Derby Tây London", intensity: RIVALRY_REGIONAL_INTENSITY, scope: "derby" }, // Chelsea – Fulham
  "67-71": { nameVi: "Derby Tyne–Wear", intensity: RIVALRY_REGIONAL_INTENSITY, scope: "derby" }, // Newcastle United – Sunderland
  "354-397": { nameVi: "Derby M23", intensity: RIVALRY_REGIONAL_INTENSITY, scope: "derby" }, // Crystal Palace – Brighton & Hove Albion
  // Serie A: the Milan and Rome derbies, and the classics beyond them.
  "98-108": { nameVi: "Derby Milan", intensity: RIVALRY_FULL_INTENSITY, scope: "derby" }, // Milan – Inter
  "100-110": { nameVi: "Derby Rome", intensity: RIVALRY_FULL_INTENSITY, scope: "derby" }, // Roma – Lazio
  "108-109": { nameVi: "Derby nước Ý", intensity: RIVALRY_FULL_INTENSITY, scope: "domestic" }, // Inter – Juventus
  "98-109": { nameVi: "Kinh điển Ý: Milan – Juventus", intensity: RIVALRY_CLASSIC_INTENSITY, scope: "domestic" }, // Milan – Juventus
  "109-113": { nameVi: "Kinh điển Ý: Juventus – Napoli", intensity: RIVALRY_CLASSIC_INTENSITY, scope: "domestic" }, // Juventus – Napoli
  "100-113": { nameVi: "Derby Mặt trời", intensity: RIVALRY_REGIONAL_INTENSITY, scope: "derby" }, // Roma – Napoli
  "109-586": { nameVi: "Derby Torino", intensity: RIVALRY_REGIONAL_INTENSITY, scope: "derby" }, // Juventus – Torino
  // Spain and Germany: the classics every European night lives on.
  "78-86": { nameVi: "Derby Madrid", intensity: RIVALRY_FULL_INTENSITY, scope: "derby" }, // Atlético – Real Madrid
  "81-86": { nameVi: "Kinh điển Tây Ban Nha (El Clásico)", intensity: RIVALRY_FULL_INTENSITY, scope: "domestic" }, // Barcelona – Real Madrid
  "4-5": { nameVi: "Kinh điển Đức (Der Klassiker)", intensity: RIVALRY_FULL_INTENSITY, scope: "domestic" }, // Borussia Dortmund – Bayern München
  // Champions League feuds: pairings whose meetings became their own story.
  "5-86": { nameVi: "Duyên nợ C1: Real Madrid – Bayern", intensity: RIVALRY_FULL_INTENSITY, scope: "european" }, // Bayern München – Real Madrid
  "64-86": { nameVi: "Duyên nợ C1: Liverpool – Real Madrid", intensity: RIVALRY_FULL_INTENSITY, scope: "european" }, // Liverpool – Real Madrid
  "4-81": { nameVi: "Duyên nợ C1: Barcelona – Bayern", intensity: RIVALRY_CLASSIC_INTENSITY, scope: "european" }, // Barcelona – Bayern München
  "65-86": { nameVi: "Duyên nợ C1: Real Madrid – Man City", intensity: RIVALRY_CLASSIC_INTENSITY, scope: "european" }, // Manchester City – Real Madrid
  "81-524": { nameVi: "Duyên nợ C1: Barcelona – PSG", intensity: RIVALRY_CLASSIC_INTENSITY, scope: "european" }, // Barcelona – Paris Saint-Germain
  "5-108": { nameVi: "Duyên nợ C1: Inter – Bayern", intensity: RIVALRY_CLASSIC_INTENSITY, scope: "european" }, // Inter – Bayern München
};

function pairKey(clubA: number, clubB: number): string {
  return clubA < clubB ? `${clubA}-${clubB}` : `${clubB}-${clubA}`;
}

/** The rivalry between two clubs, or null when their meeting is not a listed one. */
export function rivalryFor(clubA: number, clubB: number): Rivalry | null {
  return RIVALRIES[pairKey(clubA, clubB)] ?? null;
}

/** Name of the rivalry between two clubs, or null when their meeting is not a listed rivalry. */
export function rivalryName(clubA: number, clubB: number): string | null {
  return rivalryFor(clubA, clubB)?.nameVi ?? null;
}
