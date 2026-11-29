"use client";

import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";

/** Durée d'appui avant l'ouverture du menu (iOS : environ une demi-seconde). */
const DELAY_MS = 450;
/** La carte commence à se resserrer un peu avant, pour annoncer le menu. */
const PRESS_FEEDBACK_MS = 120;
/** Au-delà, c'est un défilement ou un glissement, pas un appui long. */
const MOVE_TOLERANCE = 8;

/** Libération de secours : le blocage ne doit jamais survivre au geste. */
const HOLD_MAX_MS = 8000;

/**
 * Bloque le défilement jusqu'au lever du doigt (le menu est ouvert sous le
 * doigt). Libéré aussi si iOS ne signale pas ce lever (app passée en
 * arrière-plan pendant l'appui…) : sinon plus rien ne défilerait, mode
 * cinéma compris.
 */
function holdTouchUntilRelease() {
  const prevent = (event: TouchEvent) => {
    if (event.cancelable) event.preventDefault();
  };
  const release = () => {
    window.clearTimeout(timer);
    window.removeEventListener("touchmove", prevent);
    window.removeEventListener("touchend", release, true);
    window.removeEventListener("touchcancel", release, true);
    window.removeEventListener("pointerup", release, true);
    window.removeEventListener("pointercancel", release, true);
    document.removeEventListener("visibilitychange", release);
  };
  const timer = window.setTimeout(release, HOLD_MAX_MS);
  window.addEventListener("touchmove", prevent, { passive: false });
  // Phase de capture : reçu même si un élément arrête la propagation.
  window.addEventListener("touchend", release, true);
  window.addEventListener("touchcancel", release, true);
  window.addEventListener("pointerup", release, true);
  window.addEventListener("pointercancel", release, true);
  document.addEventListener("visibilitychange", release);
}

/**
 * Appui long au toucher (et clic droit à la souris) sur un élément.
 * Pendant l'appui, l'élément porte data-pressing="true" (retour visuel en CSS).
 * Le clic qui suit un appui long est neutralisé (pas d'ouverture du lien).
 */
export function useLongPress<T extends HTMLElement>(onLongPress: (element: T) => void) {
  const timers = useRef<number[]>([]);
  const start = useRef<{ x: number; y: number; id: number; element: T } | null>(null);
  const fired = useRef(false);
  const callback = useRef(onLongPress);
  useEffect(() => {
    callback.current = onLongPress;
  });

  function cancel() {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    start.current?.element.removeAttribute("data-pressing");
    start.current = null;
  }

  useEffect(() => cancel, []);

  return {
    onPointerDown(event: PointerEvent<T>) {
      fired.current = false;
      if (event.pointerType === "mouse" || !event.isPrimary) return;
      cancel();
      const element = event.currentTarget;
      start.current = { x: event.clientX, y: event.clientY, id: event.pointerId, element };
      timers.current = [
        window.setTimeout(() => element.setAttribute("data-pressing", "true"), PRESS_FEEDBACK_MS),
        window.setTimeout(() => {
          cancel();
          fired.current = true;
          navigator.vibrate?.(10);
          holdTouchUntilRelease();
          callback.current(element);
        }, DELAY_MS),
      ];
    },
    onPointerMove(event: PointerEvent<T>) {
      const s = start.current;
      if (!s || s.id !== event.pointerId) return;
      if (Math.hypot(event.clientX - s.x, event.clientY - s.y) > MOVE_TOLERANCE) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu(event: MouseEvent<T>) {
      // Clic droit (ordinateur) ou appui long natif (Android) : notre menu.
      event.preventDefault();
      if (fired.current) return;
      cancel();
      fired.current = true;
      callback.current(event.currentTarget);
    },
    onClickCapture(event: MouseEvent<T>) {
      if (!fired.current) return;
      fired.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
