import "server-only";
import { cacheLife } from "next/cache";
import type { ParsedVideoUrl } from "@/lib/platforms";
import { captionToTitle, decodeEntities, extractMeta, htmlToText } from "./text";
import { EMPTY_METADATA, instagramThumbnailPath, type VideoMetadata } from "./types";

/**
 * Récupération des informations publiques d'une vidéo, côté serveur.
 *
 * - Instagram : Meta a retiré titre, auteur et miniature de son API oEmbed le
 *   3 novembre 2025 et recommande de lire les métadonnées HTML de la
 *   publication. On lit donc ses balises Open Graph (publiques, sans
 *   connexion), avec la page d'intégration officielle en secours.
 * - YouTube, TikTok, Vimeo : endpoints oEmbed publics officiels.
 * - Spotify : balises Open Graph de la page publique, oEmbed en secours.
 *
 * Seules des URL construites ici à partir d'un identifiant validé sont
 * appelées : jamais l'adresse fournie par le client (pas de SSRF).
 */

/** Agent identifié honnêtement, comme un service d'aperçu de liens. */
export const FETCH_USER_AGENT = "ReelQueue/1.0 (link preview; +https://reelqueue.vercel.app)";
const TIMEOUT_MS = 6000;

async function fetchText(url: string, accept = "text/html"): Promise<{ text: string; finalUrl: string } | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": FETCH_USER_AGENT,
        Accept: accept,
        // Textes Open Graph en anglais : un seul format à analyser.
        "Accept-Language": "en-US,en;q=0.8",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return { text: await res.text(), finalUrl: res.url };
  } catch {
    return null;
  }
}

async function fetchJson<T>(url: string): Promise<T | null> {
  const result = await fetchText(url, "application/json");
  if (!result) return null;
  try {
    return JSON.parse(result.text) as T;
  } catch {
    return null;
  }
}

/* ----------------------------------------------------------------------------
 * Instagram
 * ------------------------------------------------------------------------- */

const IG_RESERVED = new Set(["p", "reel", "reels", "tv", "explore", "accounts", "stories", "share"]);

