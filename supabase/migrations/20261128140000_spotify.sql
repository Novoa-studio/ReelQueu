-- Spotify : épisodes de podcast, titres, albums, playlists (lien et pochette,
-- jamais de fichier audio). Ajoute 'spotify' aux plateformes autorisées.
-- Idempotent.

alter table public.videos drop constraint if exists videos_platform_check;
alter table public.videos add constraint videos_platform_check
  check (platform in ('instagram', 'tiktok', 'youtube', 'facebook', 'x', 'vimeo', 'spotify', 'other'));
