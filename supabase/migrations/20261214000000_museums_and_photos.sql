-- Our Little Museum: museums, photos, Storage buckets, Row Level Security and the functions
-- the server uses. Run it once (SQL Editor, or `supabase db push`). It is safe to run again.
--
-- Who can do what
--   anon / authenticated (the public API key): no direct access to any table. The only thing they can
--     call is public_museum(code), which returns ONE museum's public data and never any secret.
--   service_role (the server's secret key, never sent to a browser): everything, through the functions.
-- Edit tokens and recovery codes are stored only as SHA-256 hashes, made by the server.

-- ---------------------------------------------------------------- tables

create table if not exists public.museums (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique check (code ~ '^[a-z0-9]{5}$'),   -- the /sen-uchun-muzey-<code> address
  name          text not null default '' check (char_length(name) <= 40),
  author        text not null default '' check (char_length(author) <= 40),
  samples       boolean not null default false,                         -- start with the sample pictures
  welcome       jsonb not null default '{}'::jsonb,                     -- welcome message and quotes
  settings      jsonb not null default '{}'::jsonb,                     -- room for future per-museum settings
  music_path    text,                                                   -- object in the museum-music bucket
  music_name    text,
  music_type    text,
  music_ver     integer not null default 0,
  owner_hash    text not null,                                          -- sha256 (hex) of the edit token
  recovery_hash text,                                                   -- sha256 (hex) of the recovery code
  created_at    timestamptz not null default now(),
  deleted_at    timestamptz                                             -- a deleted museum keeps its code forever
);

create table if not exists public.photos (
  id          uuid primary key default gen_random_uuid(),
  museum_id   uuid not null references public.museums (id) on delete cascade,
  ref         text not null check (ref ~ '^[A-Za-z0-9_-]{1,64}$'),    -- the picture's id inside its museum
  caption     text check (caption is null or char_length(caption) <= 28),  -- the title on the plaque
  taken_on    text check (taken_on is null or char_length(taken_on) <= 32), -- the small date line
  quote       text check (quote is null or char_length(quote) <= 160),
  frame       text,
  slot        integer check (slot is null or slot between 0 and 99),   -- the place on the wall
  art         integer,
  sample      boolean not null default false,
  deleted     boolean not null default false,                          -- a removed sample picture
  photo_path  text,                                                    -- object in the museum-photos bucket
  thumb_path  text,
  ver         integer not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (museum_id, ref)
);
create index if not exists photos_museum_id_idx on public.photos (museum_id);

-- ---------------------------------------------------------------- row level security
-- Switched on and forced, with a policy that says "no" to the public roles. The server uses
-- service_role, which bypasses RLS, so it can still do its work.

alter table public.museums enable row level security;
alter table public.photos enable row level security;

drop policy if exists museums_no_direct_access on public.museums;
create policy museums_no_direct_access on public.museums
  as restrictive for all to anon, authenticated using (false) with check (false);

drop policy if exists photos_no_direct_access on public.photos;
create policy photos_no_direct_access on public.photos
  as restrictive for all to anon, authenticated using (false) with check (false);

revoke all on table public.museums, public.photos from public, anon, authenticated;
grant all on table public.museums, public.photos to service_role;

-- ---------------------------------------------------------------- storage buckets
-- Pictures and music are public to read by their long, random address (so the CDN can serve them) but
-- nobody can list them or write to them with the public key: storage.objects gets no policy for anon.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('museum-photos', 'museum-photos', true, 4194304, array['image/jpeg', 'image/png', 'image/webp']),
  ('museum-music',  'museum-music',  true, 26214400, array['audio/mpeg', 'audio/wav'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------- helpers (not callable from outside)

-- The museum's public face. Never contains a hash.
create or replace function public._museum_json(m public.museums)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', m.id, 'code', m.code, 'name', m.name, 'author', m.author, 'samples', m.samples,
    'welcome', m.welcome, 'settings', m.settings,
    'created_at', (extract(epoch from m.created_at) * 1000)::bigint,
    'music', case when m.music_path is null then null else jsonb_build_object(
      'path', m.music_path, 'name', m.music_name, 'ver', m.music_ver) end
  )
$$;

create or replace function public._photos_json(p_museum uuid)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(
    jsonb_strip_nulls(jsonb_build_object(
      'id', ph.ref, 'title', ph.caption, 'date', ph.taken_on, 'quote', ph.quote, 'frame', ph.frame,
      'slot', ph.slot, 'art', ph.art, 'sample', ph.sample,
      'deleted', case when ph.deleted then true end,
      'photo_path', ph.photo_path, 'thumb_path', ph.thumb_path, 'ver', ph.ver
    )) order by ph.created_at, ph.ref), '[]'::jsonb)
  from public.photos ph where ph.museum_id = p_museum
$$;

-- Finds a live museum or stops with an HTTP-style error (PostgREST turns PTnnn into status nnn).
create or replace function public._live_museum(p_code text)
returns public.museums language plpgsql stable set search_path = '' as $$
declare m public.museums;
begin
  select * into m from public.museums where code = p_code;
  if not found then raise exception 'Bunday muzey topilmadi.' using errcode = 'PT404'; end if;
  if m.deleted_at is not null then raise exception 'Bu muzey o''chirilgan.' using errcode = 'PT410'; end if;
  return m;
end $$;

create or replace function public._owned_museum(p_code text, p_key_hash text)
returns public.museums language plpgsql stable set search_path = '' as $$
declare m public.museums;
begin
  m := public._live_museum(p_code);
  if p_key_hash is null or m.owner_hash <> p_key_hash then
    raise exception 'Tahrirlash uchun ruxsat yo''q.' using errcode = 'PT403';
  end if;
  return m;
end $$;

-- ---------------------------------------------------------------- the public read

-- What a visitor with only the public key can call: one museum by its code, nothing else.
create or replace function public.public_museum(p_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m public.museums;
begin
  m := public._live_museum(p_code);
  return jsonb_build_object('museum', public._museum_json(m), 'photos', public._photos_json(m.id));
end $$;

-- ---------------------------------------------------------------- the server's functions
-- Each takes one jsonb argument and may be called by service_role only.

create or replace function public.get_museum(payload jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m public.museums;
begin
  m := public._live_museum(payload->>'code');
  return jsonb_build_object(
    'museum', public._museum_json(m), 'photos', public._photos_json(m.id),
    'owner', (payload->>'key_hash') is not null and m.owner_hash = payload->>'key_hash');
end $$;

-- Returns the museum's id, and whether the given key is the author's. Used before uploading files.
create or replace function public.check_owner(payload jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m public.museums;
begin
  m := public._live_museum(payload->>'code');
  return jsonb_build_object('id', m.id,
    'owner', (payload->>'key_hash') is not null and m.owner_hash = payload->>'key_hash');
end $$;

-- Returns null if the code is already taken (even by a deleted museum): the server then tries another.
create or replace function public.create_museum(payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.museums;
begin
  insert into public.museums (code, name, author, samples, welcome, owner_hash, recovery_hash)
  values (payload->>'code', payload->>'name', coalesce(payload->>'author', ''),
          coalesce((payload->>'samples')::boolean, false), coalesce(payload->'welcome', '{}'::jsonb),
          payload->>'owner_hash', payload->>'recovery_hash')
  on conflict (code) do nothing
  returning * into m;
  if m.id is null then return null; end if;
  return jsonb_build_object('museum', public._museum_json(m), 'photos', '[]'::jsonb, 'owner', true);
end $$;

create or replace function public.update_museum(payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.museums;
begin
  m := public._owned_museum(payload->>'code', payload->>'key_hash');
  update public.museums set
    name    = coalesce(payload->>'name', name),
    author  = coalesce(payload->>'author', author),
    welcome = coalesce(payload->'welcome', welcome)
  where id = m.id returning * into m;
  return jsonb_build_object('museum', public._museum_json(m), 'photos', public._photos_json(m.id), 'owner', true);
end $$;

create or replace function public.rotate_owner(payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.museums;
begin
  m := public._owned_museum(payload->>'code', payload->>'key_hash');
  update public.museums set owner_hash = payload->>'new_hash' where id = m.id;
end $$;

create or replace function public.set_recovery(payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.museums;
begin
  m := public._owned_museum(payload->>'code', payload->>'key_hash');
  update public.museums set recovery_hash = payload->>'recovery_hash' where id = m.id;
end $$;

-- The recovery code is spent: a new edit key and a new recovery code replace the old ones.
create or replace function public.recover_museum(payload jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.museums;
begin
  m := public._live_museum(payload->>'code');
  if m.recovery_hash is null then
    raise exception 'Bu muzeyda tiklash kodi yo''q. Muallif tahrirlash havolasi bilan kirib, yangi kod yaratishi kerak.'
      using errcode = 'PT403';
  end if;
  if m.recovery_hash <> payload->>'recovery_hash' then
    raise exception 'Tiklash kodi noto''g''ri.' using errcode = 'PT403';
  end if;
  update public.museums
     set owner_hash = payload->>'new_owner_hash', recovery_hash = payload->>'new_recovery_hash'
   where id = m.id;
end $$;

-- Applies { clear, remove, put } to a museum's pictures as one unit: everything is saved, or nothing.
-- Returns the pictures, and the storage objects that nothing refers to any more (the server deletes them).
create or replace function public.apply_photo_changes(payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  m public.museums;
  item jsonb;
  before_paths text[];
  after_paths text[];
begin
  m := public._owned_museum(payload->>'code', payload->>'key_hash');

  select coalesce(array_agg(p), '{}') into before_paths from (
    select photo_path p from public.photos where museum_id = m.id and photo_path is not null
    union select thumb_path from public.photos where museum_id = m.id and thumb_path is not null) s;

  if coalesce((payload->>'clear')::boolean, false) then
    delete from public.photos where museum_id = m.id;
  end if;
  if jsonb_typeof(payload->'remove') = 'array' then
    delete from public.photos where museum_id = m.id
      and ref in (select jsonb_array_elements_text(payload->'remove'));
  end if;

  for item in select * from jsonb_array_elements(coalesce(payload->'put', '[]'::jsonb)) loop
    insert into public.photos
      (museum_id, ref, caption, taken_on, quote, frame, slot, art, sample, deleted, photo_path, thumb_path)
    values (m.id, item->>'id', item->>'title', item->>'date', item->>'quote', item->>'frame',
            (item->>'slot')::integer, (item->>'art')::integer,
            coalesce((item->>'sample')::boolean, false), coalesce((item->>'deleted')::boolean, false),
            item->>'photo_path', item->>'thumb_path')
    on conflict (museum_id, ref) do update set
      caption    = excluded.caption,
      taken_on   = excluded.taken_on,
      quote      = excluded.quote,
      frame      = excluded.frame,
      slot       = excluded.slot,
      art        = excluded.art,
      sample     = excluded.sample,
      deleted    = excluded.deleted,
      photo_path = case when excluded.deleted then null else coalesce(excluded.photo_path, public.photos.photo_path) end,
      thumb_path = case when excluded.deleted then null else coalesce(excluded.thumb_path, public.photos.thumb_path) end,
      ver        = public.photos.ver + 1,
      updated_at = now();
  end loop;

  if (select count(*) from public.photos where museum_id = m.id) > 120 then
    raise exception 'Muzeyda suratlar juda ko''p.' using errcode = 'PT413';
  end if;

  select coalesce(array_agg(p), '{}') into after_paths from (
    select photo_path p from public.photos where museum_id = m.id and photo_path is not null
    union select thumb_path from public.photos where museum_id = m.id and thumb_path is not null) s;

  return jsonb_build_object(
    'photos', public._photos_json(m.id),
    'orphans', to_jsonb(array(select unnest(before_paths) except select unnest(after_paths))));
end $$;

-- Sets the museum's song; returns the file it replaces so the server can delete it.
create or replace function public.set_music(payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.museums; old_path text;
begin
  m := public._owned_museum(payload->>'code', payload->>'key_hash');
  old_path := m.music_path;
  update public.museums set music_path = payload->>'path', music_name = payload->>'name',
         music_type = payload->>'type', music_ver = music_ver + 1
   where id = m.id returning * into m;
  return jsonb_build_object('museum', public._museum_json(m), 'old_path', old_path);
end $$;

create or replace function public.clear_music(payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.museums; old_path text;
begin
  m := public._owned_museum(payload->>'code', payload->>'key_hash');
  old_path := m.music_path;
  update public.museums set music_path = null, music_name = null, music_type = null, music_ver = music_ver + 1
   where id = m.id;
  return jsonb_build_object('old_path', old_path);
end $$;

-- Empties the museum but keeps its row, so the code is never given to anyone else.
create or replace function public.delete_museum(payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m public.museums; photo_paths text[]; music text;
begin
  m := public._owned_museum(payload->>'code', payload->>'key_hash');
  select coalesce(array_agg(p), '{}') into photo_paths from (
    select photo_path p from public.photos where museum_id = m.id and photo_path is not null
    union select thumb_path from public.photos where museum_id = m.id and thumb_path is not null) s;
  music := m.music_path;
  delete from public.photos where museum_id = m.id;
  update public.museums set deleted_at = now(), name = '', author = '', welcome = '{}'::jsonb,
         music_path = null, music_name = null, music_type = null,
         owner_hash = 'deleted', recovery_hash = null
   where id = m.id;
  return jsonb_build_object('id', m.id, 'photo_paths', to_jsonb(photo_paths), 'music_path', music);
end $$;

-- ---------------------------------------------------------------- who may call what

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.get_museum(jsonb), public.check_owner(jsonb), public.create_museum(jsonb),
  public.update_museum(jsonb), public.rotate_owner(jsonb), public.set_recovery(jsonb),
  public.recover_museum(jsonb), public.apply_photo_changes(jsonb), public.set_music(jsonb),
  public.clear_music(jsonb), public.delete_museum(jsonb), public.public_museum(text)
  to service_role;
grant execute on function public.public_museum(text) to anon, authenticated;
