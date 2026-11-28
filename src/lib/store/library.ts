"use client";

import { create } from "zustand";
import { toast } from "sonner";
import type { Collection, CollectionColor, CollectionPatch, Video, VideoPatch } from "@/types";
import { createRepository, type LibraryRepository, type RemoteChange } from "@/lib/data";
import type { ParsedVideoUrl } from "@/lib/platforms";
import type { VideoMetadata } from "@/lib/metadata/types";
import { createId } from "@/lib/ids";
import { normalizeText } from "@/lib/videos";
import { COLLECTION_NAME_MAX } from "@/lib/collections";

export type LoadStatus = "idle" | "loading" | "ready" | "error";

interface LibraryState {
  status: LoadStatus;
  userId: string | null;
  videos: Video[];
  collections: Collection[];
  /** Données de démonstration locales (mode sans Supabase). */
  demo: boolean;
  /** Données issues du cache faute de réseau. */
  stale: boolean;
  lastLoadedAt: number;
  /** Démarre (ou redémarre) la bibliothèque pour un utilisateur. */
  start: (userId: string) => Promise<void>;
  /** Nouvel essai après une erreur de chargement. */
  reload: () => Promise<void>;
  /** Rechargement silencieux (retour dans l'app, retour du réseau). */
  refresh: () => Promise<void>;
  /** Actualisation demandée (tirer pour actualiser) : false en cas d'échec. */
  sync: () => Promise<boolean>;
  reset: () => void;
  addVideo: (parsed: ParsedVideoUrl) => Promise<Video | null>;
  insertVideo: (video: Video) => Promise<boolean>;
  updateVideo: (id: string, patch: VideoPatch) => Promise<boolean>;
  /** Complète silencieusement les champs vides (titre, auteur, miniature). */
  applyMetadata: (id: string, metadata: VideoMetadata) => Promise<boolean>;
  /** Renvoie la vidéo supprimée (pour « Annuler »), ou null en cas d'échec. */
  deleteVideo: (id: string) => Promise<Video | null>;
  setVideoCollections: (videoId: string, collectionIds: string[]) => Promise<boolean>;
  createCollection: (name: string, color: CollectionColor) => Promise<Collection | null>;
  updateCollection: (id: string, patch: CollectionPatch) => Promise<boolean>;
  deleteCollection: (id: string) => Promise<boolean>;
  clearAll: () => Promise<boolean>;
}

const EMPTY = {
  status: "idle" as LoadStatus,
  userId: null,
  videos: [] as Video[],
  collections: [] as Collection[],
  demo: false,
  stale: false,
  lastLoadedAt: 0,
};

function errorDescription(error: unknown): string | undefined {
  const code = error instanceof Error ? error.message : "";
  switch (code) {
    case "offline":
      return "Pas de connexion internet. Réessayez une fois en ligne.";
    case "storage_full":
      return "Le stockage de l’appareil est plein.";
    case "duplicate_video":
      return "Cette vidéo est déjà enregistrée.";
    case "duplicate_collection":
      return "Une collection porte déjà ce nom.";
    case "not_signed_in":
      return "Session expirée. Reconnectez-vous.";
    default:
      return undefined;
  }
}

// État hors React : le dépôt actif et les compteurs de concurrence.
let repository: LibraryRepository | null = null;
let pendingMutations = 0;
/** Incrémenté à chaque mutation : un rechargement lancé avant est ignoré à son retour. */
let mutationVersion = 0;
let cacheTimer: ReturnType<typeof setTimeout> | null = null;
/** Arrêt de l'écoute temps réel du dépôt actif. */
let unsubscribe: (() => void) | null = null;
let remoteTimer: ReturnType<typeof setTimeout> | null = null;

const sameTime = (a: string | null, b: string | null) =>
  a === b || (a !== null && b !== null && Date.parse(a) === Date.parse(b));

/** Mêmes valeurs (hors collections, absentes des lignes reçues en temps réel). */
function sameVideo(a: Video, b: Video) {
  return (
    a.url === b.url &&
    a.title === b.title &&
    a.thumbnail_url === b.thumbnail_url &&
    a.creator === b.creator &&
    a.status === b.status &&
    a.is_favorite === b.is_favorite &&
    a.note === b.note &&
    sameTime(a.added_at, b.added_at) &&
    sameTime(a.opened_at, b.opened_at) &&
    sameTime(a.viewed_at, b.viewed_at)
  );
}

