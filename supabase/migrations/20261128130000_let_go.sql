-- « Laisser filer » : un Reel resté plus de 7 jours dans « À regarder » sans
-- être regardé quitte la file (règle calculée par l'app, voir isLetGo dans
-- src/lib/videos.ts ; les favoris ne filent jamais).
--
-- Partager à nouveau une vidéo déjà vue OU laissée filer la remet en tête de
-- « À regarder » : son horloge repart (added_at = maintenant).
-- Remplace la fonction de 20261127120000_share_tokens.sql (même signature,
-- droits conservés). Idempotent.

create or replace function public.add_shared_video(
  p_token_hash    text,
  p_url           text,
  p_canonical_url text,
  p_platform      text,
  p_title         text default null,
  p_creator       text default null,
  p_thumbnail_url text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user     uuid;
  v_existing public.videos%rowtype;
  v_id       uuid;
begin
  select user_id into v_user from public.share_tokens where token_hash = p_token_hash;
  if v_user is null then
    return jsonb_build_object('status', 'invalid_token');
  end if;

  update public.share_tokens set last_used_at = now() where user_id = v_user;

  select * into v_existing
  from public.videos
  where user_id = v_user and canonical_url = p_canonical_url;

  if found then
    if v_existing.status <> 'pending'
       or (not v_existing.is_favorite and v_existing.added_at < now() - interval '7 days') then
      update public.videos
      set status = 'pending', viewed_at = null, added_at = now()
      where id = v_existing.id;
      return jsonb_build_object('status', 'requeued', 'id', v_existing.id, 'title', v_existing.title);
    end if;
    return jsonb_build_object('status', 'duplicate', 'id', v_existing.id, 'title', v_existing.title);
  end if;

  insert into public.videos (user_id, url, canonical_url, platform, title, creator, thumbnail_url)
  values (v_user, p_url, p_canonical_url, p_platform, p_title, p_creator, p_thumbnail_url)
  on conflict (user_id, canonical_url) do nothing
  returning id into v_id;

  if v_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;
  return jsonb_build_object('status', 'added', 'id', v_id);
end;
$$;
