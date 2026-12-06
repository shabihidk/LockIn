-- LockIn — Cached Campus & City Cover Images
-- Adds nullable cover image metadata to universities and cities, plus a hardened RPC for city cover caching.

alter table public.universities
  add column if not exists image_url text check (
    image_url is null or (char_length(image_url) <= 1024 and image_url ~* '^https://')
  ),
  add column if not exists image_source text check (
    image_source is null or char_length(image_source) <= 64
  ),
  add column if not exists image_fetched_at timestamptz;

alter table public.cities
  add column if not exists image_url text check (
    image_url is null or (char_length(image_url) <= 1024 and image_url ~* '^https://')
  ),
  add column if not exists image_source text check (
    image_source is null or char_length(image_source) <= 64
  ),
  add column if not exists image_fetched_at timestamptz;

create or replace function public.set_city_cover(
  p_city_id uuid,
  p_image_url text,
  p_image_source text,
  p_fetched_at timestamptz default now()
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated integer;
begin
  if not (select public.is_allowed_user()) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  if p_image_url is not null and (char_length(p_image_url) > 1024 or p_image_url !~* '^https://') then
    raise exception 'INVALID_IMAGE_URL' using errcode = '22023';
  end if;

  if p_image_source is not null and char_length(p_image_source) > 64 then
    raise exception 'INVALID_IMAGE_SOURCE' using errcode = '22023';
  end if;

  update public.cities
     set image_url = p_image_url,
         image_source = p_image_source,
         image_fetched_at = coalesce(p_fetched_at, now())
   where id = p_city_id;

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

revoke all on function public.set_city_cover(uuid, text, text, timestamptz) from public, anon;
grant execute on function public.set_city_cover(uuid, text, text, timestamptz) to authenticated;
