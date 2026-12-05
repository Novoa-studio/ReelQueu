import type { Platform, Video } from "@/types";
import { isLetGo, isLongForm, isSeen, LET_GO_AFTER_DAYS, PLATFORM_ORDER } from "@/lib/videos";
import { dayKey, statsBetween } from "@/lib/watch-stats";

/**
 * Bilan de la semaine (lundi → dimanche, heure locale) : ce qui a été gardé,
 * regardé, laissé filer, la part de formats longs, et le temps passé dans
 * les apps ouvertes depuis tmrw (mesuré sur cet appareil). Un constat, pas
 * une note.
 */

const DAY_MS = 86_400_000;

export interface Week {
  /** Lundi 0 h (local). */
  start: number;
  /** Lundi suivant 0 h (exclu). */
  end: number;
  /** Lundi au format AAAA-MM-JJ. */
  key: string;
}

/** Semaine contenant `time`, décalée de `offset` semaines (−1 : la précédente). */
export function weekOf(time: number, offset = 0): Week {
  const d = new Date(time);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offset * 7);
  const start = d.getTime();
  d.setDate(d.getDate() + 7);
  return { start, end: d.getTime(), key: dayKey(start) };
}

/**
 * Semaine dont on propose le bilan : le dimanche, celle qui s'achève ; le
 * lundi, celle qui vient de finir. Les autres jours, rien.
 */
export function recapWeekToOffer(now: number): Week | null {
  const day = new Date(now).getDay();
  if (day === 0) return weekOf(now);
  if (day === 1) return weekOf(now, -1);
  return null;
}

/** Décalage par défaut de la page bilan : le lundi, la semaine écoulée. */
export function defaultRecapOffset(now: number): number {
  return new Date(now).getDay() === 1 ? -1 : 0;
}

export interface WeeklyRecap {
  week: Week;
  saved: number;
  watched: number;
  letGo: number;
  /** Formats longs parmi les contenus regardés (le reste : courts). */
  long: number;
  /** Contenus regardés, du lundi au dimanche. */
  byDay: number[];
  /** Temps par app, du plus long au plus court (au moins une minute). */
  time: { platform: Platform; ms: number }[];
  totalTime: number;
  /** Contenus courts qui se sont prolongés (miroirs au retour). */
  mirrors: number;
}

function within(iso: string | null, week: Week): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  return t >= week.start && t < week.end;
}

export function computeRecap(videos: Video[], week: Week, now: number): WeeklyRecap {
  let saved = 0;
  let watched = 0;
  let letGo = 0;
  let long = 0;
  const byDay = [0, 0, 0, 0, 0, 0, 0];
  for (const video of videos) {
    if (within(video.added_at, week)) saved += 1;
    if (isSeen(video) && video.viewed_at && within(video.viewed_at, week)) {
      watched += 1;
      if (isLongForm(video)) long += 1;
      byDay[(new Date(video.viewed_at).getDay() + 6) % 7] += 1;
    }
    // Laissée filer pendant la semaine : ses 30 jours se sont écoulés dedans.
    if (isLetGo(video, now)) {
      const at = Date.parse(video.added_at) + LET_GO_AFTER_DAYS * DAY_MS;
      if (at >= week.start && at < week.end) letGo += 1;
    }
  }
  const stats = statsBetween(week.start, week.end);
  const time = PLATFORM_ORDER.map((platform) => ({ platform, ms: stats.time[platform] ?? 0 }))
    .filter((entry) => entry.ms >= 60_000)
    .sort((a, b) => b.ms - a.ms);
  return {
    week,
    saved,
    watched,
    letGo,
    long,
    byDay,
    time,
    totalTime: time.reduce((sum, entry) => sum + entry.ms, 0),
    mirrors: stats.mirrors,
  };
}

/** Part de formats longs (0–100), ou null si rien n'a été regardé. */
export function longShare(recap: WeeklyRecap): number | null {
  return recap.watched ? Math.round((recap.long / recap.watched) * 100) : null;
}

export function hasActivity(recap: WeeklyRecap): boolean {
  return recap.saved + recap.watched + recap.letGo > 0 || recap.totalTime > 0;
}

/** « 30 nov. – 6 déc. » */
export function formatWeek(week: Week): string {
  const fmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
  return `${fmt.format(week.start)} – ${fmt.format(week.end - DAY_MS / 2)}`;
}
