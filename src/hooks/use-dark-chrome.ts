"use client";

import { useEffect } from "react";

/**
 * Zone de l'heure noire tant que `active` (mode cinéma), même en thème clair.
 *
 * iOS 26 ne tient plus compte de theme-color : il colore la zone de l'heure
 * d'après le fond de html/body, ou d'après un élément fixe collé en haut de
 * l'écran (ici le voile derrière l'heure, [data-status-veil]). On masque donc
 * ce voile et on passe le fond de la page au noir ; theme-color et
 * color-scheme suivent pour les autres navigateurs. Tout est restauré ensuite.
 */
export function useDarkChrome(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    const body = document.body;
    const veil = document.querySelector<HTMLElement>("[data-status-veil]");
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const previous = {
      rootBg: root.style.backgroundColor,
      bodyBg: body.style.backgroundColor,
      scheme: root.style.colorScheme,
      veil: veil?.style.display ?? "",
      metas: metas.map((meta) => meta.content),
    };
    // L'app reste dessinée sous le mode cinéma alors qu'elle est invisible : on la masque
    // (moins de mémoire graphique sur iPhone, voir [data-app-shell] dans globals.css).
    root.dataset.cinema = "";
    root.style.backgroundColor = "#000";
    body.style.backgroundColor = "#000";
    root.style.colorScheme = "dark";
    if (veil) veil.style.display = "none";
    metas.forEach((meta) => (meta.content = "#000000"));
    return () => {
      delete root.dataset.cinema;
      root.style.backgroundColor = previous.rootBg;
      body.style.backgroundColor = previous.bodyBg;
      root.style.colorScheme = previous.scheme;
      if (veil) veil.style.display = previous.veil;
      metas.forEach((meta, i) => (meta.content = previous.metas[i]));
    };
  }, [active]);
}
