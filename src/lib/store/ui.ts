"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Platform } from "@/types";

export type SheetData =
  | { type: "add"; initialUrl?: string }
  /** `view` : lecture seule (« Voir la note ») ; sinon, saisie. */
  | { type: "note"; videoId: string; mode?: "view" | "edit" }
  | { type: "collections"; videoId: string }
  | { type: "collection-form"; collectionId?: string }
  | { type: "account" };

export type QueueSort = "added_desc" | "added_asc";
export type ViewMode = "list" | "grid";
export type LibraryTab = "seen" | "letgo";

/**
 * Mode cinéma : visionnage plein écran, vidéo par vidéo. `ids` est figé à
 * l'ouverture (ordre de la liste d'origine) pour que les vidéos ne
 * disparaissent pas pendant qu'on les regarde.
 */
export interface CinemaState {
  ids: string[];
  startId: string;
  key: number;
}

/** Mode tri : une carte à la fois, à garder ou supprimer. `ids` est figé à l'ouverture. */
export interface TriageState {
  ids: string[];
  key: number;
}

/**
 * Menu contextuel de l'appui long : copie figée de la carte (aperçu, comme
 * sur iOS) et sa position à l'écran au moment de l'appui.
 */
export interface ContextMenuState {
  videoId: string;
  rect: { x: number; y: number; width: number; height: number };
  preview: HTMLElement;
  key: number;
}

/** Miroir au retour : « 14 min sur Instagram pour un Reel ». */
export interface ReturnMirrorState {
  awayMs: number;
  platform: Platform;
  /** « un Reel », « un Short »… */
  phrase: string;
  key: number;
}

interface UIState {
  /**
   * Dernière feuille demandée. Elle reste renseignée pendant l'animation de
   * fermeture ; `sheetOpen` pilote la visibilité, `sheetKey` réinitialise
   * les formulaires à chaque ouverture.
   */
  sheet: SheetData | null;
  sheetOpen: boolean;
  sheetKey: number;
  openSheet: (sheet: SheetData) => void;
  /** Change la feuille ouverte sans la rouvrir (ex. note : lecture → saisie). */
  updateSheet: (sheet: SheetData) => void;
  closeSheet: () => void;
  cinema: CinemaState | null;
  openCinema: (ids: string[], startId: string) => void;
  closeCinema: () => void;
  triage: TriageState | null;
  openTriage: (ids: string[]) => void;
  closeTriage: () => void;
  contextMenu: ContextMenuState | null;
  /** Ouvre le menu de l'appui long sur la carte `element`. */
  openContextMenu: (videoId: string, element: HTMLElement) => void;
  closeContextMenu: () => void;
  mirror: ReturnMirrorState | null;
  showReturnMirror: (mirror: Omit<ReturnMirrorState, "key">) => void;
  closeReturnMirror: () => void;
  /** Écran « Bonne pause » (après « Faire une pause » : une app web ne peut pas se fermer). */
  pauseScreen: boolean;
  startPause: () => void;
  endPause: () => void;
  /** Onglet de la Bibliothèque : vidéos vues, ou laissées filer. */
  libraryTab: LibraryTab;
  setLibraryTab: (tab: LibraryTab) => void;
  /** Réglages (Compte et réglages), conservés sur l'appareil. */
  showMilestones: boolean;
  setShowMilestones: (value: boolean) => void;
  showTodayCount: boolean;
  setShowTodayCount: (value: boolean) => void;
  showMirror: boolean;
  setShowMirror: (value: boolean) => void;
  /** Semaine (lundi, AAAA-MM-JJ) dont la carte « Votre semaine » a été fermée. */
  recapDismissedWeek: string | null;
  dismissRecap: (week: string) => void;
  /** Préférences d'affichage, conservées sur l'appareil. */
  queueSort: QueueSort;
  toggleQueueSort: () => void;
  viewMode: ViewMode;
  toggleViewMode: () => void;
  demoNoticeDismissed: boolean;
  dismissDemoNotice: () => void;
}

