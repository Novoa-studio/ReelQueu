"use client";

import { useEffect } from "react";

/**
 * Habillage système sombre tant que `active` (mode cinéma) : couleur de thème
 * noire (iOS s'en sert pour la zone de l'heure et son fondu, et passe l'heure
 * en blanc) et color-scheme sombre. Les valeurs d'origine sont restaurées.
 */
export function useDarkChrome(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const previous = metas.map((meta) => meta.content);
    const root = document.documentElement;
    const previousScheme = root.style.colorScheme;
    metas.forEach((meta) => (meta.content = "#000000"));
    root.style.colorScheme = "dark";
    return () => {
      metas.forEach((meta, i) => (meta.content = previous[i]));
      root.style.colorScheme = previousScheme;
    };
  }, [active]);
}
