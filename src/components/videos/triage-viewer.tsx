"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { ArrowUpRight, Check, RotateCcw, StickyNote, Trash, X } from "lucide-react";
import type { Video } from "@/types";
import { GlassIconButton } from "@/components/common/glass-button";
import { useLibrary } from "@/lib/store/library";
import { useUI, type TriageState } from "@/lib/store/ui";
import { describeVideo, formatRelativeDate, pluralize } from "@/lib/videos";
import { trackOpen } from "@/lib/open-tracking";
import { useDarkChrome } from "@/hooks/use-dark-chrome";
import { cn } from "@/lib/utils";
import { VideoThumbnail } from "./video-thumbnail";

/** Seuil de décision : 28 % de la largeur, plafonné à 110 px. */
const MAX_THRESHOLD = 110;
/** Un geste rapide décide aussi, même un peu court. */
const FLICK_VELOCITY = 0.6; // px / ms
const FLICK_MIN_DISTANCE = 50;
/** Durée de la sortie de carte. */
const FLY_MS = 220;

type Decision = { id: string; action: "keep" } | { id: string; action: "delete"; video: Video };
type Direction = "left" | "right";

/**
 * « Faire le tri » : la file, une carte à la fois. Glisser à gauche supprime, à droite
 * garde ; « Annuler » revient sur le dernier choix (une vidéo supprimée est
 * restaurée). Pour faire le ménage vite, sans ouvrir chaque Reel.
 */
