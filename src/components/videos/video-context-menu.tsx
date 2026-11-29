"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Video } from "@/types";
import { useUI, type ContextMenuState } from "@/lib/store/ui";
import { useLibrary } from "@/lib/store/library";
import { cn } from "@/lib/utils";
import { useVideoActionItems } from "./video-actions-menu";

const EDGE = 12;
const GAP = 10;
/**
 * Le doigt qui a ouvert le menu se lève souvent au-dessus de lui : le menu
 * reste inerte jusqu'à un court délai après ce lever (comme sur iOS, où
 * relâcher l'appui long n'active rien).
 */
const INERT_AFTER_RELEASE_MS = 300;
const CLOSE_MS = 200;

interface Layout {
  /** Déplacement et échelle de l'aperçu depuis sa position d'origine. */
  dx: number;
  dy: number;
  scale: number;
  menuTop: number;
  menuLeft: number;
  alignLeft: boolean;
}

/** Monté une seule fois (ShellRuntime). */
export function VideoContextMenu() {
  const menu = useUI((s) => s.contextMenu);
  const close = useUI((s) => s.closeContextMenu);
  const video = useLibrary((s) => (menu ? s.videos.find((v) => v.id === menu.videoId) : undefined));
  // Vidéo disparue (supprimée ailleurs…) : le menu ne doit pas rester « ouvert » sans s'afficher,
  // il désactiverait le glissement des cartes et le « tirer pour actualiser ».
  useEffect(() => {
    if (menu && !video) close();
  }, [menu, video, close]);
  if (!menu || !video) return null;
  return createPortal(<Overlay key={menu.key} menu={menu} video={video} onClose={close} />, document.body);
}

