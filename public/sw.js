/*
 * Service worker de ReelQueue : ouverture rapide et consultation hors ligne.
 *
 * - Pages (navigations) : réseau d'abord, avec un délai maximal ; sinon la
 *   dernière copie gardée sur l'appareil. Le réseau reste prioritaire pour
 *   qu'une ancienne version de l'app ne tourne jamais face au nouveau serveur.
 * - Fichiers de l'app (/_next/static : JS, CSS, polices) : servis depuis
 *   l'appareil. Leur nom change à chaque version : jamais périmés.
 * - Miniatures (relais Instagram), icônes, écrans de démarrage : depuis
 *   l'appareil, rafraîchis en arrière-plan.
 * - Jamais interceptés : données (Supabase, autres domaines), /api,
 *   navigation interne de Next (RSC), requêtes autres que GET.
 *
 * Changer VERSION vide les anciens caches à l'activation.
 */
const VERSION = "v1";
const PAGES = `rq-pages-${VERSION}`;
const STATIC = `rq-static-${VERSION}`;
const IMAGES = `rq-images-${VERSION}`;
const CACHES = [PAGES, STATIC, IMAGES];

/** Délai maximal d'attente du réseau pour une page avant la copie locale. */
const NAVIGATION_TIMEOUT_MS = 2500;
const MAX_STATIC = 400;
const MAX_IMAGES = 600;

/** Pages principales gardées dès l'installation (consultables hors ligne). */
const PRECACHE_PAGES = ["/", "/library", "/favorites", "/collections", "/search", "/raccourci", "/login"];

self.addEventListener("install", (event) => {
  event.waitUntil(precache().finally(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith("rq-") && !CACHES.includes(n)).map((n) => caches.delete(n)));
      // La requête de page part pendant le démarrage du service worker.
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Navigation interne de Next (charge utile RSC, préchargement) : toujours le réseau.
  if (request.headers.has("RSC") || request.headers.has("Next-Router-Prefetch") || url.searchParams.has("_rsc")) return;

  if (request.mode === "navigate") {
    event.respondWith(navigate(event));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(event, STATIC, MAX_STATIC));
  } else if (url.pathname.startsWith("/api/thumbnail/")) {
    event.respondWith(staleWhileRevalidate(event, IMAGES, MAX_IMAGES));
  } else if (
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/splash/") ||
    /^\/(icon\.svg|apple-icon\.png|favicon\.ico|manifest\.webmanifest)$/.test(url.pathname)
  ) {
    event.respondWith(staleWhileRevalidate(event, STATIC, MAX_STATIC));
  }
  // Tout le reste (dont /api) : comportement normal du navigateur.
});

/** Clé de cache d'une page : son chemin, sans paramètres. */
function pageKey(url) {
  const { origin, pathname } = new URL(url);
  return `${origin}${pathname}`;
}

/** Réponse réutilisable : complète, du même domaine, sans redirection (refusée par Safari). */
function storable(response) {
  return response && response.ok && response.type === "basic" && !response.redirected;
}

async function navigate(event) {
  const cache = await caches.open(PAGES);
  let saving;
  const network = (async () => {
    const response = (await event.preloadResponse) || (await fetch(event.request));
    // Copie enregistrée en arrière-plan : la page s'affiche au fil du téléchargement.
    if (storable(response)) saving = cache.put(pageKey(event.request.url), response.clone());
    return response;
  })();
  // Garder la copie à jour même si la copie locale est servie avant.
  event.waitUntil(network.then(() => saving).catch(() => undefined));

  const timeout = new Promise((resolve) => setTimeout(resolve, NAVIGATION_TIMEOUT_MS, "timeout"));
  try {
    const first = await Promise.race([network, timeout]);
    if (first !== "timeout") return first;
    // Réseau lent : la copie locale si elle existe, sinon on continue d'attendre.
    const cached = await cache.match(pageKey(event.request.url));
    return cached || (await network);
  } catch {
    // Hors ligne.
    return (await cache.match(pageKey(event.request.url))) || offlinePage();
  }
}

async function cacheFirst(event, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(event.request);
  if (cached) return cached;
  const response = await fetch(event.request);
  if (storable(response)) save(event, cacheName, maxEntries, response.clone());
  return response;
}

/** Enregistre en arrière-plan (sans retarder la réponse), puis fait de la place. */
function save(event, cacheName, maxEntries, response) {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.put(event.request, response))
      .then(() => trim(cacheName, maxEntries))
      .catch(() => undefined),
  );
}

async function staleWhileRevalidate(event, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(event.request);
  const network = fetch(event.request).then((response) => {
    if (storable(response)) save(event, cacheName, maxEntries, response.clone());
    return response;
  });
  if (cached) {
    event.waitUntil(network.catch(() => undefined));
    return cached;
  }
  return network;
}

/** Supprime les entrées les plus anciennes au-delà de la limite. */
async function trim(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - maxEntries)).map((key) => cache.delete(key)));
}

/** Pages principales et leurs fichiers (JS, CSS, polices), pour le hors ligne. */
async function precache() {
  const pages = await caches.open(PAGES);
  const assets = new Set();
  await Promise.allSettled(
    PRECACHE_PAGES.map(async (path) => {
      const response = await fetch(path, { cache: "no-cache", credentials: "same-origin" });
      if (!storable(response)) return;
      const html = await response.clone().text();
      for (const match of html.matchAll(/\/_next\/static\/[^"'\s<>()\\]+/g)) assets.add(match[0]);
      await pages.put(pageKey(response.url), response);
    }),
  );
  const statics = await caches.open(STATIC);
  await Promise.allSettled(
    [...assets].map(async (asset) => {
      if (await statics.match(asset)) return;
      const response = await fetch(asset);
      if (storable(response)) await statics.put(asset, response);
    }),
  );
}

/** Page affichée hors ligne quand la page demandée n'a jamais été ouverte. */
function offlinePage() {
  const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Hors ligne · ReelQueue</title>
<style>
  :root { color-scheme: light dark; --bg: #faf9f6; --fg: #1d1d1f; --muted: #6e6e73; --brand: #4f5de4; }
  @media (prefers-color-scheme: dark) { :root { --bg: #0d0e11; --fg: #f5f5f7; --muted: #a1a1a6; --brand: #7686ff; } }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; background: var(--bg); color: var(--fg);
    font: 16px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; text-align: center; padding: 24px; box-sizing: border-box; }
  h1 { font-size: 22px; margin: 0 0 6px; letter-spacing: -0.01em; }
  p { margin: 0 0 20px; color: var(--muted); }
  a { display: inline-block; padding: 10px 18px; border-radius: 999px; background: var(--brand); color: #fff; text-decoration: none; font-weight: 600; }
</style>
</head>
<body>
<main>
  <h1>Pas de connexion</h1>
  <p>Cette page n’a pas encore été ouverte sur cet appareil.<br>Vos vidéos enregistrées restent consultables.</p>
  <a href="/">Revenir à « À regarder »</a>
</main>
</body>
</html>`;
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
