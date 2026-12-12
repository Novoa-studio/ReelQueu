import type { Collection, Platform, Video, VideoKind } from "@/types";
import { getEmbed, getPlatform, safeParseVideoUrl, type EmbedInfo } from "@/lib/platforms";

const KIND_LABELS: Record<VideoKind, string> = {
  reel: "Reel",
  short: "Short",
  video: "Vidéo",
  post: "Publication",
  link: "Lien",
  episode: "Épisode",
  track: "Titre",
  album: "Album",
  playlist: "Playlist",
  podcast: "Podcast",
};

export interface VideoDisplay {
  title: string;
  /** Vrai si le titre est généré faute de métadonnées. */
  isFallbackTitle: boolean;
  platformLabel: string;
  platformColor: string;
  kind: VideoKind;
  hostname: string;
  /** Lecteur ou aperçu officiel disponible. */
  embed: EmbedInfo | null;
  /** Contenu audio (podcast, musique) : on l'écoute plutôt qu'on le regarde. */
  isAudio: boolean;
}

// Les vidéos sont immuables dans le store : un WeakMap suffit à mémoriser l'affichage.
const displayCache = new WeakMap<Video, VideoDisplay>();

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function describeVideo(video: Video): VideoDisplay {
  const cached = displayCache.get(video);
  if (cached) return cached;

  const platform = getPlatform(video.platform);
  const kind = safeParseVideoUrl(video.url)?.kind ?? "link";
  const hostname = hostnameOf(video.url);

  let title = video.title?.trim() || "";
  const isFallbackTitle = !title;
  if (isFallbackTitle) {
    if (video.platform === "other") {
      title = `Vidéo sur ${hostname}`;
    } else {
      const base = `${KIND_LABELS[kind]} ${platform.label}`;
      title = video.creator ? `${base} de ${video.creator}` : base;
    }
  }

  const display: VideoDisplay = {
    title,
    isFallbackTitle,
    platformLabel: platform.label,
    platformColor: platform.color,
    kind,
    hostname,
    embed: getEmbed(video.url),
    isAudio: video.platform === "spotify",
  };
  displayCache.set(video, display);
  return display;
}

/* ---------------------------------------------------------------------------
 * Sources et formats : on met en avant ce qui se regarde (ou s'écoute) en
 * entier, plutôt que le défilement de contenus courts.
 * ------------------------------------------------------------------------- */

/** Ordre d'affichage des sources : du plus long (podcasts, vidéos) au plus court (Reels, TikTok). */
export const PLATFORM_ORDER = [
  "spotify",
  "youtube",
  "instagram",
  "tiktok",
  "vimeo",
  "facebook",
  "x",
  "other",
] as const satisfies readonly Platform[];

/**
 * Formats longs : vidéos YouTube et Vimeo (hors Shorts), épisodes et
 * podcasts Spotify. La musique, les Reels et les TikTok n'en sont pas.
 */
export function isLongForm(video: Video): boolean {
  const { kind } = describeVideo(video);
  if (video.platform === "spotify") return kind === "episode" || kind === "podcast";
  return (video.platform === "youtube" || video.platform === "vimeo") && kind === "video";
}

/** Contenus courts, faits pour enchaîner : Reels, Shorts, TikTok, publications. */
export function isShortForm(video: Video): boolean {
  const { kind } = describeVideo(video);
  if (kind === "short" || kind === "reel") return true;
  return kind !== "link" && ["instagram", "tiktok", "facebook", "x"].includes(video.platform);
}

/** « un Reel », « un Short », « une publication », « une vidéo ». */
export function contentPhrase(video: Video): string {
  const { kind } = describeVideo(video);
  if (kind === "reel") return "un Reel";
  if (kind === "short") return "un Short";
  if (kind === "post") return "une publication";
  if (kind === "episode") return "un épisode";
  if (kind === "track") return "un titre";
  return "une vidéo";
}

/** Filtre de la file : tout, formats longs, ou une source. */
export type SourceFilter = "all" | "long" | Platform;

export function matchesSource(video: Video, filter: SourceFilter): boolean {
  if (filter === "all") return true;
  if (filter === "long") return isLongForm(video);
  return video.platform === filter;
}

export interface SourceCounts {
  total: number;
  long: number;
  /** Sources présentes, dans l'ordre PLATFORM_ORDER, avec leur nombre de contenus. */
  platforms: { platform: Platform; count: number }[];
}

export function countSources(videos: Video[]): SourceCounts {
  const byPlatform = new Map<Platform, number>();
  let long = 0;
  for (const video of videos) {
    byPlatform.set(video.platform, (byPlatform.get(video.platform) ?? 0) + 1);
    if (isLongForm(video)) long += 1;
  }
  return {
    total: videos.length,
    long,
    platforms: PLATFORM_ORDER.filter((p) => byPlatform.has(p)).map((platform) => ({
      platform,
      count: byPlatform.get(platform) ?? 0,
    })),
  };
}

/** Le filtre n'a de sens que s'il départage : plusieurs sources, ou des formats longs et courts. */
export function hasSourceChoice({ total, long, platforms }: SourceCounts): boolean {
  return platforms.length > 1 || (long > 0 && long < total);
}

/** Une note saisie (pas seulement des espaces). */
export function hasNote(video: Video): boolean {
  return Boolean(video.note?.trim());
}

