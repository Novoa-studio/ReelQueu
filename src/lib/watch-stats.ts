"use client";

import { getPlatform } from "@/lib/platforms";
import type { Platform } from "@/types";

/**
 * Statistiques de visionnage du jour, sur cet appareil (localStorage) :
 * temps passé dans l'app d'origine (Instagram, Spotify…) après ouverture
 * d'un lien, et dernier palier de rappel affiché.
 */

const TIME_KEY = "reelqueue:watch-time:v2";
const MILESTONE_KEY = "reelqueue:watch-milestone:v1";
/** Au-delà, le téléphone a sans doute été posé : on ne compte pas plus. */
const MAX_COUNTED_AWAY_MS = 30 * 60_000;

type Daily<T> = { day: string; value: T };
type TimeByPlatform = Partial<Record<Platform, number>>;

/** Jour local (AAAA-MM-JJ). */
export function dayKey(time: number = Date.now()): string {
  const d = new Date(time);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function readDaily<T>(key: string, empty: T): T {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "null") as Daily<T> | null;
    return raw?.day === dayKey() && raw.value !== undefined ? raw.value : empty;
  } catch {
    return empty;
  }
}

function writeDaily<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify({ day: dayKey(), value } satisfies Daily<T>));
  } catch {
    // Stockage indisponible : le rappel s'affichera simplement sans durée.
  }
}

/** Temps passé hors de ReelQueue après l'ouverture d'un lien (voir open-tracking). */
export function addWatchTime(ms: number, platform: Platform) {
  const times = readDaily<TimeByPlatform>(TIME_KEY, {});
  times[platform] = (times[platform] ?? 0) + Math.min(ms, MAX_COUNTED_AWAY_MS);
  writeDaily(TIME_KEY, times);
}

/** « Environ 12 min passées dans Instagram et Spotify » (null si moins d'une minute). */
export function describeWatchTimeToday(): string | null {
  const times = readDaily<TimeByPlatform>(TIME_KEY, {});
  const entries = Object.entries(times).filter(([, ms]) => (ms ?? 0) > 0) as [Platform, number][];
  const minutes = Math.round(entries.reduce((sum, [, ms]) => sum + ms, 0) / 60_000);
  if (minutes < 1) return null;
  const labels = entries
    .sort((a, b) => b[1] - a[1])
    .map(([platform]) => (platform === "other" ? null : getPlatform(platform).label))
    .filter((label): label is string => Boolean(label));
  const where = labels.length
    ? ` dans ${labels.length > 1 ? `${labels.slice(0, -1).join(", ")} et ${labels.at(-1)}` : labels[0]}`
    : " hors de ReelQueue";
  return `Environ ${minutes} min passées${where}.`;
}

export function lastMilestoneToday(): number {
  return readDaily<number>(MILESTONE_KEY, 0);
}

export function setMilestoneToday(value: number) {
  writeDaily(MILESTONE_KEY, value);
}
