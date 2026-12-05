"use client";

import { useMemo, useState, type ReactNode } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/app-shell/page-header";
import { GlassIconButton } from "@/components/common/glass-button";
import { EmptyState } from "@/components/common/empty-state";
import { PlatformDot } from "@/components/videos/platform-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useLibrary } from "@/lib/store/library";
import { useNow } from "@/hooks/use-now";
import { getPlatform } from "@/lib/platforms";
import { pluralize } from "@/lib/videos";
import { formatDuration } from "@/lib/watch-stats";
import {
  computeRecap,
  defaultRecapOffset,
  formatWeek,
  hasActivity,
  longShare,
  weekOf,
  type WeeklyRecap,
} from "@/lib/weekly-recap";
import { cn } from "@/lib/utils";

/** Semaines consultables en arrière (l'historique du temps passé en garde un peu plus). */
const MAX_WEEKS_BACK = 12;
const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const DAY_INITIALS = ["L", "M", "M", "J", "V", "S", "D"];

export function RecapView() {
  const status = useLibrary((s) => s.status);
  const videos = useLibrary((s) => s.videos);
  const now = useNow();
  const [chosen, setChosen] = useState<number | null>(null);
  const offset = chosen ?? (now ? defaultRecapOffset(now) : 0);
  const ready = status === "ready" && now > 0;

  const recap = useMemo(
    () => (ready ? computeRecap(videos, weekOf(now, offset), now) : null),
    [ready, videos, now, offset],
  );
  const previous = useMemo(
    () => (ready ? computeRecap(videos, weekOf(now, offset - 1), now) : null),
    [ready, videos, now, offset],
  );

  return (
    <>
      <PageHeader
        back={{ href: "/library", label: "Bibliothèque" }}
        title="Ma semaine"
        subtitle={recap ? `${formatWeek(recap.week)}${offset === 0 ? " · en cours" : ""}` : " "}
        showSearch={false}
        actions={
          <div className="flex gap-2">
            <GlassIconButton
              aria-label="Semaine précédente"
              disabled={!ready || offset <= -MAX_WEEKS_BACK}
              onClick={() => setChosen(offset - 1)}
              className="disabled:opacity-40"
            >
              <ChevronLeft />
            </GlassIconButton>
            <GlassIconButton
              aria-label="Semaine suivante"
              disabled={!ready || offset >= 0}
              onClick={() => setChosen(offset + 1)}
              className="disabled:opacity-40"
            >
              <ChevronRight />
            </GlassIconButton>
          </div>
        }
      />

      {!recap ? (
        <div aria-hidden className="flex flex-col gap-3">
          <Skeleton className="h-20 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-40 rounded-2xl" />
        </div>
      ) : !hasActivity(recap) ? (
        <EmptyState
          icon={CalendarDays}
          title="Une semaine calme"
          description="Rien de gardé, regardé ni laissé filer pendant cette semaine."
        />
      ) : (
        <div className="flex flex-col gap-3 pb-4">
          <div className="grid grid-cols-3 gap-2">
            <Tile value={recap.saved} label={recap.saved > 1 ? "gardés" : "gardé"} />
            <Tile value={recap.watched} label={recap.watched > 1 ? "regardés" : "regardé"} />
            <Tile value={recap.letGo} label={recap.letGo > 1 ? "laissés filer" : "laissé filer"} />
          </div>

          <Card title="Formats regardés">
            <FormatSplit recap={recap} previous={previous} />
          </Card>

          <Card title="Jour par jour">
            <DayBars key={recap.week.key} byDay={recap.byDay} />
          </Card>

          <Card title="Temps dans les apps">
            <TimeBars recap={recap} />
          </Card>

          <p className="pt-3 text-center text-sm text-muted-foreground">Good things can wait.</p>
        </div>
      )}
    </>
  );
}

