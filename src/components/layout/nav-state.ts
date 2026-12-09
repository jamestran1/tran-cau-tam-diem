"use client";

import { usePathname } from "next/navigation";
import type { AppLocation, Section } from "@/lib/domain/routes";
import { parseAppPath } from "@/lib/domain/routes";

/** What the navigation shows before the URL is known: every link works, nothing is highlighted. */
export const UNKNOWN_LOCATION: AppLocation = { section: null, league: null, round: null, id: null, board: null, articleKey: null };

/** The section a detail page belongs to, so its entry in the navigation stays highlighted. */
export function activeSectionOf(location: AppLocation): Section | null {
  if (location.section === "match") {
    return "schedule";
  }
  if (location.section === "club") {
    return "standings";
  }
  if (location.section === "article") {
    return "news";
  }
  return location.section;
}

export function useLocation(): AppLocation {
  return parseAppPath(usePathname() ?? "");
}
