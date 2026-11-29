"use client";

import { cn } from "@/lib/utils";

/** Interrupteur à la iOS (rôle switch, accessible au clavier). */
export function Switch({
  checked,
  onCheckedChange,
  className,
  ...props
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  className?: string;
  id?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        checked ? "bg-brand" : "bg-foreground/15",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className={cn(
          "size-[27px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.2)] transition-transform duration-200",
          checked ? "translate-x-5" : "translate-x-0",
        )}
      />
    </button>
  );
}
