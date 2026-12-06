"use client";

import Image from "next/image";
import { useState, type CSSProperties } from "react";

export interface BadgeColors {
  background: string;
  foreground: string;
}

interface EmblemProps {
  /** Remote image URL; null or undefined means "no image available". */
  src: string | null | undefined;
  /** Accessible name of what the emblem depicts. Pass an empty string when the name is printed right next to it. */
  alt: string;
  /** Text shown on the fallback badge, e.g. a three-letter club code. */
  initials: string;
  colors: BadgeColors;
  /** `title` of the fallback badge, so hovering still reveals the full name. */
  title?: string;
  /** Rendered size in CSS pixels. */
  size?: number;
  /** Load immediately instead of when scrolled into view. Use for above-the-fold emblems. */
  priority?: boolean;
  /**
   * Draw the image on a small white tile. League logos are dark marks on
   * transparency, and all but vanish on the app's dark surfaces.
   */
  onLightTile?: boolean;
  className?: string;
}

/**
 * A club crest or league logo. When the image is missing or fails to load, an
 * initials badge in the owner's colours takes its place.
 */
export function Emblem({ src, alt, initials, colors, title, size = 32, priority, onLightTile = false, className }: EmblemProps) {
  const [failed, setFailed] = useState(false);
  const box: CSSProperties = { width: size, height: size };
  // Without an accessible name the emblem is decorative: no title either, or
  // assistive technology would announce it and duplicate the adjacent label.
  const tooltip = alt ? title : undefined;
  const fallback = (
    <span
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      title={tooltip}
      aria-hidden={alt ? undefined : true}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-md border font-bold uppercase tracking-tight ${className ?? ""}`}
      style={{
        ...box,
        backgroundColor: colors.background,
        color: colors.foreground,
        borderColor: "color-mix(in srgb, #000 18%, transparent)",
        fontSize: Math.max(9, Math.round(size * 0.34)),
      }}
    >
      {initials}
    </span>
  );

  if (!src || failed) {
    return fallback;
  }
  return (
    <Image
      src={src}
      alt={alt}
      title={tooltip}
      width={size * 2}
      height={size * 2}
      sizes={`${size}px`}
      priority={priority}
      onError={() => setFailed(true)}
      className={`shrink-0 rounded-md object-contain ${onLightTile ? "bg-white ring-1 ring-black/10" : ""} ${className ?? ""}`}
      style={onLightTile ? { ...box, padding: Math.max(1, Math.round(size * 0.08)) } : box}
    />
  );
}
