"use client";

import { Fragment } from "react";
import {
  ArrowUpRight,
  Check,
  Clapperboard,
  Ellipsis,
  FolderPlus,
  Link as LinkIcon,
  PencilLine,
  RotateCcw,
  Star,
  StarOff,
  StickyNote,
  Trash,
  type LucideIcon,
} from "lucide-react";
import type { Video } from "@/types";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useUI } from "@/lib/store/ui";
import { describeVideo, isLetGo } from "@/lib/videos";
import { useNow } from "@/hooks/use-now";
import { trackOpen } from "@/lib/open-tracking";
import {
  copyLink,
  deleteVideo,
  markPending,
  markViewed,
  toggleFavorite,
} from "@/lib/video-actions";

export interface VideoActionItem {
  key: string;
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  /** Lien natif (ouverture dans l'app d'origine, fiable sur iOS). */
  href?: string;
  destructive?: boolean;
  /** Séparateur avant l'élément. */
  separated?: boolean;
}

/**
 * Actions d'une vidéo, partagées par le menu « ⋯ » et le menu de l'appui long.
 * `includeOpen` : ajoute « Ouvrir dans … » en tête (menu de l'appui long).
 */
export function useVideoActionItems(video: Video, { includeOpen = false } = {}): VideoActionItem[] {
  const openSheet = useUI((s) => s.openSheet);
  const openCinema = useUI((s) => s.openCinema);
  const now = useNow();
  const pending = video.status === "pending";
  const items: VideoActionItem[] = [];

  if (includeOpen) {
    items.push({
      key: "open",
      label: `Ouvrir dans ${describeVideo(video).platformLabel}`,
      icon: ArrowUpRight,
      href: video.url,
      // Au retour dans tmrw, la vidéo passera en « Vue » (voir open-tracking).
      onSelect: () => trackOpen(video),
    });
  }
  items.push(
    { key: "cinema", label: "Mode cinéma", icon: Clapperboard, onSelect: () => openCinema([video.id], video.id) },
  );
  if (isLetGo(video, now)) {
    items.push({
      key: "requeue",
      label: "Remettre dans la file",
      icon: RotateCcw,
      onSelect: () => void markPending(video),
    });
  }
  items.push(
    pending
      ? { key: "viewed", label: "Marquer comme vue", icon: Check, onSelect: () => void markViewed(video) }
      : { key: "pending", label: "Remettre à regarder", icon: RotateCcw, onSelect: () => void markPending(video) },
    {
      key: "favorite",
      label: video.is_favorite ? "Retirer des favoris" : "Ajouter aux favoris",
      icon: video.is_favorite ? StarOff : Star,
      onSelect: () => void toggleFavorite(video),
    },
    {
      key: "collections",
      label: "Classer dans une collection",
      icon: FolderPlus,
      onSelect: () => openSheet({ type: "collections", videoId: video.id }),
    },
    ...(video.note
      ? [
          {
            key: "note-view",
            label: "Voir la note",
            icon: StickyNote,
            onSelect: () => openSheet({ type: "note", videoId: video.id, mode: "view" }),
          },
          {
            key: "note",
            label: "Modifier la note",
            icon: PencilLine,
            onSelect: () => openSheet({ type: "note", videoId: video.id }),
          },
        ]
      : [
          {
            key: "note",
            label: "Ajouter une note",
            icon: StickyNote,
            onSelect: () => openSheet({ type: "note", videoId: video.id }),
          },
        ]),
    { key: "copy", label: "Copier le lien", icon: LinkIcon, onSelect: () => void copyLink(video) },
    {
      key: "delete",
      label: "Supprimer",
      icon: Trash,
      destructive: true,
      separated: true,
      onSelect: () => void deleteVideo(video),
    },
  );
  return items;
}

const itemClass = "gap-2.5 px-2.5 py-2 text-[15px] md:py-1.5 md:text-sm";

export function VideoActionsMenu({
  video,
  overlay = false,
}: {
  video: Video;
  /** Bouton en verre sombre, posé sur une affiche (vue en grille). */
  overlay?: boolean;
}) {
  const items = useVideoActionItems(video);

  return (
    // modal={false} : évite le conflit de verrouillage avec la feuille ouverte ensuite.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        {overlay ? (
          <button
            type="button"
            aria-label="Actions"
            className="glass-dark flex size-8 items-center justify-center rounded-full transition-transform active:scale-95"
          >
            <Ellipsis className="size-4" />
          </button>
        ) : (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Actions"
            className="text-muted-foreground hover:text-foreground"
          >
            <Ellipsis />
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        {items.map(({ key, label, icon: Icon, onSelect, destructive, separated }) => (
          <Fragment key={key}>
            {separated ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem
              variant={destructive ? "destructive" : "default"}
              className={itemClass}
              onSelect={onSelect}
            >
              <Icon /> {label}
            </DropdownMenuItem>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
