"use client";

/**
 * Statistiques de visionnage du jour, sur cet appareil (localStorage) :
 * temps passé dans l'app d'origine après ouverture d'un Reel, et dernier
 * palier de rappel affiché (« Vous avez regardé 5 Reels aujourd'hui »).
 */

const TIME_KEY = "reelqueue:watch-time:v1";
const MILESTONE_KEY = "reelqueue:watch-milestone:v1";
/** Au-delà, le téléphone a sans doute été posé : on ne compte pas plus. */
const MAX_COUNTED_AWAY_MS = 30 * 60_000;

/** Jour local (AAAA-MM-JJ). */
export function dayKey(time: number = Date.now()): string {
  const d = new Date(time);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function readDaily(key: string): number {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "null") as { day?: string; value?: number } | null;
    return raw?.day === dayKey() && typeof raw.value === "number" ? raw.value : 0;
  } catch {
    return 0;
  }
}

function writeDaily(key: string, value: number) {
  try {
    localStorage.setItem(key, JSON.stringify({ day: dayKey(), value }));
  } catch {
    // Stockage indisponible : le rappel s'affichera simplement sans durée.
  }
}

/** Temps passé hors de ReelQueue après l'ouverture d'un Reel (voir open-tracking). */
export function addWatchTime(ms: number) {
  writeDaily(TIME_KEY, readDaily(TIME_KEY) + Math.min(ms, MAX_COUNTED_AWAY_MS));
}

export function watchTimeToday(): number {
  return readDaily(TIME_KEY);
}

export function lastMilestoneToday(): number {
  return readDaily(MILESTONE_KEY);
}

export function setMilestoneToday(value: number) {
  writeDaily(MILESTONE_KEY, value);
}
