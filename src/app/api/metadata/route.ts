import { parseVideoUrl } from "@/lib/platforms";
import { fetchVideoMetadata } from "@/lib/metadata/server";
import { requireUser } from "@/lib/server/auth";
import { rateLimit, tooManyRequests } from "@/lib/server/rate-limit";

/**
 * Demandes par minute et par utilisateur. Le rattrapage automatique en fait
 * au plus une par seconde environ ; l'ajout manuel, quelques-unes.
 */
const REQUESTS_PER_MINUTE = 60;

/**
 * GET /api/metadata?url=<lien>
 * → { title, creator, thumbnailUrl } (valeurs nulles si indisponibles).
 * Réservé aux utilisateurs connectés ; résultats mis en cache par vidéo
 * (voir fetchVideoMetadata).
 */
export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (auth.denied) return auth.denied;
  const limited = rateLimit(`metadata:${auth.userId}`, REQUESTS_PER_MINUTE, 60_000);
  if (!limited.ok) return tooManyRequests(limited.retryAfter);

  const raw = new URL(request.url).searchParams.get("url") ?? "";
  const parsed = parseVideoUrl(raw);
  if (!parsed.ok) return Response.json({ error: "invalid_url" }, { status: 400 });

  const metadata = await fetchVideoMetadata(parsed.value);
  return Response.json(metadata, {
    headers: { "Cache-Control": "private, max-age=3600" },
  });
}
