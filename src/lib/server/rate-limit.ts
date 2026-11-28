import "server-only";

/**
 * Limiteur de débit en mémoire, par instance du serveur (fenêtre fixe).
 * Protection de base contre les rafales abusives qui feraient interroger
 * Instagram en boucle depuis nos serveurs ; pas un quota strict.
 */
const windows = new Map<string, { count: number; resetAt: number }>();
const MAX_KEYS = 10_000;

export function rateLimit(key: string, limit: number, windowMs: number): { ok: true } | { ok: false; retryAfter: number } {
  const now = Date.now();
  if (windows.size > MAX_KEYS) {
    for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
  }
  let w = windows.get(key);
  if (!w || w.resetAt <= now) {
    w = { count: 0, resetAt: now + windowMs };
    windows.set(key, w);
  }
  w.count += 1;
  return w.count <= limit ? { ok: true } : { ok: false, retryAfter: Math.ceil((w.resetAt - now) / 1000) };
}

/** Adresse IP du client (en-têtes posés par Vercel). */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}

/** Réponse 429, jamais mise en cache par le CDN. */
export function tooManyRequests(retryAfter: number): Response {
  return Response.json(
    { error: "rate_limited" },
    { status: 429, headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" } },
  );
}
