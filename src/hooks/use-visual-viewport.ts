"use client";

import { useSyncExternalStore } from "react";

/**
 * Zone réellement visible à l'écran, clavier compris (API visualViewport).
 *
 * Sur iPhone, le clavier ne redimensionne pas la page : il la recouvre, et iOS
 * peut faire glisser la zone visible vers le bas pour montrer le champ actif.
 * Un élément fixé avec `bottom: inset` se pose juste au-dessus du clavier,
 * que iOS ait fait glisser la vue ou non.
 */
export interface VisualViewportState {
  /** Hauteur du clavier (0 quand il est fermé). */
  keyboard: number;
  /** Distance entre le bas de la page et le bas de la zone visible, glissement compris. */
  inset: number;
  /** Hauteur visible, en px CSS. */
  height: number;
}

const CLOSED: VisualViewportState = { keyboard: 0, inset: 0, height: 0 };
/** En dessous, ce n'est pas le clavier (arrondis, barre d'outils du navigateur). */
const KEYBOARD_MIN = 80;

let snapshot = CLOSED;

function read(): VisualViewportState {
  const vv = window.visualViewport;
  if (!vv) return CLOSED;
  const covered = Math.round(window.innerHeight - vv.height);
  const keyboard = covered >= KEYBOARD_MIN ? covered : 0;
  const inset = keyboard ? Math.max(0, Math.round(covered - vv.offsetTop)) : 0;
  const height = Math.round(vv.height);
  if (keyboard !== snapshot.keyboard || inset !== snapshot.inset || height !== snapshot.height) {
    snapshot = { keyboard, inset, height };
  }
  return snapshot;
}

function subscribe(onChange: () => void) {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  vv.addEventListener("resize", onChange);
  vv.addEventListener("scroll", onChange);
  return () => {
    vv.removeEventListener("resize", onChange);
    vv.removeEventListener("scroll", onChange);
  };
}

export function useVisualViewport(): VisualViewportState {
  return useSyncExternalStore(subscribe, read, () => CLOSED);
}
