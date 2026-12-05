"use client";

import { getPlatform } from "@/lib/platforms";
import type { Platform } from "@/types";

/**
 * Statistiques de visionnage sur cet appareil (localStorage), jour par jour :
 * temps passé dans l'app d'origine (Instagram, Spotify…) après ouverture d'un
 * lien, et « miroirs » (retours après un long détour, voir open-tracking).
 * Gardées quelques semaines pour le bilan de la semaine.
 */

const HISTORY_KEY = "reelqueue:watch-history:v1";
/** Ancien format : le temps du seul jour en cours. Repris dans l'historique. */
const LEGACY_TIME_KEY = "reelqueue:watch-time:v2";
const MILESTONE_KEY = "reelqueue:watch-milestone:v1";
/** Au-delà, le téléphone a sans doute été posé : on ne compte pas plus. */
const MAX_COUNTED_AWAY_MS = 30 * 60_000;
/** Historique conservé (jours). */
const KEEP_DAYS = 100;

export type TimeByPlatform = Partial<Record<Platform, number>>;

interface DayStats {
  time?: TimeByPlatform;
  /** Retours après un long détour (contenu court, absence de plusieurs minutes). */
  mirrors?: number;
}

type History = Record<string, DayStats>;

/** Jour local (AAAA-MM-JJ). */
export function dayKey(time: number = Date.now()): string {
  const d = new Date(time);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function readHistory(): History {
  let history: History = {};
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "null") as unknown;
    if (raw && typeof raw === "object" && !Array.isArray(raw)) history = raw as History;
    // Reprise de l'ancien format (un seul jour).
    const legacy = JSON.parse(localStorage.getItem(LEGACY_TIME_KEY) ?? "null") as {
      day?: string;
      value?: TimeByPlatform;
    } | null;
    if (legacy?.day && legacy.value) {
      const day = (history[legacy.day] ??= {});
      day.time = mergeTime(day.time ?? {}, legacy.value);
      localStorage.removeItem(LEGACY_TIME_KEY);
      writeHistory(history);
    }
  } catch {
    /* stockage indisponible ou illisible : historique vide */
  }
  return history;
}

function writeHistory(history: History) {
  const oldest = dayKey(Date.now() - KEEP_DAYS * 86_400_000);
  for (const day of Object.keys(history)) if (day < oldest) delete history[day];
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    // Stockage indisponible : les rappels s'afficheront simplement sans durée.
  }
}

function mergeTime(a: TimeByPlatform, b: TimeByPlatform): TimeByPlatform {
  const out: TimeByPlatform = { ...a };
  for (const [platform, ms] of Object.entries(b) as [Platform, number][]) {
    out[platform] = (out[platform] ?? 0) + (ms ?? 0);
  }
  return out;
}

function updateToday(change: (day: DayStats) => void) {
  const history = readHistory();
  change((history[dayKey()] ??= {}));
  writeHistory(history);
}

/** Temps passé hors de tmrw après l'ouverture d'un lien (voir open-tracking). */
export function addWatchTime(ms: number, platform: Platform) {
  updateToday((day) => {
    day.time = mergeTime(day.time ?? {}, { [platform]: Math.min(ms, MAX_COUNTED_AWAY_MS) });
  });
}

/** Un retour après un long détour (voir open-tracking). */
export function recordMirror() {
  updateToday((day) => {
    day.mirrors = (day.mirrors ?? 0) + 1;
  });
}

/** Temps et miroirs cumulés entre deux instants (jours locaux, fin exclue). */
export function statsBetween(start: number, end: number): { time: TimeByPlatform; mirrors: number } {
  const history = readHistory();
  const from = dayKey(start);
  const to = dayKey(end - 1);
  let time: TimeByPlatform = {};
  let mirrors = 0;
  for (const [day, stats] of Object.entries(history)) {
    if (day < from || day > to) continue;
    time = mergeTime(time, stats.time ?? {});
    mirrors += stats.mirrors ?? 0;
  }
  return { time, mirrors };
}

/** Temps passé aujourd'hui dans une app (après ouverture depuis tmrw). */
export function timeTodayOn(platform: Platform): number {
  return readHistory()[dayKey()]?.time?.[platform] ?? 0;
}

/** Durée lisible : « 45 min », « 1 h 05 ». */
export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
}

/** « Environ 12 min passées dans Instagram et Spotify » (null si moins d'une minute). */
export function describeWatchTimeToday(): string | null {
  const times = readHistory()[dayKey()]?.time ?? {};
  const entries = Object.entries(times).filter(([, ms]) => (ms ?? 0) > 0) as [Platform, number][];
  const total = entries.reduce((sum, [, ms]) => sum + ms, 0);
  if (Math.round(total / 60_000) < 1) return null;
  const labels = entries
    .sort((a, b) => b[1] - a[1])
    .map(([platform]) => (platform === "other" ? null : getPlatform(platform).label))
    .filter((label): label is string => Boolean(label));
  const where = labels.length
    ? ` dans ${labels.length > 1 ? `${labels.slice(0, -1).join(", ")} et ${labels.at(-1)}` : labels[0]}`
    : " hors de tmrw";
  return `Environ ${formatDuration(total)} passées${where}.`;
}

function readDailyNumber(key: string): number {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "null") as { day?: string; value?: number } | null;
    return raw?.day === dayKey() && typeof raw.value === "number" ? raw.value : 0;
  } catch {
    return 0;
  }
}

export function lastMilestoneToday(): number {
  return readDailyNumber(MILESTONE_KEY);
}

export function setMilestoneToday(value: number) {
  try {
    localStorage.setItem(MILESTONE_KEY, JSON.stringify({ day: dayKey(), value }));
  } catch {
    /* stockage indisponible */
  }
}
