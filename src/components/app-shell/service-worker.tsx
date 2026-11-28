"use client";

import { useEffect } from "react";

/**
 * Enregistre le service worker (public/sw.js) : ouverture rapide et
 * consultation hors ligne. En production seulement, une fois la page chargée
 * pour ne pas concurrencer le premier affichage.
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const register = () => {
      // updateViaCache: "none" : chaque nouvelle version de sw.js est détectée aussitôt.
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
        // Navigation privée stricte, stockage indisponible : l'app fonctionne sans.
      });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);
  return null;
}
