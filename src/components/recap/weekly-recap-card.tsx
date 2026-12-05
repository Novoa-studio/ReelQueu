"use client";

import { useMemo } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, X } from "lucide-react";
import { useLibrary } from "@/lib/store/library";
import { useUI } from "@/lib/store/ui";
import { useNow } from "@/hooks/use-now";
import { pluralize } from "@/lib/videos";
import { computeRecap, longShare, recapWeekToShow, weekOf } from "@/lib/weekly-recap";

/**
 * « Ma semaine » : une carte en tête de la Bibliothèque, tous les jours, qui mène au
 * bilan (la semaine en cours ; le lundi, celle qui vient de finir). La croix
 * la masque jusqu'à la semaine suivante ; le bilan reste aussi accessible
 * depuis le compteur du jour et Compte et réglages.
 */
export function WeeklyRecapCard() {
  const status = useLibrary((s) => s.status);
  const videos = useLibrary((s) => s.videos);
  const dismissed = useUI((s) => s.recapDismissedWeek);
  const dismiss = useUI((s) => s.dismissRecap);
  const now = useNow();

  const recap = useMemo(
    () => (status === "ready" && now ? computeRecap(videos, recapWeekToShow(now), now) : null),
    [status, videos, now],
  );
  if (!recap) return null;
  // Masquée pour la semaine en cours (et pour le bilan de celle-ci, le lundi suivant).
  const current = weekOf(now).key;
  if (dismissed === current || dismissed === recap.week.key) return null;

  const share = longShare(recap);
  const summary = recap.watched
    ? `${pluralize(recap.watched, "regardé", "regardés")}${share !== null ? ` · ${share} % de formats longs` : ""}`
    : recap.saved
      ? pluralize(recap.saved, "gardé", "gardés")
      : "Rien de regardé pour l’instant";
  const ended = recap.week.key !== current;

  return (
    <div className="mb-3 flex items-center gap-3 rounded-2xl bg-card p-3 shadow-card ring-1 ring-border/70 animate-in fade-in-0">
      <Link href="/library/recap" className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-foreground text-background">
          <CalendarDays className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{ended ? "Ma semaine passée" : "Ma semaine"}</span>
          <span data-testid="recap-summary" className="block text-sm leading-snug text-muted-foreground">
            {summary}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </Link>
      <button
        type="button"
        onClick={() => dismiss(current)}
        aria-label="Masquer « Ma semaine » jusqu’à la semaine prochaine"
        className="-mr-1 flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