export const useUI = create<UIState>()(
  persist(
    (set) => ({
      sheet: null,
      sheetOpen: false,
      sheetKey: 0,
      openSheet: (sheet) => set((s) => ({ sheet, sheetOpen: true, sheetKey: s.sheetKey + 1 })),
      updateSheet: (sheet) => set({ sheet }),
      closeSheet: () => set({ sheetOpen: false }),
      cinema: null,
      openCinema: (ids, startId) =>
        set((s) => ({
          cinema: { ids: ids.includes(startId) ? ids : [startId, ...ids], startId, key: (s.cinema?.key ?? 0) + 1 },
          sheetOpen: false,
        })),
      closeCinema: () => set({ cinema: null }),
      triage: null,
      openTriage: (ids) => set((s) => ({ triage: { ids, key: (s.triage?.key ?? 0) + 1 }, sheetOpen: false })),
      closeTriage: () => set({ triage: null }),
      contextMenu: null,
      openContextMenu: (videoId, element) => {
        const r = element.getBoundingClientRect();
        const preview = element.cloneNode(true) as HTMLElement;
        // Aperçu inerte : ni identifiants en double, ni éléments activables.
        preview.removeAttribute("data-pressing");
        preview.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
        preview.setAttribute("inert", "");
        preview.setAttribute("aria-hidden", "true");
        set((s) => ({
          contextMenu: {
            videoId,
            rect: { x: r.left, y: r.top, width: r.width, height: r.height },
            preview,
            key: (s.contextMenu?.key ?? 0) + 1,
          },
        }));
      },
      closeContextMenu: () => set({ contextMenu: null }),
      mirror: null,
      showReturnMirror: (mirror) => set((s) => ({ mirror: { ...mirror, key: (s.mirror?.key ?? 0) + 1 } })),
      closeReturnMirror: () => set({ mirror: null }),
      pauseScreen: false,
      startPause: () => set({ pauseScreen: true, cinema: null, triage: null, sheetOpen: false, contextMenu: null, mirror: null }),
      endPause: () => set({ pauseScreen: false }),
      libraryTab: "seen",
      setLibraryTab: (libraryTab) => set({ libraryTab }),
      showMilestones: true,
      setShowMilestones: (showMilestones) => set({ showMilestones }),
      showTodayCount: true,
      setShowTodayCount: (showTodayCount) => set({ showTodayCount }),
      showMirror: true,
      setShowMirror: (showMirror) => set({ showMirror }),
      recapDismissedWeek: null,
      dismissRecap: (recapDismissedWeek) => set({ recapDismissedWeek }),
      queueSort: "added_desc",
      toggleQueueSort: () =>
        set((s) => ({ queueSort: s.queueSort === "added_desc" ? "added_asc" : "added_desc" })),
      viewMode: "grid",
      toggleViewMode: () => set((s) => ({ viewMode: s.viewMode === "list" ? "grid" : "list" })),
      demoNoticeDismissed: false,
      dismissDemoNotice: () => set({ demoNoticeDismissed: true }),
    }),
    {
      name: "reelqueue:ui:v1",
      // v1 : la grille devient l'affichage par défaut (bascule unique des préférences existantes).
      version: 1,
      migrate: (persisted, version) => {
        const state = (persisted ?? {}) as Record<string, unknown>;
        return version < 1 ? { ...state, viewMode: "grid" } : state;
      },
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        showMilestones: s.showMilestones,
        showTodayCount: s.showTodayCount,
        showMirror: s.showMirror,
        recapDismissedWeek: s.recapDismissedWeek,
        queueSort: s.queueSort,
        viewMode: s.viewMode,
        demoNoticeDismissed: s.demoNoticeDismissed,
      }),
      // Réhydratation déclenchée après le montage, pour que le HTML prérendu corresponde.
      skipHydration: true,
    },
  ),
);

export function useSheetOpen(type: SheetData["type"]): boolean {
  return useUI((s) => s.sheetOpen && s.sheet?.type === type);
}
