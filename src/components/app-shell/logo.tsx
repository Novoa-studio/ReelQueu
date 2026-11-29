import { cn } from "@/lib/utils";

/**
 * Pictogramme tmrw : des Reels en éventail avec un bouton lecture, en noir et
 * blanc. Suit le thème : tuile noire et cartes blanches en clair, l'inverse en
 * sombre. Même dessin que l'icône de l'application (scripts/generate-icons.mjs).
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1024 1024" aria-hidden className={cn("size-7", className)}>
      <rect width="1024" height="1024" rx="232" fill="var(--foreground)" />
      {/* Pictogramme un peu plus grand que sur l'icône : lisible à 28 px. */}
      <g transform="translate(0 -8)">
        <rect
          x="316"
          y="196"
          width="392"
          height="572"
          rx="106"
          fill="var(--background)"
          fillOpacity="0.25"
          transform="rotate(-13 512 900)"
        />
        <rect
          x="316"
          y="196"
          width="392"
          height="572"
          rx="106"
          fill="var(--background)"
          fillOpacity="0.5"
          transform="rotate(10 512 900)"
        />
        <rect x="296" y="226" width="432" height="612" rx="114" fill="var(--background)" />
        <path
          d="M468 452 L468 612 L607 532 Z"
          fill="var(--foreground)"
          stroke="var(--foreground)"
          strokeWidth="48"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-[15px] font-semibold tracking-tight", className)}>
      <LogoMark />
      tmrw.
    </span>
  );
}