function creatorFromInstagramUrl(url: string | null): string | null {
  if (!url) return null;
  const match = url.match(/instagram\.com\/([A-Za-z0-9._]{1,30})\/(?:reels?|p|tv)\//);
  return match && !IG_RESERVED.has(match[1]) ? `@${match[1]}` : null;
}

/** Balises Open Graph de la page publique de la publication. */
async function instagramFromPostPage(shortcode: string): Promise<VideoMetadata | null> {
  const page = await fetchText(`https://www.instagram.com/p/${shortcode}/`);
  // Redirection vers la connexion ou une page d'erreur : pas d'aperçu public.
  if (!page || !/instagram\.com\/(?:[^/]+\/)?(?:p|reels?|tv)\//.test(page.finalUrl)) return null;

  const ogTitle = extractMeta(page.text, "og:title");
  const ogDescription = extractMeta(page.text, "og:description");
  const ogUrl = extractMeta(page.text, "og:url");
  if (!ogTitle && !ogDescription) return null;

  // « NOM on Instagram: "légende" »
  const caption =
    ogTitle?.match(/ on Instagram: "([\s\S]*)"\s*$/)?.[1] ??
    ogDescription?.match(/: "([\s\S]*)"\.?\s*$/)?.[1] ??
    null;
  // « 27K likes, 167 comments - compte on December 14, 2025: … »
  const usernameFromDescription = ogDescription?.match(/ - ([A-Za-z0-9._]{1,30}) on /)?.[1];

  return {
    title: captionToTitle(caption),
    creator:
      creatorFromInstagramUrl(ogUrl) ?? (usernameFromDescription ? `@${usernameFromDescription}` : null),
    thumbnailUrl: instagramThumbnailPath(shortcode),
  };
}

/** Page d'intégration officielle (conçue pour être affichée par des sites tiers). */
async function instagramFromEmbedPage(shortcode: string): Promise<VideoMetadata | null> {
  const page = await fetchText(`https://www.instagram.com/p/${shortcode}/embed/captioned/`);
  if (!page) return null;
  const username = page.text.match(/class="UsernameText">([^<]+)</)?.[1]?.trim();
  const captionHtml = page.text.match(/class="Caption">([\s\S]*?)<div class="CaptionComments/)?.[1];
  if (!username && !captionHtml) return null;
  const caption = captionHtml
    ? htmlToText(captionHtml.replace(/<a class="CaptionUsername"[\s\S]*?<\/a>/, ""))
    : null;
  return {
    title: captionToTitle(caption),
    creator: username ? `@${decodeEntities(username)}` : null,
    thumbnailUrl: instagramThumbnailPath(shortcode),
  };
}

async function instagramMetadata(shortcode: string): Promise<VideoMetadata> {
  const fromPage = await instagramFromPostPage(shortcode);
  if (fromPage?.title && fromPage.creator) return fromPage;
  const fromEmbed = await instagramFromEmbedPage(shortcode);
  return {
    title: fromPage?.title ?? fromEmbed?.title ?? null,
    creator: fromPage?.creator ?? fromEmbed?.creator ?? null,
    thumbnailUrl: instagramThumbnailPath(shortcode),
  };
}

/* ----------------------------------------------------------------------------
 * oEmbed publics (YouTube, TikTok, Vimeo)
 * ------------------------------------------------------------------------- */

interface OEmbed {
  title?: string;
  author_name?: string;
  author_unique_id?: string;
  thumbnail_url?: string;
}

function clean(value: string | undefined, max: number): string | null {
  const text = value?.replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

async function oembedMetadata(endpoint: string, options: { keepThumbnail: boolean }): Promise<VideoMetadata> {
  const data = await fetchJson<OEmbed>(endpoint);
  if (!data) return EMPTY_METADATA;
  return {
    title: captionToTitle(data.title) ?? clean(data.title, 140),
    creator: data.author_unique_id ? `@${data.author_unique_id}` : clean(data.author_name, 120),
    thumbnailUrl: options.keepThumbnail && data.thumbnail_url?.startsWith("https://") ? data.thumbnail_url : null,
  };
}

/* ----------------------------------------------------------------------------
 * Spotify (épisodes de podcast, titres, albums, playlists)
 * ------------------------------------------------------------------------- */

const SPOTIFY_PAGE = /^https:\/\/(open\.spotify\.com|spotify\.link)\//;
/** Premier segment des descriptions Spotify qui n'est pas un auteur. */
const SPOTIFY_TYPE_WORDS = new Set(["podcast", "playlist", "album", "single", "ep", "episode", "song"]);
const SPOTIFY_IMAGE = /^https:\/\/([a-z0-9-]+\.)?(scdn\.co|spotifycdn\.com)\//;

/**
 * og:description vaut « Rick Astley · Album · Song · 1987 », « Le podcast ·
 * Episode » ou « Podcast · Joe Rogan · … » : l'auteur est le premier segment
 * qui n'est pas un type de contenu.
 */
function spotifyCreator(description: string | null): string | null {
  const parts = description?.split(" · ").map((p) => p.trim()) ?? [];
  return parts.find((p) => p && !SPOTIFY_TYPE_WORDS.has(p.toLowerCase())) ?? null;
}

/**
 * Balises Open Graph de la page publique (titre, artiste ou podcast,
 * pochette), oEmbed officiel en secours. Les pochettes du CDN de Spotify
 * s'affichent directement (adresses stables, sans restriction d'origine).
 */
async function spotifyMetadata(pageUrl: string): Promise<VideoMetadata> {
  if (!SPOTIFY_PAGE.test(pageUrl)) return EMPTY_METADATA;
  const page = await fetchText(pageUrl);
  if (page) {
    // Type d'après l'adresse finale (les liens courts spotify.link redirigent).
    const type = page.finalUrl.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(\w+)\//)?.[1] ?? "";
    const rawTitle = extractMeta(page.text, "og:title") ?? "";
    // Album : « Listen to Titre - Album by Artiste | Spotify ».
    const album = rawTitle.match(/^Listen to (.+?) - (?:Album|Single|EP|Compilation) by (.+?) \| Spotify$/i);
    const title = clean(album?.[1] ?? rawTitle.replace(/ \| Spotify$/, ""), 140);
    let creator: string | null;
    if (type === "playlist") {
      // La description d'une playlist est un texte libre : seul le compte créateur est fiable.
      const user = extractMeta(page.text, "music:creator")?.match(/\/user\/([^/?#]+)/)?.[1];
      creator = user === "spotify" ? "Spotify" : null;
    } else {
      creator =
        clean(album?.[2], 120) ??
        clean(extractMeta(page.text, "music:musician_description") ?? undefined, 120) ??
        clean(spotifyCreator(extractMeta(page.text, "og:description")) ?? undefined, 120);
    }
    const image = extractMeta(page.text, "og:image");
    if (title) {
      return { title, creator, thumbnailUrl: image && SPOTIFY_IMAGE.test(image) ? image : null };
    }
  }
  const data = await fetchJson<OEmbed>(`https://open.spotify.com/oembed?url=${encodeURIComponent(pageUrl)}`);
  return {
    title: clean(data?.title, 140),
    creator: null,
    thumbnailUrl: data?.thumbnail_url && SPOTIFY_IMAGE.test(data.thumbnail_url) ? data.thumbnail_url : null,
  };
}

/* ----------------------------------------------------------------------------
 * Point d'entrée
 * ------------------------------------------------------------------------- */

type MetadataKey = Pick<ParsedVideoUrl, "platform" | "externalId" | "canonicalUrl">;

/**
 * Informations publiques d'une vidéo, avec un cache partagé par vidéo : le
 * même Reel n'interroge Instagram qu'une fois (pour tous les utilisateurs,
 * le raccourci et l'app), ce qui limite le risque de blocage des serveurs.
 */
export async function fetchVideoMetadata(parsed: ParsedVideoUrl): Promise<VideoMetadata> {
  return cachedVideoMetadata(parsed.platform, parsed.externalId, parsed.canonicalUrl);
}

async function cachedVideoMetadata(
  platform: ParsedVideoUrl["platform"],
  externalId: string | null,
  canonicalUrl: string,
): Promise<VideoMetadata> {
  "use cache: remote";
  const metadata = await loadVideoMetadata({ platform, externalId, canonicalUrl });
  if (metadata.title || metadata.creator) {
    // Titre et compte d'une publication ne changent presque jamais.
    cacheLife("weeks");
  } else {
    // Rien d'exploitable (publication privée, plateforme indisponible…) :
    // gardé peu de temps, pour réessayer bientôt sans insister en boucle.
    cacheLife("minutes");
  }
  return metadata;
}

async function loadVideoMetadata(parsed: MetadataKey): Promise<VideoMetadata> {
  const id = parsed.externalId;
  switch (parsed.platform) {
    case "instagram":
      return id ? instagramMetadata(id) : EMPTY_METADATA;
    case "spotify":
      // Adresse reconstruite par le parseur (open.spotify.com ou spotify.link uniquement).
      return spotifyMetadata(parsed.canonicalUrl);
    case "youtube":
      if (!id) return EMPTY_METADATA;
      return {
        ...(await oembedMetadata(
          `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`,
          { keepThumbnail: false },
        )),
        thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      };
    case "tiktok":
      // Miniatures TikTok signées et à durée limitée : on ne les conserve pas.
      return oembedMetadata(
        `https://www.tiktok.com/oembed?url=${encodeURIComponent(parsed.canonicalUrl)}`,
        { keepThumbnail: false },
      );
    case "vimeo":
      if (!id) return EMPTY_METADATA;
      return oembedMetadata(
        `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(`https://vimeo.com/${id}`)}`,
        { keepThumbnail: true },
      );
    default:
      return EMPTY_METADATA;
  }
}