function Overlay({ menu, video, onClose }: { menu: ContextMenuState; video: Video; onClose: () => void }) {
  const items = useVideoActionItems(video, { includeOpen: true });
  const previewRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const insetsRef = useRef<HTMLDivElement>(null);
  const [interactive, setInteractive] = useState(false);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [phase, setPhase] = useState<"enter" | "open" | "closing">("enter");

  // Aperçu, puis position : l'aperçu reste en place si possible, sinon il
  // remonte (et rétrécit au besoin) pour que le menu tienne dessous.
  useLayoutEffect(() => {
    previewRef.current?.replaceChildren(menu.preview);
    const menuEl = menuRef.current;
    const insets = insetsRef.current;
    if (!menuEl || !insets) return;
    const style = getComputedStyle(insets);
    const top = parseFloat(style.paddingTop) + EDGE;
    const bottom = window.innerHeight - parseFloat(style.paddingBottom) - EDGE;
    const vw = window.innerWidth;
    const { x, y, width, height } = menu.rect;
    const menuH = menuEl.offsetHeight;
    const menuW = menuEl.offsetWidth;

    const room = bottom - top - GAP - menuH;
    const scale = Math.min(1, Math.max(0.35, room / height));
    const shownHeight = height * scale;
    const previewTop = Math.max(top, Math.min(y, bottom - menuH - GAP - shownHeight));
    // Menu sous l'aperçu, aligné sur son bord gauche ou droit selon le côté de l'écran.
    const alignLeft = x + width / 2 < vw / 2;
    const left = alignLeft ? x + (width - width * scale) / 2 : x + width - (width - width * scale) / 2 - menuW;
    setLayout({
      dx: (width - width * scale) / 2,
      dy: previewTop - y,
      scale,
      menuTop: previewTop + shownHeight + GAP,
      menuLeft: Math.min(Math.max(left, EDGE), vw - EDGE - menuW),
      alignLeft,
    });
  }, [menu]);

  useEffect(() => {
    // Ouvert à la souris (clic droit) : aucun doigt à attendre.
    let timer = window.setTimeout(() => setInteractive(true), INERT_AFTER_RELEASE_MS);
    const onRelease = () => {
      setInteractive(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setInteractive(true), INERT_AFTER_RELEASE_MS);
    };
    window.addEventListener("touchend", onRelease, { once: true, capture: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("touchend", onRelease, { capture: true });
    };
  }, []);

  // Une image plus tard : les transitions partent de la position d'origine.
  useEffect(() => {
    if (!layout) return;
    const frame = requestAnimationFrame(() => setPhase("open"));
    return () => cancelAnimationFrame(frame);
  }, [layout]);

  useEffect(() => {
    // Clavier et souris : focus sur la première action (pas au toucher, comme sur iOS).
    if (phase === "open" && matchMedia("(pointer: fine)").matches) {
      menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
    }
  }, [phase]);

  function dismiss() {
    if (phase === "closing") return;
    setPhase("closing");
    window.setTimeout(onClose, CLOSE_MS);
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const open = phase === "open";
  const ease = "cubic-bezier(0.2, 0.9, 0.25, 1.05)";
  const previewTransform =
    open && layout ? `translate3d(${layout.dx}px, ${layout.dy}px, 0) scale(${layout.scale * 1.02})` : "none";

  return (
    <div
      className="fixed inset-0 z-[70] touch-none select-none [-webkit-touch-callout:none]"
      onClick={() => {
        if (interactive) dismiss();
      }}
      onContextMenu={(event) => event.preventDefault()}
      onWheel={dismiss}
    >
      {/* Mesure des zones sûres (encoche, barre d'accueil). */}
      <div
        ref={insetsRef}
        aria-hidden
        className="pointer-events-none invisible absolute"
        style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-black/25 backdrop-blur-xl transition-opacity duration-200 dark:bg-black/45"
        style={{ opacity: open ? 1 : 0 }}
      />
      <div
        ref={previewRef}
        aria-hidden
        className="pointer-events-none absolute origin-top-left [&>article]:bg-card [&>article]:shadow-float"
        style={{
          left: menu.rect.x,
          top: menu.rect.y,
          width: menu.rect.width,
          height: menu.rect.height,
          transform: previewTransform,
          transition: `transform ${open ? 320 : CLOSE_MS}ms ${open ? ease : "ease-in"}`,
        }}
      />
      <div
        ref={menuRef}
        role="menu"
        aria-label="Actions"
        className={cn(
          "glass absolute w-64 overflow-hidden rounded-2xl p-1 text-[15px] shadow-float",
          !interactive && "pointer-events-none",
        )}
        style={{
          left: layout?.menuLeft ?? -9999,
          top: layout?.menuTop ?? 0,
          opacity: open ? 1 : 0,
          transform: open ? "scale(1)" : "scale(0.85)",
          transformOrigin: layout?.alignLeft === false ? "top right" : "top left",
          transition: `opacity ${open ? 180 : 150}ms ease, transform ${open ? 280 : 150}ms ${open ? ease : "ease-in"}`,
        }}
        onClick={(event) => event.stopPropagation()}
      >
        {items.map(({ key, label, icon: Icon, onSelect, href, destructive, separated }) => {
          const className = cn(
            "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none active:bg-foreground/10 focus-visible:bg-foreground/10",
            destructive && "text-destructive",
          );
          const content = (
            <>
              <span className="min-w-0 flex-1 truncate">{label}</span>
              <Icon className="size-[18px] shrink-0 opacity-80" />
            </>
          );
          return (
            <Fragment key={key}>
              {separated ? <div role="separator" className="mx-2 my-1 h-px bg-border" /> : null}
              {href ? (
                <a
                  role="menuitem"
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={className}
                  onClick={(event) => {
                    if (!interactive) return event.preventDefault();
                    onSelect();
                    dismiss();
                  }}
                >
                  {content}
                </a>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  className={className}
                  onClick={(event) => {
                    if (!interactive) return event.preventDefault();
                    onSelect();
                    dismiss();
                  }}
                >
                  {content}
                </button>
              )}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