export const useLibrary = create<LibraryState>()((set, get) => {
  /**
   * Vrai si le changement reçu est déjà dans l'état : écho d'une action faite
   * ici (appliquée de façon optimiste), ou suppression d'une donnée inconnue
   * (les suppressions temps réel ne sont pas filtrées par utilisateur).
   */
  function alreadyApplied(change: RemoteChange): boolean {
    const { videos, collections } = get();
    switch (change.table) {
      case "videos": {
        if (change.type === "DELETE") return !videos.some((v) => v.id === change.id);
        const local = videos.find((v) => v.id === change.video.id);
        return Boolean(local && sameVideo(local, change.video));
      }
      case "collections": {
        if (change.type === "DELETE") return !collections.some((c) => c.id === change.id);
        const local = collections.find((c) => c.id === change.collection.id);
        return Boolean(local && local.name === change.collection.name && local.color === change.collection.color);
      }
      case "video_collections": {
        const video = videos.find((v) => v.id === change.videoId);
        // Vidéo inconnue : son propre ajout déclenche déjà un rechargement.
        if (!video) return true;
        const linked = video.collection_ids.includes(change.collectionId);
        return change.type === "INSERT" ? linked : !linked;
      }
      default:
        return false;
    }
  }

  /** Rechargement silencieux après des changements reçus (regroupés). */
  function scheduleRemoteRefresh(delay = 300) {
    if (remoteTimer) clearTimeout(remoteTimer);
    remoteTimer = setTimeout(async () => {
      remoteTimer = null;
      if (!repository || get().status !== "ready") return;
      // Modification locale en cours d'enregistrement : on attend qu'elle aboutisse.
      if (pendingMutations > 0) return scheduleRemoteRefresh(800);
      const version = mutationVersion;
      await fetchInto(true);
      // Rechargement ignoré à cause d'une modification locale : on recommence.
      if (version !== mutationVersion) scheduleRemoteRefresh(800);
    }, delay);
  }

  function listen(repo: LibraryRepository) {
    unsubscribe?.();
    unsubscribe =
      repo.subscribe?.((change) => {
        if (repo !== repository || alreadyApplied(change)) return;
        scheduleRemoteRefresh();
      }) ?? null;
  }

  function scheduleCacheSave() {
    if (!repository?.saveSnapshot) return;
    if (cacheTimer) clearTimeout(cacheTimer);
    cacheTimer = setTimeout(() => {
      const { videos, collections } = get();
      repository?.saveSnapshot?.({ videos, collections });
    }, 400);
  }

  /**
   * Applique un changement de façon optimiste, le persiste, et restaure
   * l'état précédent si la persistance échoue.
   */
  async function commit(
    apply: (state: LibraryState) => Partial<LibraryState>,
    persist: (repo: LibraryRepository) => Promise<void>,
    /** null : échec silencieux (tâches d'arrière-plan). */
    failureMessage: string | null,
  ): Promise<boolean> {
    const repo = repository;
    if (!repo) return false;
    const before = { videos: get().videos, collections: get().collections, demo: get().demo };
    mutationVersion += 1;
    pendingMutations += 1;
    set(apply(get()));
    try {
      await persist(repo);
      scheduleCacheSave();
      return true;
    } catch (error) {
      if (repo === repository) set(before);
      if (failureMessage) toast.error(failureMessage, { description: errorDescription(error) });
      return false;
    } finally {
      pendingMutations -= 1;
    }
  }

  /** false si le chargement a échoué (true aussi quand le résultat est ignoré). */
  async function fetchInto(silent: boolean): Promise<boolean> {
    const repo = repository;
    if (!repo) return false;
    const version = mutationVersion;
    if (!silent) set({ status: "loading" });
    try {
      const snapshot = await repo.load();
      // Résultat obsolète : utilisateur changé ou mutation survenue entre-temps.
      if (repo !== repository || (silent && version !== mutationVersion)) return true;
      set({
        status: "ready",
        videos: snapshot.videos,
        collections: snapshot.collections,
        demo: snapshot.demo ?? false,
        stale: snapshot.stale ?? false,
        lastLoadedAt: Date.now(),
      });
      return true;
    } catch {
      if (repo !== repository) return true;
      if (!silent) set({ status: "error" });
      return false;
    }
  }

  function nameTaken(name: string, exceptId?: string) {
    const key = normalizeText(name);
    return get().collections.some((c) => c.id !== exceptId && normalizeText(c.name) === key);
  }

  return {
    ...EMPTY,

    async start(userId) {
      if (get().userId === userId && repository) return;
      repository = createRepository(userId);
      set({ ...EMPTY, userId });
      listen(repository);
      await fetchInto(false);
    },

    async reload() {
      await fetchInto(false);
    },

    async refresh() {
      if (get().status !== "ready" || pendingMutations > 0) return;
      await fetchInto(true);
    },

    async sync() {
      const { status } = get();
      if (status === "error") return fetchInto(false);
      // Chargement déjà en cours, ou modification en cours d'enregistrement
      // (recharger maintenant écraserait l'état optimiste) : rien à faire.
      if (status !== "ready" || pendingMutations > 0) return true;
      return fetchInto(true);
    },

    reset() {
      unsubscribe?.();
      unsubscribe = null;
      if (remoteTimer) clearTimeout(remoteTimer);
      repository = null;
      set({ ...EMPTY });
    },

    async addVideo(parsed) {
      const { userId } = get();
      if (!userId) return null;
      const video: Video = {
        id: createId(),
        user_id: userId,
        url: parsed.url,
        canonical_url: parsed.canonicalUrl,
        platform: parsed.platform,
        title: null,
        thumbnail_url: parsed.thumbnailUrl,
        creator: parsed.creator,
        status: "pending",
        is_favorite: false,
        note: null,
        added_at: new Date().toISOString(),
        opened_at: null,
        viewed_at: null,
        collection_ids: [],
      };
      return (await get().insertVideo(video)) ? video : null;
    },

    insertVideo(video) {
      if (get().videos.some((v) => v.canonical_url === video.canonical_url)) {
        toast.error("Cette vidéo est déjà enregistrée.");
        return Promise.resolve(false);
      }
      return commit(
        (s) => ({ videos: [video, ...s.videos] }),
        (repo) => repo.insertVideo(video),
        "Impossible d’ajouter la vidéo",
      );
    },

    updateVideo(id, patch) {
      return commit(
        (s) => ({ videos: s.videos.map((v) => (v.id === id ? { ...v, ...patch } : v)) }),
        (repo) => repo.updateVideo(id, patch),
        "Modification non enregistrée",
      );
    },

    applyMetadata(id, metadata) {
      const video = get().videos.find((v) => v.id === id);
      if (!video) return Promise.resolve(false);
      const patch: VideoPatch = {};
      if (!video.title && metadata.title) patch.title = metadata.title;
      if (!video.creator && metadata.creator) patch.creator = metadata.creator;
      if (!video.thumbnail_url && metadata.thumbnailUrl) patch.thumbnail_url = metadata.thumbnailUrl;
      if (!Object.keys(patch).length) return Promise.resolve(true);
      return commit(
        (s) => ({ videos: s.videos.map((v) => (v.id === id ? { ...v, ...patch } : v)) }),
        (repo) => repo.updateVideo(id, patch),
        null,
      );
    },

    async deleteVideo(id) {
      const video = get().videos.find((v) => v.id === id);
      if (!video) return null;
      const ok = await commit(
        (s) => ({ videos: s.videos.filter((v) => v.id !== id) }),
        (repo) => repo.deleteVideo(id),
        "Suppression impossible",
      );
      return ok ? video : null;
    },

    setVideoCollections(videoId, collectionIds) {
      const ids = [...new Set(collectionIds)];
      return commit(
        (s) => ({
          videos: s.videos.map((v) => (v.id === videoId ? { ...v, collection_ids: ids } : v)),
        }),
        (repo) => repo.setVideoCollections(videoId, ids),
        "Classement non enregistré",
      );
    },

    async createCollection(rawName, color) {
      const { userId } = get();
      const name = rawName.trim().slice(0, COLLECTION_NAME_MAX);
      if (!name || !userId) return null;
      if (nameTaken(name)) {
        toast.error("Une collection porte déjà ce nom.");
        return null;
      }
      const collection: Collection = {
        id: createId(),
        user_id: userId,
        name,
        color,
        created_at: new Date().toISOString(),
      };
      const ok = await commit(
        (s) => ({ collections: [...s.collections, collection] }),
        (repo) => repo.insertCollection(collection),
        "Impossible de créer la collection",
      );
      return ok ? collection : null;
    },

    updateCollection(id, patch) {
      const next: CollectionPatch = { ...patch };
      if (next.name !== undefined) {
        next.name = next.name.trim().slice(0, COLLECTION_NAME_MAX);
        if (!next.name) return Promise.resolve(false);
        if (nameTaken(next.name, id)) {
          toast.error("Une collection porte déjà ce nom.");
          return Promise.resolve(false);
        }
      }
      return commit(
        (s) => ({
          collections: s.collections.map((c) => (c.id === id ? { ...c, ...next } : c)),
        }),
        (repo) => repo.updateCollection(id, next),
        "Modification non enregistrée",
      );
    },

    deleteCollection(id) {
      return commit(
        (s) => ({
          collections: s.collections.filter((c) => c.id !== id),
          videos: s.videos.map((v) =>
            v.collection_ids.includes(id)
              ? { ...v, collection_ids: v.collection_ids.filter((cid) => cid !== id) }
              : v,
          ),
        }),
        (repo) => repo.deleteCollection(id),
        "Suppression impossible",
      );
    },

    clearAll() {
      return commit(
        () => ({ videos: [], collections: [], demo: false }),
        (repo) => repo.clear(),
        "Impossible d’effacer les données",
      );
    },
  };
});

export function useVideo(id: string | null | undefined): Video | undefined {
  return useLibrary((s) => (id ? s.videos.find((v) => v.id === id) : undefined));
}

export function useCollection(id: string | null | undefined): Collection | undefined {
  return useLibrary((s) => (id ? s.collections.find((c) => c.id === id) : undefined));
}
