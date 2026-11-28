"use client";

import { useRef, type ReactNode } from "react";
import { useHideOnScroll } from "@/hooks/use-hide-on-scroll";
import { cn } from "@/lib/utils";

/** En-tête collant qui s'efface en descendant et revient dès qu'on remonte. */
export function HideOnScrollHeader({
  className,
  enabled = true,
  children,
}: {
  className?: string;
  enabled?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useHideOnScroll(ref, enabled);
  return (
    <header
      ref={ref}
      data-hidden="false"
      className={cn("transition-transform duration-300 ease-out data-[hidden=true]:-translate-y-full", className)}
    >
      {children}
    </header>
  );
}
