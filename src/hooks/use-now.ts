"use client";

import { useSyncExternalStore } from "react";

/**
 * Horloge partagée, arrondie à la minute (« laisser filer », « aujourd'hui »).
 * Une seule minuterie pour tous les composants ; 0 pendant le prérendu.
 */
const MINUTE = 60_000;
let now = 0;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

const read = () => Math.floor(Date.now() / MINUTE) * MINUTE;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    timer = setInterval(() => {
      const next = read();
      if (next === now) return;
      now = next;
      listeners.forEach((l) => l());
    }, 15_000);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) clearInterval(timer);
  };
}

function getSnapshot() {
  if (!now) now = read();
  return now;
}

export function useNow(): number {
  return useSyncExternalStore(subscribe, getSnapshot, () => 0);
}
