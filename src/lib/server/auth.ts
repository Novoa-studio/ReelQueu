import "server-only";
import { createClient } from "@supabase/supabase-js";

// Résolues au build par next.config.ts, quel que soit le nom des variables d'environnement.
const SUPABASE_URL = process.env.REELQUEUE_SUPABASE_URL;
const SUPABASE_KEY = process.env.REELQUEUE_SUPABASE_KEY;

/** Utilisateur sans compte (mode local, sans Supabase). */
export const LOCAL_USER_ID = "local";

/**
 * Réserve une route aux utilisateurs connectés (jeton Supabase dans
 * « Authorization: Bearer … »). Renvoie soit une réponse 401 à retourner
 * telle quelle, soit l'identifiant de l'utilisateur. Sans Supabase (mode
 * local), tout passe.
 */
export async function requireUser(
  request: Request,
): Promise<{ denied: Response; userId?: never } | { denied?: never; userId: string }> {
  if (!SUPABASE_URL || !SUPABASE_KEY) return { userId: LOCAL_USER_ID };
  const unauthorized = { denied: Response.json({ error: "unauthorized" }, { status: 401 }) };
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return unauthorized;
  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return unauthorized;
  return { userId: data.user.id };
}
