"use client";

import { useEffect, useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Hourglass } from "lucide-react";
import type { Video } from "@/types";
import { useLibrary } from "@/lib/store/library";
import { useUI } from "@/lib/store/ui";
import { describeWatchTimeToday, lastMilestoneToday, setMilestoneToday } from "@/lib/watch-stats";
import { isViewedToday } from "@/lib/videos";

/** Un rappel tous les 5 Reels regardés dans la journée. */
const EVERY = 5;

function viewedToday(videos: Video[]): number {
  return videos.filter((v) => isViewedToday(v)).length;
}

/**
 * « Vous avez regardé 5 Reels aujourd'hui » : un point d'arrêt doux, sans
 * rien bloquer. Ne s'affiche qu'au franchissement d'un palier pendant
 * l'utilisation (pas à l'ouverture de l'app), une fois par palier et par jour.
 * Monté une seule fois (ShellRuntime).
 */
export function WatchMilestone() {
  const [shown, setShown] = useState<{ count: number; time: string | null } | null>(null);
  const startPause = useUI((s) => s.startPause);

  useEffect(() => {
    const initial = useLibrary.getState();
    let previous: number | null = initial.status === "ready" ? viewedToday(initial.videos) : null;
    return useLibrary.subscribe((state) => {
      if (state.status !== "ready") return;
      const count = viewedToday(state.videos);
      // Premier chargement : point de départ, pas de rappel.
      if (previous === null) {
        previous = count;
        return;
      }
      const milestone = Math.floor(count / EVERY) * EVERY;
      const enabled = useUI.getState().showMilestones;
      if (enabled && count > previous && milestone >= EVERY && previous < milestone && milestone > lastMilestoneToday()) {
        setMilestoneToday(milestone);
        // Le miroir au retour est déjà affiché : pas un second message par-dessus.
        if (!useUI.getState().mirror) setShown({ count, time: describeWatchTimeToday() });
      }
      previous = count;
    });
  }, []);

  return (
    <DialogPrimitive.Root open={shown !== null} onOpenChange={(open) => !open && setShown(null)}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/30 backdrop-blur-sm data-open:animate-in data-open:fade-in-0" />
        <DialogPrimitive.Content className="glass fixed top-[42%] left-1/2 z-[60] w-[min(21rem,calc(100%-2.5rem))] -translate-x-1/2 -translate-y-1/2 rounded-[28px] px-6 pt-7 pb-5 text-center shadow-float outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95">
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-brand-soft text-brand">
            <Hourglass className="size-6" />
          </div>
          <DialogPrimitive.Title className="mt-4 text-xl leading-snug font-semibold tracking-[-0.01em]">
            Vous avez regardé {shown?.count} Reels aujourd’hui
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="mt-1.5 text-[15px] text-muted-foreground">
            {shown?.time ? `${shown.time} ` : null}
            Une petite pause ?
          </DialogPrimitive.Description>
          <div className="mt-6 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => {
                setShown(null);
                startPause();
              }}
              className="glass-brand h-11 rounded-full text-[15px] font-semibold transition-transform active:scale-[0.98]"
            >
              Faire une pause
            </button>
            <DialogPrimitive.Close className="h-11 rounded-full text-[15px] font-medium text-muted-foreground transition-colors hover:text-foreground">
              Continuer
            </DialogPrimitive.Close>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
