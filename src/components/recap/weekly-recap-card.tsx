"use client";

import { useMemo } from "react";
import Link from "next/link";
import { CalendarDays, ChevronRight, X } from "lucide-react";
import { useLibrary } from "@/lib/store/library";
import { useUI } from "@/lib/store/ui";
import { useNow } from "@/hooks/use-now";
import { pluralize } from "@/lib/videos";
import { computeRecap, hasActivity, longShare, recapWeekToOffer } from "@/lib/weekly-recap";

/**
 * « Votre semaine » : le dimanche (et le lundi, pour la semaine écoulée), une
 * carte discrète en tête de la file mène au bilan. Fermée ou ouverte, elle
 * ne revient pas avant la semaine suivante.
 */
export function WeeklyRecapCard() {
  const status = useLibrary((s) => s.status);
  const videos = useLibrary((s) => s.videos);
  const dismissed = useUI((s) => s.recapDismissedWeek);
  const dismiss = useUI((s) => s.dismissRecap);
  const now = useNow();

  const recap = useMemo(() => {
    const week = status === "ready" && now ? recapWeekToOffer(now) : null;
    return week ? computeRecap(videos, week, now) : null;
  }, [status, videos, now]);

  if (!recap || dismissed === recap.week.key || !hasActivity(recap)) return null;

  const share = longShare(recap);
  const summary = recap.watched
    ? `${pluralize(recap.watched, "regardé", "regardés")}${share !== null ? ` · ${share} % de formats longs` : ""}`
    : pluralize(recap.saved, "gardé", "gardés");
  const seen = () => dismiss(recap.week.key);

  return (
    <div className="mb-3 flex items-center gap-3 rounded-2xl bg-card p-3 shadow-card ring-1 ring-border/70 animate-in fade-in-0">
      <Link href="/recap" onClick={seen} className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-foreground text-background">
          <CalendarDays className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium">Votre semaine</span>
          <span data-testid="recap-summary" className="block text-sm leading-snug text-muted-foreground">
            {summary}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </Link>
      <button
        type="button"
        onClick={seen}
        aria-label="Masquer le bilan de la semaine"
        className="-mr-1 flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
