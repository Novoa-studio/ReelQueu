-- Synchronisation en temps réel : les changements de la bibliothèque sont
-- diffusés aux appareils connectés (vidéo ajoutée par le raccourci, depuis un
-- autre appareil...). La RLS s'applique : chacun ne reçoit que ses données.
-- Les suppressions ne transmettent que la clé primaire.
-- Idempotent : peut être relancé sans erreur.

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['videos', 'collections', 'video_collections'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
