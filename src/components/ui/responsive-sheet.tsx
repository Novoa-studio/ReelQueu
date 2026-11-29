"use client";

import { useEffect, useRef, type CSSProperties, type FocusEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useIsDesktop } from "@/hooks/use-media-query";
import { useVisualViewport } from "@/hooks/use-visual-viewport";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ResponsiveSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

const NON_TEXT_INPUTS = new Set(["button", "checkbox", "color", "file", "image", "radio", "range", "reset", "submit"]);

function isTextField(el: EventTarget | null): el is HTMLInputElement | HTMLTextAreaElement {
  return (
    el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NON_TEXT_INPUTS.has(el.type))
  );
}

/**
 * Au focus d'un champ, iOS fait glisser toute la page pour le montrer. On
 * l'en empêche (même astuce que vaul et react-aria) : décalé le temps du
 * focus, le champ paraît déjà visible. C'est la feuille qui se pose ensuite
 * au-dessus du clavier.
 */
function keepPageStill(event: FocusEvent) {
  const field = event.target;
  if (!isTextField(field)) return;
  field.style.transform = "translateY(-2000px)";
  requestAnimationFrame(() => {
    field.style.transform = "";
  });
}

/** Feuille iOS (tiroir bas) sur mobile, dialogue centré sur desktop. */
export function ResponsiveSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
}: ResponsiveSheetProps) {
  const isDesktop = useIsDesktop();
  const viewport = useVisualViewport();
  const keyboard = open && !isDesktop ? viewport.keyboard : 0;
  const scrollerRef = useRef<HTMLDivElement>(null);

  // Clavier ouvert : le champ actif reste visible dans la feuille raccourcie.
  useEffect(() => {
    const scroller = scrollerRef.current;
    const field = document.activeElement;
    if (!keyboard || !scroller || !isTextField(field) || !scroller.contains(field)) return;
    const box = scroller.getBoundingClientRect();
    const rect = field.getBoundingClientRect();
    if (rect.bottom > box.bottom) scroller.scrollTop += rect.bottom - box.bottom + 8;
    else if (rect.top < box.top) scroller.scrollTop -= box.top - rect.top + 8;
  }, [keyboard, viewport.inset, viewport.height]);

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className={cn(
            "gap-5 rounded-[26px] border-[var(--glass-border)] bg-popover/85 backdrop-blur-2xl sm:max-w-md",
            className,
          )}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? (
              <DialogDescription>{description}</DialogDescription>
            ) : (
              <DialogDescription className="sr-only">{title}</DialogDescription>
            )}
          </DialogHeader>
          {children}
          {footer ? <DialogFooter>{footer}</DialogFooter> : null}
        </DialogContent>
      </Dialog>
    );
  }

  // Le clavier recouvre la page sans la redimensionner : la feuille se pose
  // juste au-dessus et ne dépasse pas la zone visible (sous l'heure). La marge
  // de la barre d'accueil n'a plus lieu d'être, le clavier la recouvre.
  const keyboardStyle: CSSProperties | undefined = keyboard
    ? {
        bottom: viewport.inset,
        maxHeight: `calc(${viewport.height}px - env(safe-area-inset-top) - 12px)`,
        paddingBottom: 0,
      }
    : undefined;

  return (
    // repositionInputs={false} : le recalage de vaul ignore le glissement de la
    // page par iOS et laissait la feuille flotter trop haut (ou rognée en haut).
    <Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false}>
      <DrawerContent
        style={keyboardStyle}
        onFocusCapture={keepPageStill}
        className={cn(
          // Verre dépoli : le contenu reste deviné derrière la feuille.
          "rounded-t-[28px] border-[var(--glass-border)] bg-popover/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-2xl data-[vaul-drawer-direction=bottom]:rounded-t-[28px]",
          className,
        )}
      >
        <DrawerHeader className="text-left">
          <DrawerTitle className="text-lg font-semibold">{title}</DrawerTitle>
          {description ? (
            <DrawerDescription>{description}</DrawerDescription>
          ) : (
            <DrawerDescription className="sr-only">{title}</DrawerDescription>
          )}
        </DrawerHeader>
        {/* Colonne flex : un formulaire peut se resserrer (min-h-0) pour garder ses boutons visibles. */}
        <div ref={scrollerRef} className="flex min-h-0 flex-col overflow-y-auto overscroll-contain px-4">
          {children}
        </div>
        {footer ? <DrawerFooter>{footer}</DrawerFooter> : <div className="h-4 shrink-0" />}
      </DrawerContent>
    </Drawer>
  );
}