export function TriageViewer() {
  const triage = useUI((s) => s.triage);
  const closeTriage = useUI((s) => s.closeTriage);
  useDarkChrome(Boolean(triage));

  return (
    <DialogPrimitive.Root open={Boolean(triage)} onOpenChange={(open) => !open && closeTriage()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black data-open:animate-in data-open:fade-in-0" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col bg-black text-white outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-[0.97] data-open:duration-300"
        >
          <DialogPrimitive.Title className="sr-only">Faire le tri</DialogPrimitive.Title>
          {triage ? <TriageStage key={triage.key} triage={triage} onClose={closeTriage} /> : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function TriageStage({ triage, onClose }: { triage: TriageState; onClose: () => void }) {
  const videos = useLibrary((s) => s.videos);
  const byId = useMemo(() => new Map(videos.map((v) => [v.id, v])), [videos]);
  const [history, setHistory] = useState<Decision[]>([]);
  // Ordre figé à l'ouverture ; une vidéo supprimée ailleurs disparaît simplement.
  const remaining = useMemo(() => {
    const decided = new Set(history.map((d) => d.id));
    return triage.ids.filter((id) => byId.has(id) && !decided.has(id));
  }, [triage.ids, byId, history]);
  const current = remaining.length ? byId.get(remaining[0]) : undefined;
  const next = remaining.length > 1 ? byId.get(remaining[1]) : undefined;
  const total = history.length + remaining.length;
  const deleted = history.filter((d) => d.action === "delete").length;
  const kept = history.length - deleted;

  const [drag, setDrag] = useState({ dx: 0, dy: 0 });
  const [animating, setAnimating] = useState(false);
  const [flying, setFlying] = useState(false);
  const [width, setWidth] = useState(390);
  const gesture = useRef<{ pointerId: number; startX: number; startY: number; lastX: number; lastT: number; velocity: number } | null>(null);
  const threshold = Math.min(MAX_THRESHOLD, width * 0.28);
  const progress = Math.min(1, Math.abs(drag.dx) / threshold);

  useEffect(() => {
    const measure = () => setWidth(window.innerWidth);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  function decide(direction: Direction) {
    if (!current || flying) return;
    const video = current;
    setFlying(true);
    setAnimating(true);
    setDrag((d) => ({ dx: (direction === "left" ? -1 : 1) * width * 1.3, dy: d.dy }));
    window.setTimeout(() => {
      setHistory((h) => [...h, direction === "left" ? { id: video.id, action: "delete", video } : { id: video.id, action: "keep" }]);
      setAnimating(false);
      setDrag({ dx: 0, dy: 0 });
      setFlying(false);
      if (direction === "left") {
        // Échec (hors ligne, refus) : le magasin prévient, la carte revient.
        void useLibrary
          .getState()
          .deleteVideo(video.id)
          .then((removed) => {
            if (!removed) setHistory((h) => h.filter((d) => d.id !== video.id));
          });
      }
    }, FLY_MS);
  }

  function undo() {
    if (flying) return;
    const last = history.at(-1);
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    if (last.action === "delete") void useLibrary.getState().insertVideo(last.video);
  }

  // Clavier (ordinateur) : ← supprimer, → garder.
  const decideRef = useRef(decide);
  const undoRef = useRef(undo);
  useEffect(() => {
    decideRef.current = decide;
    undoRef.current = undo;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") decideRef.current("left");
      else if (event.key === "ArrowRight") decideRef.current("right");
      else if (event.key === "z" && (event.metaKey || event.ctrlKey)) undoRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function springBack() {
    setAnimating(true);
    setDrag({ dx: 0, dy: 0 });
    window.setTimeout(() => setAnimating(false), 260);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (flying || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastT: event.timeStamp,
      velocity: 0,
    };
    setAnimating(false);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.pointerId !== event.pointerId) return;
    const dt = Math.max(1, event.timeStamp - g.lastT);
    g.velocity = (event.clientX - g.lastX) / dt;
    g.lastX = event.clientX;
    g.lastT = event.timeStamp;
    setDrag({ dx: event.clientX - g.startX, dy: (event.clientY - g.startY) * 0.25 });
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.pointerId !== event.pointerId) return;
    gesture.current = null;
    const dx = event.clientX - g.startX;
    const flick = Math.abs(g.velocity) >= FLICK_VELOCITY && Math.abs(dx) >= FLICK_MIN_DISTANCE && Math.sign(g.velocity) === Math.sign(dx);
    if (dx <= -threshold || (flick && dx < 0)) decide("left");
    else if (dx >= threshold || (flick && dx > 0)) decide("right");
    else springBack();
  }

  function onPointerCancel() {
    gesture.current = null;
    springBack();
  }

  const done = !current;

  return (
    <>
      {/* Barre du haut */}
      <div className="flex items-center gap-2 px-3 pt-[calc(env(safe-area-inset-top)+0.625rem)]">
        <GlassIconButton dark onClick={onClose} aria-label="Terminer le tri">
          <X />
        </GlassIconButton>
        <span className="glass-dark rounded-full px-3 py-1.5 text-xs font-medium tabular-nums" aria-live="polite">
          {done ? `${total} / ${total}` : `${history.length + 1} / ${total}`}
        </span>
        {deleted ? (
          <span className="ml-auto pr-1 text-xs text-white/60 tabular-nums">
            {pluralize(deleted, "supprimée", "supprimées")}
          </span>
        ) : null}
      </div>

      {done ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-white/10">
            <Check className="size-6" />
          </span>
          <h2 className="text-xl font-semibold">{total ? "Tri terminé" : "Rien à trier"}</h2>
          {total ? (
            <p className="text-white/70">
              {pluralize(deleted, "supprimée", "supprimées")} · {pluralize(kept, "gardée", "gardées")}
            </p>
          ) : null}
          <div className="mt-3 flex items-center gap-2">
            {history.length ? (
              <button
                type="button"
                onClick={undo}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-white/10 px-4 text-[15px] font-medium transition-transform active:scale-[0.98]"
              >
                <RotateCcw className="size-4" /> Annuler le dernier
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-11 items-center rounded-full bg-white px-5 text-[15px] font-semibold text-black transition-transform active:scale-[0.98]"
            >
              Terminer
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="px-6 pt-3 text-center text-[13px] text-white/60">
            Glissez à gauche pour supprimer, à droite pour garder.
          </p>

          {/* Pile : la carte suivante attend derrière. */}
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-6 py-4">
            {next ? (
              <div
                aria-hidden
                className="absolute"
                style={{
                  height: "calc(100% - 2rem)",
                  aspectRatio: "9 / 16",
                  maxWidth: "calc(100% - 3rem)",
                  transform: `scale(${0.93 + 0.07 * progress})`,
                  opacity: 0.45 + 0.55 * progress,
                  transition: animating ? `transform ${FLY_MS}ms ease-out, opacity ${FLY_MS}ms ease-out` : undefined,
                }}
              >
                <TriageCard video={next} />
              </div>
            ) : null}
            <div
              key={current.id}
              data-testid="triage-card"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerCancel}
              className="relative cursor-grab touch-none select-none active:cursor-grabbing"
              style={{
                height: "100%",
                aspectRatio: "9 / 16",
                maxWidth: "100%",
                transform: `translate(${drag.dx}px, ${drag.dy}px) rotate(${drag.dx * 0.05}deg)`,
                transition: animating ? `transform ${FLY_MS}ms ease-out` : undefined,
              }}
            >
              <TriageCard video={current} />
              {/* Tampons : la décision se lit pendant le geste. */}
              <span
                aria-hidden
                className="absolute top-5 right-5 rotate-12 rounded-lg border-2 border-white bg-destructive px-2.5 py-1 text-sm font-bold tracking-wide uppercase"
                style={{ opacity: drag.dx < 0 ? progress : 0 }}
              >
                Supprimer
              </span>
              <span
                aria-hidden
                className="absolute top-5 left-5 -rotate-12 rounded-lg border-2 border-black/10 bg-white px-2.5 py-1 text-sm font-bold tracking-wide text-black uppercase"
                style={{ opacity: drag.dx > 0 ? progress : 0 }}
              >
                Garder
              </span>
            </div>
          </div>

          <a
            href={current.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackOpen(current)}
            className="mx-auto inline-flex items-center gap-1 text-[13px] text-white/70 hover:text-white"
          >
            Voir sur {describeVideo(current).platformLabel}
            <ArrowUpRight className="size-3.5" />
          </a>

          {/* Commandes : les mêmes choix au toucher, sans glisser. */}
          <div className="flex items-start justify-center gap-6 px-6 pt-4 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
            <ChoiceButton label="Supprimer" onClick={() => decide("left")} className="text-[oklch(0.72_0.19_25)]">
              <Trash className="size-6" />
            </ChoiceButton>
            <ChoiceButton label="Annuler" small onClick={undo} disabled={!history.length} ariaLabel="Annuler le dernier choix">
              <RotateCcw className="size-[18px]" />
            </ChoiceButton>
            <ChoiceButton label="Garder" onClick={() => decide("right")} className="text-white">
              <Check className="size-6" strokeWidth={2.5} />
            </ChoiceButton>
          </div>
        </>
      )}
    </>
  );
}

function ChoiceButton({
  label,
  ariaLabel,
  small = false,
  disabled = false,
  onClick,
  className,
  children,
}: {
  label: string;
  ariaLabel?: string;
  small?: boolean;
  disabled?: boolean;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel ?? label}
        className={cn(
          "flex items-center justify-center rounded-full bg-white/10 transition-transform active:scale-95 disabled:opacity-35",
          small ? "mt-2.5 size-11" : "size-16",
          className,
        )}
      >
        {children}
      </button>
      <span aria-hidden className={cn("text-xs text-white/70", disabled && "opacity-35")}>
        {label}
      </span>
    </div>
  );
}

/** Affiche du contenu à trier : couverture, plateforme, titre, compte, ancienneté. */
function TriageCard({ video }: { video: Video }) {
  const display = describeVideo(video);
  return (
    <article className="relative size-full overflow-hidden rounded-[28px] bg-neutral-900 shadow-2xl ring-1 ring-white/10">
      <VideoThumbnail video={video} fit="smart" className="pointer-events-none size-full rounded-none" />
      <span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/90 via-black/50 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4">
        <span className="glass-dark mb-2 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-medium">
          <span className="size-1.5 rounded-full" style={{ backgroundColor: display.platformColor }} />
          {display.platformLabel}
        </span>
        <h3 className="line-clamp-3 text-lg leading-snug font-semibold drop-shadow">{display.title}</h3>
        <p className="mt-1 truncate text-[13px] text-white/70">
          {video.creator ? `${video.creator} · ` : ""}ajoutée {formatRelativeDate(video.added_at)}
        </p>
        {video.note ? (
          <p className="mt-1.5 flex items-start gap-1.5 text-[13px] text-white/80">
            <StickyNote aria-hidden className="mt-0.5 size-3.5 shrink-0" />
            <span className="line-clamp-2">{video.note}</span>
          </p>
        ) : null}
      </div>
    </article>
  );
}
