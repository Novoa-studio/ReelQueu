"use client";

import { useState, type FormEvent } from "react";
import { Pencil } from "lucide-react";
import type { Video } from "@/types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useVideo } from "@/lib/store/library";
import { useSheetOpen, useUI } from "@/lib/store/ui";
import { describeVideo } from "@/lib/videos";
import { saveNote } from "@/lib/video-actions";

const NOTE_MAX = 2000;

export function NoteSheet() {
  const open = useSheetOpen("note");
  const sheet = useUI((s) => s.sheet);
  const sheetKey = useUI((s) => s.sheetKey);
  const closeSheet = useUI((s) => s.closeSheet);
  const updateSheet = useUI((s) => s.updateSheet);
  const target = sheet?.type === "note" ? sheet : null;
  const video = useVideo(target?.videoId ?? null);
  // Lecture seule tant qu'il y a une note à lire (supprimée ailleurs : saisie).
  const reading = target?.mode === "view" && Boolean(video?.note);

  return (
    <ResponsiveSheet
      open={open && Boolean(video)}
      onOpenChange={(next) => !next && closeSheet()}
      title={reading ? "Note" : video?.note ? "Modifier la note" : "Ajouter une note"}
      description={video ? describeVideo(video).title : undefined}
    >
      {video && target ? (
        reading ? (
          <NoteView
            note={video.note ?? ""}
            // Dans le geste du toucher : le champ prend le focus et le clavier s'ouvre.
            onEdit={() => updateSheet({ ...target, mode: "edit" })}
            onClose={closeSheet}
          />
        ) : (
          <NoteForm key={sheetKey} video={video} onDone={closeSheet} />
        )
      ) : null}
    </ResponsiveSheet>
  );
}

function NoteView({ note, onEdit, onClose }: { note: string; onEdit: () => void; onClose: () => void }) {
  return (
    <div className="flex flex-col gap-3 pb-2">
      {/* data-vaul-no-drag : on peut sélectionner le texte et faire défiler une longue note. */}
      <p
        data-vaul-no-drag
        data-testid="note-text"
        className="rounded-xl bg-muted/70 px-3.5 py-3 text-[15px] leading-relaxed break-words whitespace-pre-wrap select-text"
      >
        {note}
      </p>
      <div className="flex gap-2">
        <Button type="button" variant="secondary" size="lg" className="h-11 flex-1 rounded-xl text-[15px]" onClick={onEdit}>
          <Pencil /> Modifier
        </Button>
        <Button type="button" size="lg" className="h-11 flex-1 rounded-xl text-[15px]" onClick={onClose}>
          Fermer
        </Button>
      </div>
    </div>
  );
}

function NoteForm({ video, onDone }: { video: Video; onDone: () => void }) {
  const [value, setValue] = useState(video.note ?? "");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await saveNote(video, value)) onDone();
  }

  return (
    // Feuille raccourcie par le clavier : le champ rétrécit (et défile), les boutons restent visibles.
    <form onSubmit={submit} className="flex min-h-0 flex-col gap-3 pb-2">
      <Textarea
        autoFocus
        value={value}
        maxLength={NOTE_MAX}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Pourquoi cette vidéo ? Une idée à retenir…"
        aria-label="Note personnelle"
        className="min-h-24 shrink rounded-xl"
      />
      <div className="flex shrink-0 gap-2">
        {video.note ? (
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="h-11 rounded-xl text-destructive hover:text-destructive"
            onClick={async () => {
              if (await saveNote(video, "")) onDone();
            }}
          >
            Supprimer
          </Button>
        ) : null}
        <Button type="submit" size="lg" className="h-11 flex-1 rounded-xl text-[15px]">
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
