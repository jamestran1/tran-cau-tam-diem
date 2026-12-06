import type { Club } from "@/lib/domain/types";

/** The letters shown on a fallback badge: the club's three-letter code, or initials derived from its name. */
export function crestInitials(club: Pick<Club, "name" | "shortName" | "tla">): string {
  const tla = club.tla?.trim().toUpperCase();
  if (tla && tla.length >= 2 && tla.length <= 4) {
    return tla;
  }
  const words = (club.shortName || club.name)
    .split(/[\s.-]+/)
    .map((word) => word.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((word) => word.length > 0 && !/^(FC|AFC|CF|AC|SS|SSC|US|UC|SC|FK|SK|CD|SV|1907|\d{4})$/i.test(word));
  if (words.length === 0) {
    return "?";
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return words
    .slice(0, 3)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}
