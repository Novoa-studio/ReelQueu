"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  ChevronRight,
  Eye,
  GalleryHorizontalEnd,
  Hourglass,
  Inbox,
  Play,
  Plus,
  Shuffle,
  Wind,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/app-shell/page-header";
import { DemoNotice } from "@/components/common/demo-notice";
import { EmptyState } from "@/components/common/empty-state";
import { ViewModeToggle } from "@/components/common/glass-button";
import { VideoList } from "@/components/videos/video-list";
import { SourceFilterBar } from "@/components/videos/source-filter";
import { quickAdd } from "@/lib/quick-add";
import { useLibrary } from "@/lib/store/library";
import { useUI } from "@/lib/store/ui";
import { useNow } from "@/hooks/use-now";
import { getPlatform } from "@/lib/platforms";
import { cn } from "@/lib/utils";
import {
  countSources,
  hasSourceChoice,
  isLetGo,
  isQueued,
  isShortForm,
  isViewedToday,
  matchesSource,
  pluralize,
  sortVideos,
  type SourceFilter,
} from "@/lib/videos";

export function QueueView() {
  const status = useLibrary((s) => s.status);
  const videos = useLibrary((s) => s.videos);
  const sort = useUI((s) => s.queueSort);
  const toggleSort = useUI((s) => s.toggleQueueSort);
  const openCinema = useUI((s) => s.openCinema);
  const openTriage = useUI((s) => s.openTriage);
  const grid = useUI((s) => s.viewMode === "grid");
  const now = useNow();
  const showTodayCount = useUI((s) => s.showTodayCount);

  const queue = useMemo(
    () => sortVideos(videos.filter((v) => isQueued(v, now)), sort),
    [videos, sort, now],
  );
  // Filtre par source : met en avant les formats longs (podcasts, vidéos) plutôt que les Reels.
  const [source, setSource] = useState<SourceFilter>("all");
  const sourceCounts = useMemo(() => countSources(queue), [queue]);
  const shown = useMemo(
    () => (source === "all" ? queue : queue.filter((v) => matchesSource(v, source))),
    [queue, source],
  );
  const showSources = queue.length > 0 && (source !== "all" || hasSourceChoice(sourceCounts));
  // Lecture aléatoire : les formats courts de la file (filtrée), dans le désordre.
  const shortIds = useMemo(() => shown.filter(isShortForm).map((v) => v.id), [shown]);
  const playRandom = () => {
    const ids = shuffled(shortIds);
    openCinema(ids, ids[0]);
  };
  const letGoCount = useMemo(() => videos.filter((v) => isLetGo(v, now)).length, [videos, now]);
  // Prise de conscience : ce qui a déjà été regardé aujourd'hui (en plus des rappels).
  const watchedToday = useMemo(() => (now ? videos.filter((v) => isViewedToday(v, now)).length : 0), [videos, now]);
  const newestFirst = sort === "added_desc";

  return (
    <>
      <PageHeader
        title="À regarder"
        subtitle={
          status !== "ready"
            ? " "
            : queue.length
              ? pluralize(queue.length, "vidéo en attente", "vidéos en attente")
              : "Aucune vidéo en attente"
        }
        actions={<ViewModeToggle />}
        account
      >
        {status === "ready" && showTodayCount && watchedToday ? (
          // Toute la largeur : « wow, j'en ai déjà regardé beaucoup aujourd'hui ». Mène au bilan de la semaine.
          <Link href="/library/recap" className="mb-2.5 flex w-fit max-w-full items-center gap-1.5 text-sm font-medium">
            <Eye className="size-4 shrink-0 text-brand" />
            <span className="truncate">
              {pluralize(watchedToday, "contenu regardé aujourd’hui", "contenus regardés aujourd’hui")}
            </span>
            <ChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
          </Link>
        ) : null}
        {status === "ready" && queue.length ? (
          // Défile à l'horizontale si les commandes ne tiennent pas (petits écrans, grille).
          <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 scrollbar-none md:mx-0 md:px-0 [&>*]:shrink-0">
            {/* Mode cinéma sur la file (filtrée) : un geste par Reel, la suivante arrive au retour. */}
            {shown.length ? (
              <button
                type="button"
                onClick={() => openCinema(shown.map((v) => v.id), shown[0].id)}
                className="glass-brand inline-flex h-10 items-center gap-2 rounded-full pr-4 pl-3 text-[15px] font-semibold transition-transform active:scale-[0.98]"
              >
                <span className="flex size-7 items-center justify-center rounded-full bg-white/25">
                  <Play className="size-3.5 translate-x-px fill-current" />
                </span>
                Regarder
              </button>
            ) : null}
            {shortIds.length ? (
              <button
                type="button"
                onClick={playRandom}
                aria-label="Lecture aléatoire"
                title="Lecture aléatoire"
                className="glass inline-flex size-10 items-center justify-center rounded-full text-foreground/80 transition-transform active:scale-95"
              >
                <Shuffle className="size-[18px]" />
              </button>
            ) : null}
            {/* Grille : faire le ménage, une carte à la fois (glisser pour garder ou supprimer). */}
            {grid && shown.length ? (
              <button
                type="button"
                onClick={() => openTriage(shown.map((v) => v.id))}
                className="glass inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-foreground/80 transition-transform active:scale-[0.98]"
              >
                <GalleryHorizontalEnd className="size-4" />
                Faire le tri
              </button>
            ) : null}
            <button
              type="button"
              onClick={toggleSort}
              aria-label={`Trier : ${newestFirst ? "plus anciennes" : "plus récentes"} d’abord`}
              title={newestFirst ? "Plus récentes d’abord" : "Plus anciennes d’abord"}
              className={cn(
                "glass inline-flex h-10 items-center justify-center gap-1.5 rounded-full text-sm font-medium text-foreground/80 transition-transform active:scale-[0.98]",
                // Grille : icône seule, la place va à « Faire le tri ».
                grid ? "w-10" : "px-3.5",
              )}
            >
              {newestFirst ? <ArrowDownWideNarrow className="size-4" /> : <ArrowUpNarrowWide className="size-4" />}
              {grid ? null : newestFirst ? "Plus récentes" : "Plus anciennes"}
            </button>
          </div>
        ) : null}
        {status === "ready" && showSources ? (
          <div className="mt-2.5">
            <SourceFilterBar counts={sourceCounts} value={source} onChange={setSource} />
          </div>
        ) : null}
      </PageHeader>
      <DemoNotice />
      <VideoList
        videos={shown}
        empty={
          queue.length ? (
            <FilterEmptyState source={source} onReset={() => setSource("all")} />
          ) : (
            <EmptyState
              icon={Inbox}
              title="Tout est à jour"
              description="Collez le lien d’un Reel Instagram pour le garder au chaud jusqu’à ce que vous ayez le temps."
              action={
                <Button
                  onClick={() => void quickAdd()}
                  className="glass-brand rounded-full px-4 hover:opacity-95"
                >
                  <Plus /> Ajouter une vidéo
                </Button>
              }
            />
          )
        }
      />
      {status === "ready" && letGoCount ? <LetGoFooter count={letGoCount} /> : null}
    </>
  );
}

