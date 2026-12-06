"use client";

import type { Club } from "@/lib/domain/types";
import { clubBadgeColors } from "@/lib/clubs/colors";
import { crestInitials } from "@/lib/clubs/crest-fallback";
import { Emblem } from "./Emblem";

type CrestClub = Pick<Club, "id" | "name" | "shortName" | "tla" | "crestUrl">;

interface CrestProps {
  club: CrestClub;
  /** Accessible name. Defaults to the club name; pass `""` when the name is printed next to the crest. */
  alt?: string;
  /** Rendered size in CSS pixels. */
  size?: number;
  /** Load immediately instead of when scrolled into view. */
  priority?: boolean;
  className?: string;
}

/** A club's crest, or an initials badge in the club's colours when the crest is unavailable. */
export function Crest({ club, alt, size, priority, className }: CrestProps) {
  return (
    <Emblem
      src={club.crestUrl}
      alt={alt ?? club.name}
      initials={crestInitials(club)}
      colors={clubBadgeColors(club.id)}
      title={club.name}
      size={size}
      priority={priority}
      className={className}
    />
  );
}
