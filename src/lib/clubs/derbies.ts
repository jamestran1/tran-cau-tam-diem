/**
 * Curated derbies and rivalries, keyed by the two clubs' provider ids in
 * ascending order.
 *
 * The flag adds a fixed share to a match's hotness, so it is limited to
 * pairings that carry a long-standing name of their own: the kind supporters
 * on both sides would name as a derby.
 */
export const DERBIES: Readonly<Record<string, string>> = {
  // Premier League
  "57-73": "Derby Bắc London", // Arsenal – Tottenham Hotspur
  "57-61": "Derby London", // Arsenal – Chelsea
  "61-73": "Derby London", // Chelsea – Tottenham Hotspur
  "61-63": "Derby Tây London", // Chelsea – Fulham
  "64-66": "Derby Tây Bắc", // Liverpool – Manchester United
  "62-64": "Derby Merseyside", // Everton – Liverpool
  "65-66": "Derby Manchester", // Manchester City – Manchester United
  "67-71": "Derby Tyne–Wear", // Newcastle United – Sunderland
  "354-397": "Derby M23", // Crystal Palace – Brighton & Hove Albion
  // Serie A
  "98-108": "Derby Milan", // Milan – Inter
  "100-110": "Derby Rome", // Roma – Lazio
  "100-113": "Derby Mặt trời", // Roma – Napoli
  "108-109": "Derby nước Ý", // Inter – Juventus
  "109-586": "Derby Torino", // Juventus – Torino
};

function pairKey(clubA: number, clubB: number): string {
  return clubA < clubB ? `${clubA}-${clubB}` : `${clubB}-${clubA}`;
}

/** Name of the derby between two clubs, or null when their meeting is not a listed rivalry. */
export function derbyName(clubA: number, clubB: number): string | null {
  return DERBIES[pairKey(clubA, clubB)] ?? null;
}