export function isSeen(video: Video): boolean {
  return video.status !== "pending";
}

const DAY_MS = 86_400_000;

/**
 * « Laisser filer » : un contenu resté trop longtemps à regarder quitte la file
 * (consultable dans la Bibliothèque, rien n'est supprimé). La liste reste une
 * petite sélection fraîche, pas un stock à écouler. Les favoris ne filent
 * jamais. Un format court (Reel, Short, TikTok…) file au bout de 7 jours : s'il
 * n'a pas été regardé en une semaine, il ne le sera pas. Le reste (podcast,
 * longue vidéo) peut attendre 30 jours. Même règle dans add_shared_video (SQL).
 */
export const LET_GO_SHORT_DAYS = 7;
export const LET_GO_AFTER_DAYS = 30;

export function letGoAfterDays(video: Video): number {
  return isShortForm(video) ? LET_GO_SHORT_DAYS : LET_GO_AFTER_DAYS;
}

/** Instant (ms) où le contenu quitte la file s'il n'a pas été regardé. */
export function letGoAt(video: Video): number {
  return Date.parse(video.added_at) + letGoAfterDays(video) * DAY_MS;
}

/** `now` : horloge de useNow (0 avant le montage : rien ne file pendant le prérendu). */
export function isLetGo(video: Video, now: number): boolean {
  if (!now || video.status !== "pending" || video.is_favorite) return false;
  return now > letGoAt(video);
}

/** Regardée (passée en « Vue ») aujourd'hui, jour local. Compte du rappel et de la file. */
export function isViewedToday(video: Video, now: number = Date.now()): boolean {
  if (video.status !== "viewed" || !video.viewed_at) return false;
  return new Date(video.viewed_at).toDateString() === new Date(now).toDateString();
}

/** Dans la file « À regarder » : à regarder et pas encore laissé filer. */
export function isQueued(video: Video, now: number): boolean {
  return video.status === "pending" && !isLetGo(video, now);
}

/* ----------------------------------------------------------------------------
 * Dates
 * ------------------------------------------------------------------------- */

const rtf = new Intl.RelativeTimeFormat("fr", { numeric: "auto" });
const shortDate = new Intl.DateTimeFormat("fr", { day: "numeric", month: "short" });
const longDate = new Intl.DateTimeFormat("fr", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function formatRelativeDate(iso: string, now: number = Date.now()): string {
  const date = new Date(iso);
  const time = date.getTime();
  if (Number.isNaN(time)) return "";
  const seconds = Math.round((time - now) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 60) return "à l’instant";
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), "hour");
  if (abs < 7 * 86400) return rtf.format(Math.round(seconds / 86400), "day");
  return date.getFullYear() === new Date(now).getFullYear()
    ? shortDate.format(date)
    : longDate.format(date);
}

export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count > 1 ? plural : singular}`;
}

/* ----------------------------------------------------------------------------
 * Recherche, filtres, tri
 * ------------------------------------------------------------------------- */

export type StatusFilter = "all" | "pending" | "seen";

export const STATUS_FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Toutes" },
  { value: "pending", label: "À regarder" },
  { value: "seen", label: "Vues" },
];

export interface VideoQuery {
  text?: string;
  status?: StatusFilter;
  favoritesOnly?: boolean;
  longOnly?: boolean;
  platform?: Platform | null;
  collectionId?: string | null;
}

export type VideoSort = "added_desc" | "added_asc" | "viewed_desc";

export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

function searchableText(video: Video): string {
  const display = describeVideo(video);
  return normalizeText(
    [display.title, video.creator, display.platformLabel, video.note]
      .filter(Boolean)
      .join(" "),
  );
}

export function filterVideos(videos: Video[], query: VideoQuery): Video[] {
  const terms = query.text ? normalizeText(query.text).split(/\s+/).filter(Boolean) : [];
  return videos.filter((video) => {
    if (query.status === "pending" && video.status !== "pending") return false;
    if (query.status === "seen" && video.status === "pending") return false;
    if (query.favoritesOnly && !video.is_favorite) return false;
    if (query.longOnly && !isLongForm(video)) return false;
    if (query.platform && video.platform !== query.platform) return false;
    if (query.collectionId && !video.collection_ids.includes(query.collectionId)) {
      return false;
    }
    if (terms.length) {
      const haystack = searchableText(video);
      return terms.every((term) => haystack.includes(term));
    }
    return true;
  });
}

export function sortVideos(videos: Video[], sort: VideoSort): Video[] {
  const sorted = [...videos];
  switch (sort) {
    case "added_asc":
      return sorted.sort((a, b) => a.added_at.localeCompare(b.added_at));
    case "viewed_desc":
      return sorted.sort((a, b) =>
        (b.viewed_at ?? b.added_at).localeCompare(a.viewed_at ?? a.added_at),
      );
    case "added_desc":
    default:
      return sorted.sort((a, b) => b.added_at.localeCompare(a.added_at));
  }
}

export function findDuplicate(videos: Video[], canonicalUrl: string): Video | undefined {
  return videos.find((v) => v.canonical_url === canonicalUrl);
}

export function collectionsOf(video: Video, collections: Collection[]): Collection[] {
  if (!video.collection_ids.length) return [];
  return collections.filter((c) => video.collection_ids.includes(c.id));
}
