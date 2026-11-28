"use client";

import { useEffect, type RefObject } from "react";

/** Défilement cumulé dans un même sens avant de masquer ou de réafficher. */
const TOLERANCE = 12;

/**
 * Masque l'élément quand on fait défiler vers le bas, le réaffiche dès qu'on
 * remonte (comme Safari ou Instagram). Pose data-hidden="true" sur l'élément,
 * sans nouveau rendu React. Toujours visible en haut de page, en bas de page
 * (rebond d'iOS) et tant qu'un de ses champs a le focus (recherche).
 */
export function useHideOnScroll(ref: RefObject<HTMLElement | null>, enabled = true) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // De retour sur une page restée montée (Activity) : on repart visible.
    el.dataset.hidden = "false";
    if (!enabled) return;
    let lastY = window.scrollY;
    let travel = 0;
    let frame = 0;

    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      const atTop = y <= el.offsetHeight;
      const atBottom = y + window.innerHeight >= document.documentElement.scrollHeight - 2;
      if (atTop || el.contains(document.activeElement)) {
        travel = 0;
        el.dataset.hidden = "false";
        return;
      }
      if (atBottom || dy === 0) return;
      // Changement de sens : on repart de zéro.
      if (Math.sign(dy) !== Math.sign(travel)) travel = 0;
      travel += dy;
      if (travel > TOLERANCE) el.dataset.hidden = "true";
      else if (travel < -TOLERANCE) el.dataset.hidden = "false";
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [ref, enabled]);
}