/** Filtre vidé (tout a été regardé) : on le dit, et on propose de revenir à toute la file. */
function FilterEmptyState({ source, onReset }: { source: SourceFilter; onReset: () => void }) {
  const long = source === "long";
  const label = source === "all" || long ? "" : getPlatform(source).label;
  return (
    <EmptyState
      icon={long ? Hourglass : Inbox}
      title={long ? "Plus de format long en attente" : `Plus rien sur ${label}`}
      description={
        long
          ? "Les vidéos YouTube et les épisodes de podcast que vous ajoutez arriveront ici."
          : "Le reste de la file vous attend."
      }
      action={
        <Button variant="secondary" onClick={onReset} className="rounded-full px-4">
          Tout afficher
        </Button>
      }
    />
  );
}

/** Fisher-Yates : une copie mélangée. */
function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Discret : ce qui a filé reste consultable, sans faire pression sur la file. */
function LetGoFooter({ count }: { count: number }) {
  const setLibraryTab = useUI((s) => s.setLibraryTab);
  return (
    <div className="mt-6 flex justify-center">
      <Link
        href="/library"
        onClick={() => setLibraryTab("letgo")}
        className="inline-flex max-w-full items-center gap-2 rounded-full px-3 py-2 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
      >
        <Wind className="size-4 shrink-0" />
        <span className="truncate">
          {pluralize(count, "contenu laissé filer", "contenus laissés filer")} · non regardés à temps
        </span>
        <ChevronRight className="size-3.5 shrink-0" />
      </Link>
    </div>
  );
}
