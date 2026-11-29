"use client";

import { Hourglass } from "lucide-react";
import { FilterChip } from "@/components/common/filter-chip";
import { PlatformDot } from "@/components/videos/platform-badge";
import { getPlatform } from "@/lib/platforms";
import type { SourceCounts, SourceFilter } from "@/lib/videos";

/**
 * Puces de la file « À regarder » : Tout, Formats longs, puis les sources de
 * la plus longue à la plus courte (Spotify, YouTube, Instagram, TikTok…).
 * Toucher la puce active revient à « Tout ».
 */
export function SourceFilterBar({
  counts,
  value,
  onChange,
}: {
  counts: SourceCounts;
  value: SourceFilter;
  onChange: (value: SourceFilter) => void;
}) {
  const toggle = (next: SourceFilter) => onChange(value === next ? "all" : next);
  // La puce active reste affichée même vidée (dernier contenu regardé) : on voit ce qui est filtré.
  const platforms =
    value !== "all" && value !== "long" && !counts.platforms.some((p) => p.platform === value)
      ? [...counts.platforms, { platform: value, count: 0 }]
      : counts.platforms;

  return (
    <div
      role="group"
      aria-label="Filtrer par source"
      className="-mx-4 flex items-center gap-1.5 overflow-x-auto px-4 scrollbar-none md:mx-0 md:flex-wrap md:px-0"
    >
      <FilterChip active={value === "all"} onClick={() => onChange("all")} count={counts.total}>
        Tout
      </FilterChip>
      {counts.long > 0 || value === "long" ? (
        <FilterChip active={value === "long"} onClick={() => toggle("long")} count={counts.long}>
          <Hourglass className="size-3.5" />
          Formats longs
        </FilterChip>
      ) : null}
      {platforms.map(({ platform, count }) => (
        <FilterChip key={platform} active={value === platform} onClick={() => toggle(platform)} count={count}>
          <PlatformDot platform={platform} />
          {getPlatform(platform).label}
        </FilterChip>
      ))}
    </div>
  );
}
