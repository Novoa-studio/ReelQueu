"use client";

import { useMemo, useState } from "react";
import { Library, SearchX, Wind } from "lucide-react";
import { PageHeader } from "@/components/app-shell/page-header";
import { ViewModeToggle } from "@/components/common/glass-button";
import { EmptyState } from "@/components/common/empty-state";
import { SearchField } from "@/components/common/search-field";
import { VideoList } from "@/components/videos/video-list";
import { WeeklyRecapCard } from "@/components/recap/weekly-recap-card";
import { useLibrary } from "@/lib/store/library";
import { useUI, type LibraryTab } from "@/lib/store/ui";
import { useNow } from "@/hooks/use-now";
import { filterVideos, isLetGo, LET_GO_AFTER_DAYS, LET_GO_SHORT_DAYS, pluralize, sortVideos } from "@/lib/videos";
import { cn } from "@/lib/utils";

export function LibraryView() {
  const status = useLibrary((s) => s.status);
  const videos = useLibrary((s) => s.videos);
  const tab = useUI((s) => s.libraryTab);
  const setTab = useUI((s) => s.setLibraryTab);
  const now = useNow();
  const [query, setQuery] = useState("");

  const seen = useMemo(() => videos.filter((v) => v.status !== "pending"), [videos]);
  const letGo = useMemo(() => videos.filter((v) => isLetGo(v, now)), [videos, now]);
  const results = useMemo(
    () =>
      tab === "letgo"
        ? sortVideos(filterVideos(letGo, { text: query }), "added_desc")
        : sortVideos(filterVideos(seen, { text: query }), "viewed_desc"),
    [tab, seen, letGo, query],
  );

  const tabs: { value: LibraryTab; label: string; count: number }[] = [
    { value: "seen", label: "Vues", count: seen.length },
    { value: "letgo", label: "Laissées filer", count: letGo.length },
  ];

  return (
    <>
      <PageHeader
        title="Bibliothèque"
        actions={<ViewModeToggle />}
        account
        subtitle={
          status !== "ready"
            ? " "
            : tab === "letgo"
              ? `Formats courts après ${LET_GO_SHORT_DAYS} jours, le reste après ${LET_GO_AFTER_DAYS}`
              : pluralize(seen.length, "vidéo consultée", "vidéos consultées")
        }
      >
        <div className="flex flex-col gap-2.5">
          <div role="tablist" aria-label="Bibliothèque" className="glass flex w-fit rounded-full p-1">
            {tabs.map((t) => (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={tab === t.value}
                onClick={() => setTab(t.value)}
                className={cn(
                  "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                  tab === t.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground",
                )}
              >
                {t.label}
                {status === "ready" ? <span className="ml-1.5 tabular-nums opacity-60">{t.count}</span> : null}
              </button>
            ))}
          </div>
          <SearchField value={query} onChange={setQuery} placeholder="Titre, auteur, plateforme, note…" />
        </div>
      </PageHeader>
      {query ? null : <WeeklyRecapCard />}
      <VideoList
        videos={results}
        dateMode={tab === "letgo" ? "added" : "viewed"}
        empty={
          query ? (
            <EmptyState
              icon={SearchX}
              title="Aucun résultat"
              description={`Rien ne correspond à « ${query} » dans la Bibliothèque.`}
            />
          ) : tab === "letgo" ? (
            <EmptyState
              icon={Wind}
              title="Rien n’a filé"
              description={`Ce qui n’a pas été regardé à temps arrive ici, sans encombrer la file : les formats courts après ${LET_GO_SHORT_DAYS} jours, le reste après ${LET_GO_AFTER_DAYS}. Les favoris ne filent jamais.`}
            />
          ) : (
            <EmptyState
              icon={Library}
              title="Rien ici pour l’instant"
              description="Les vidéos que vous ouvrez ou marquez comme vues arrivent ici."
            />
          )
        }
      />
    </>
  );
}
