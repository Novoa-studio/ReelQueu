"use client";

import { useEffect } from "react";
import { Moon } from "lucide-react";
import { toast } from "sonner";
import { useUI } from "@/lib/store/ui";

/** Absent au moins aussi longtemps : la pause est prise, on rouvre l'app normalement. */
const PAUSE_TAKEN_MS = 60_000;

/**
 * Écran « Bonne pause » après « Faire une pause ». Une app web (comme une app
 * native sur iPhone) ne peut pas se fermer elle-même : on masque tout le
 * contenu et on indique le geste pour quitter. De retour après une vraie
 * pause, l'écran disparaît tout seul. Monté une seule fois (ShellRuntime).
 */
export function PauseScreen() {
  const active = useUI((s) => s.pauseScreen);
  const endPause = useUI((s) => s.endPause);

  useEffect(() => {
    if (!active) return;
    // Rien par-dessus la pause : les notifications en cours disparaissent.
    toast.dismiss();
    // Fermeture possible dans certains contextes (fenêtre ouverte par script) ; sans effet ailleurs.
    try {
      window.close();
    } catch {
      /* ignoré */
    }
    let hiddenAt: number | null = document.visibilityState === "hidden" ? Date.now() : null;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
      } else if (hiddenAt !== null && Date.now() - hiddenAt >= PAUSE_TAKEN_MS) {
        endPause();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [active, endPause]);

  if (!active) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
      className="fixed inset-0 z-[90] flex flex-col items-center justify-center overflow-hidden bg-background px-8 pt-[env(safe-area-inset-top)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)] text-center animate-in fade-in-0 duration-500"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(60% 45% at 50% 30%, color-mix(in oklch, var(--brand) 28%, transparent), transparent 75%), radial-gradient(50% 40% at 85% 95%, var(--ambient-c), transparent 70%)",
        }}
      />
      <div className="relative flex flex-1 flex-col items-center justify-center">
        <div className="flex size-20 items-center justify-center rounded-full bg-brand-soft text-brand shadow-float">
          <Moon className="size-9" />
        </div>
        <h1 id="pause-title" className="mt-6 text-[28px] leading-tight font-bold tracking-[-0.02em]">
          Bonne pause
        </h1>
        <p className="mt-3 max-w-xs text-[15px] leading-relaxed text-muted-foreground">
          Vos vidéos vous attendront. Pour quitter ReelQueue, balayez vers le haut depuis le bas de l’écran.
        </p>
      </div>
      <div className="relative flex flex-col items-center gap-5">
        {/* Rappel visuel du geste d'iOS pour quitter une app. */}
        <span aria-hidden className="h-1 w-24 animate-pulse rounded-full bg-foreground/25" />
        <button
          type="button"
          onClick={endPause}
          className="rounded-full px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Revenir à ReelQueue
        </button>
      </div>
    </div>
  );
}