function Tile({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-2xl bg-card px-3 py-3 shadow-card ring-1 ring-border/70">
      <p className="text-[28px] leading-none font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1.5 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-card p-4 shadow-card ring-1 ring-border/70">
      <h2 className="text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Muted({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

/** Formats longs face aux courts : une barre en deux parts, chacune nommée. */
function FormatSplit({ recap, previous }: { recap: WeeklyRecap; previous: WeeklyRecap | null }) {
  const { watched, long } = recap;
  if (!watched) return <Muted>Rien regardé cette semaine.</Muted>;
  const short = watched - long;
  const share = longShare(recap) ?? 0;
  const before = previous ? longShare(previous) : null;
  return (
    <>
      <div
        role="img"
        aria-label={`${pluralize(long, "format long", "formats longs")} et ${pluralize(short, "format court", "formats courts")} regardés`}
        className="flex h-3 gap-[2px]"
      >
        {long ? <span className="min-w-1.5 rounded-[4px] bg-foreground" style={{ flex: `${long} 1 0` }} /> : null}
        {short ? <span className="min-w-1.5 rounded-[4px] bg-foreground/25" style={{ flex: `${short} 1 0` }} /> : null}
      </div>
      <div className="mt-2.5 flex justify-between gap-3 text-sm">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-[3px] bg-foreground" />
          Longs <span className="font-medium tabular-nums">{long}</span>
          <span className="text-muted-foreground tabular-nums">· {share} %</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="size-2.5 rounded-[3px] bg-foreground/25" />
          Courts <span className="font-medium tabular-nums">{short}</span>
          <span className="text-muted-foreground tabular-nums">· {100 - share} %</span>
        </span>
      </div>
      {before !== null ? (
        <p className="mt-2 text-xs text-muted-foreground">Semaine précédente : {before} % de formats longs.</p>
      ) : null}
    </>
  );
}

/** Contenus regardés par jour. Le jour touché (par défaut le plus chargé) est détaillé. */
function DayBars({ byDay }: { byDay: number[] }) {
  const max = Math.max(...byDay);
  const [selected, setSelected] = useState<number | null>(null);
  if (!max) return <Muted>Rien regardé cette semaine.</Muted>;
  const shown = selected ?? byDay.indexOf(max);
  return (
    <>
      <p className="text-sm" aria-live="polite">
        <span className="font-medium">{DAYS[shown]}</span>
        <span className="text-muted-foreground"> · {pluralize(byDay[shown], "contenu regardé", "contenus regardés")}</span>
      </p>
      <div className="mt-3 grid h-24 grid-cols-7 items-end gap-2">
        {byDay.map((count, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setSelected(i)}
            aria-label={`${DAYS[i]} : ${pluralize(count, "contenu regardé", "contenus regardés")}`}
            aria-pressed={shown === i}
            className="flex h-full items-end justify-center outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span
              className={cn(
                "w-full max-w-8 rounded-t-[4px] transition-colors",
                !count ? "bg-border" : shown === i ? "bg-foreground" : "bg-foreground/30",
              )}
              style={{ height: count ? `${Math.max(8, (count / max) * 100)}%` : "2px" }}
            />
          </button>
        ))}
      </div>
      <div aria-hidden className="mt-1.5 grid grid-cols-7 gap-2 text-center text-[11px] text-muted-foreground">
        {DAY_INITIALS.map((d, i) => (
          <span key={i} className={cn(shown === i && "font-semibold text-foreground")}>
            {d}
          </span>
        ))}
      </div>
    </>
  );
}

/** Temps passé dans chaque app après ouverture d'un lien depuis tmrw (cet appareil). */
function TimeBars({ recap }: { recap: WeeklyRecap }) {
  const { time, totalTime, mirrors } = recap;
  return (
    <>
      {time.length ? (
        <>
          <p className="text-sm">
            <span className="font-medium">{formatDuration(totalTime)}</span>
            <span className="text-muted-foreground"> au total</span>
          </p>
          <ul className="mt-3 flex flex-col gap-2.5">
            {time.map(({ platform, ms }) => (
              <li key={platform} className="grid grid-cols-[6.5rem_1fr_3.75rem] items-center gap-2.5 text-sm">
                <span className="flex min-w-0 items-center gap-1.5">
                  <PlatformDot platform={platform} />
                  <span className="truncate">{getPlatform(platform).label}</span>
                </span>
                <span
                  className="h-2.5 rounded-[4px] bg-foreground"
                  style={{ width: `${Math.max(4, (ms / time[0].ms) * 100)}%` }}
                />
                <span className="text-right text-muted-foreground tabular-nums">{formatDuration(ms)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Muted>Aucun temps mesuré cette semaine.</Muted>
      )}
      {mirrors ? (
        <p className="mt-3 text-sm">
          {mirrors === 1 ? "Une fois" : `${mirrors} fois`}, un contenu court s’est prolongé au-delà de 5 min.
        </p>
      ) : null}
      <p className="mt-3 text-xs text-muted-foreground">
        Mesuré sur cet appareil : le temps passé dans l’app après avoir ouvert un lien depuis tmrw.
      </p>
    </>
  );
}
