"use client";

import { useMemo, useState } from "react";
import { SearchX, StickyNote } from "lucide-react";
import type { Video } from "@/types";
import { PageHeader } from "@/components/app-shell/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { SearchField } from "@/components/common/search-field";
import { VideoListSkeleton } from "@/components/videos/video-list";
import { VideoThumbnail } from "@/components/videos/video-thumbnail";
import { VideoActionsMenu } from "@/components/videos/video-actions-menu";
import { PlatformDot } from "@/components/videos/platform-badge";
import { useLibrary } from "@/lib/store/library";
import { useUI } from "@/lib/store/ui";
import { useLongPress } from "@/hooks/use-long-press";
import { useNow } from "@/hooks/use-now";
import { describeVideo, filterVideos, hasNote, isLetGo, isSeen, pluralize, sortVideos } from "@/lib/videos";

const BACK = { href: "/collections", label: "Collections" };

/**
 * Toutes les notes saisies, de la vidéo la plus récente à la plus ancienne,
 * quel que soit leur statut (à regarder, vue, laissée filer).
 */
export function NotesView() {
  const status = useLibrary((s) => s.status);
  const videos = useLibrary((s) => s.videos);
  const openCinema = useUI((s) => s.openCinema);
  const now = useNow();
  const [query, setQuery] = useState("");

  const withNotes = useMemo(() => sortVideos(videos.filter(hasNote), "added_desc"), [videos]);
  const results = useMemo(
    () => (query.trim() ? filterVideos(withNotes, { text: query }) : withNotes),
    [withNotes, query],
  );
  // Mode cinéma : on enchaîne les vidéos annotées affichées, à partir de celle touchée.
  const ids = useMemo(() => results.map((v) => v.id), [results]);

  return (
    <>
      <PageHeader
        back={BACK}
        title="Notes"
        subtitle={status === "ready" ? pluralize(withNotes.length, "note", "notes") : " "}
      >
        {withNotes.length ? (
          <SearchField value={query} onChange={setQuery} placeholder="Note, titre, auteur…" />
        ) : null}
      </PageHeader>

      {status !== "ready" ? (
        <VideoListSkeleton count={3} />
      ) : results.length ? (
        <ul className="flex flex-col gap-3">
          {results.map((video) => (
            <li key={video.id}>
              <NoteCard
                video={video}
                state={isSeen(video) ? "Vue" : isLetGo(video, now) ? "Laissée filer" : "À regarder"}
                onWatch={() => openCinema(ids, video.id)}
              />
            </li>
          ))}
        </ul>
      ) : query.trim() ? (
        <EmptyState icon={SearchX} title="Aucune note trouvée" description="Essayez un autre mot." />
      ) : (
        <EmptyState
          icon={StickyNote}
          title="Aucune note pour l’instant"
          description="Depuis le menu ⋯ d’une vidéo, « Ajouter une note » : pourquoi vous l’avez gardée, une idée à retenir… Elles se retrouvent toutes ici."
        />
      )}
    </>
  );
}

/** La note d'abord (elle se lit ici), la vidéo en rappel dessous. */
function NoteCard({
  video,
  state,
  onWatch,
}: {
  video: Video;
  state: string;
  onWatch: () => void;
}) {
  const display = describeVideo(video);
  const openSheet = useUI((s) => s.openSheet);
  const openContextMenu = useUI((s) => s.openContextMenu);
  const longPress = useLongPress<HTMLElement>((element) => openContextMenu(video.id, element));

  return (
    <article
      {...longPress}
      className="rounded-2xl bg-card/85 p-3.5 shadow-card ring-1 ring-border/70 transition-transform duration-300 ease-out select-none [-webkit-touch-callout:none] data-[pressing=true]:scale-[0.97] dark:bg-card/75"
    >
      {/* Note longue : tronquée ici, entière (et modifiable) d'un toucher. */}
      <button
        type="button"
        onClick={() => openSheet({ type: "note", videoId: video.id, mode: "view" })}
        aria-label={`Voir la note : ${video.note}`}
        className="block w-full rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <p className="line-clamp-6 text-[15px] leading-relaxed break-words whitespace-pre-wrap">{video.note}</p>
      </button>

      <div className="mt-3 flex items-center gap-2.5 border-t border-border/60 pt-3">
        <button
          type="button"
          onClick={onWatch}
          aria-label={`Regarder « ${display.title} »`}
          className="shrink-0 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <VideoThumbnail
            video={video}
            fit={display.isAudio ? "smart" : "cover"}
            className="h-14 w-[42px] rounded-lg"
          />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium">{display.title}</p>
          <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <PlatformDot platform={video.platform} />
            <span className="truncate">
              {display.platformLabel} · {state}
            </span>
          </p>
        </div>
        <div className="-mr-1 shrink-0">
          <VideoActionsMenu video={video} />
        </div>
      </div>
    </article>
  );
}
