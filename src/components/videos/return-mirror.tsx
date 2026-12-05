"use client";

import { useMemo } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Clock3 } from "lucide-react";
import { useUI } from "@/lib/store/ui";
import { getPlatform } from "@/lib/platforms";
import { formatDuration, timeTodayOn } from "@/lib/watch-stats";

/**
 * Miroir au retour : « 14 min sur Instagram, pour un Reel ». Le piège n'est
 * pas tmrw mais l'app ouverte, où l'on continue de faire défiler. Un simple
 * constat, sans reproche, avec la même porte de sortie que les rappels.
 * Monté une seule fois (ShellRuntime) ; déclenché par open-tracking.
 */
export function ReturnMirror() {
  const mirror = useUI((s) => s.mirror);
  const close = useUI((s) => s.closeReturnMirror);
  const startPause = useUI((s) => s.startPause);
  const label = mirror ? getPlatform(mirror.platform).label : "";
  // Cumul du jour dans cette app, s'il dépasse ce seul détour.
  const today = useMemo(() => (mirror ? timeTodayOn(mirror.platform) : 0), [mirror]);
  const showToday = mirror !== null && today - mirror.awayMs >= 60_000;

  return (
    <DialogPrimitive.Root open={mirror !== null} onOpenChange={(open) => !open && close()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/30 backdrop-blur-sm data-open:animate-in data-open:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby="return-mirror-desc"
          className="glass fixed top-[42%] left-1/2 z-[60] w-[min(21rem,calc(100%-2.5rem))] -translate-x-1/2 -translate-y-1/2 rounded-[28px] px-6 pt-7 pb-5 text-center shadow-float outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95"
        >
          <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-brand-soft text-brand">
            <Clock3 className="size-6" />
          </div>
          <DialogPrimitive.Title className="mt-4 text-xl leading-snug font-semibold tracking-[-0.01em]">
            {mirror ? `${formatDuration(mirror.awayMs)} sur ${label}` : null}
          </DialogPrimitive.Title>
          <p id="return-mirror-desc" className="mt-1.5 text-[15px] text-muted-foreground">
            {mirror ? `Pour ${mirror.phrase}.` : null}
            {showToday ? (
              <>
                <br />
                Aujourd’hui : {formatDuration(today)} sur {label}.
              </>
            ) : null}
          </p>
          <div className="mt-6 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={startPause}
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
