-- « Laisser filer » : un format court (Reel, Short, TikTok, publication
-- Facebook ou X) quitte la file au bout de 7 jours, le reste au bout de 30.
-- Même règle que isLetGo / letGoAfterDays (src/lib/videos.ts) : partager à
-- nouveau un contenu laissé filer (hors favoris) le remet en tête de la file.
-- Remplace la fonction précédente (même signature, droits conservés). Idempotent.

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
  v_let_go   interval;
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
    v_let_go := case
      when v_existing.platform in ('instagram', 'tiktok', 'facebook', 'x')
        or (v_existing.platform = 'youtube' and v_existing.url ~* '/shorts/')
      then interval '7 days'
      else interval '30 days'
    end;
    if v_existing.status <> 'pending'
       or (not v_existing.is_favorite and v_existing.added_at < now() - v_let_go) then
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
