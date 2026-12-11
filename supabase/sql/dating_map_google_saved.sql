-- Google Maps 個人收藏地點（供 LINE「找吃的」融合推薦，不寫入破關地圖願望清單）
-- 讀取走 x-dating-map-pass（與 dating_map_places 相同），寫入走驗密碼的 SECURITY DEFINER RPC
create table if not exists public.dating_map_google_saved (
  id bigint generated always as identity primary key,
  source_key text not null unique check (char_length(trim(source_key)) between 1 and 160),
  name text not null check (char_length(trim(name)) between 1 and 200),
  lat double precision not null check (lat >= -90 and lat <= 90),
  lng double precision not null check (lng >= -180 and lng <= 180),
  list_names text[] not null default '{}',
  food_kinds text[] not null default '{}',
  note text check (note is null or char_length(note) <= 300),
  maps_url text check (maps_url is null or char_length(maps_url) <= 500),
  updated_at timestamptz not null default now()
);

create index if not exists dating_map_google_saved_lat_lng_idx
  on public.dating_map_google_saved (lat, lng);

create index if not exists dating_map_google_saved_food_kinds_idx
  on public.dating_map_google_saved using gin (food_kinds);

alter table public.dating_map_google_saved enable row level security;

drop policy if exists dating_map_google_saved_select on public.dating_map_google_saved;
create policy dating_map_google_saved_select
  on public.dating_map_google_saved
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

-- 批次匯入／同步 Google Maps 收藏；p_prune = true 時刪除不在 p_keep_keys 中的舊列
create or replace function public.dating_map_upsert_google_saved(
  p_items jsonb,
  p_prune boolean default false,
  p_keep_keys text[] default null
)
returns table(upserted integer, deleted integer)
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_upserted integer := 0;
  v_deleted integer := 0;
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'p_items 必須為 JSON 陣列';
  end if;

  if jsonb_array_length(p_items) > 1000 then
    raise exception '單批最多 1000 筆';
  end if;

  with parsed as (
    select
      trim(elem->>'source_key') as source_key,
      left(trim(elem->>'name'), 200) as name,
      (elem->>'lat')::double precision as lat,
      (elem->>'lng')::double precision as lng,
      coalesce(
        array(select distinct trim(x) from jsonb_array_elements_text(coalesce(elem->'list_names', '[]'::jsonb)) as x where trim(x) <> ''),
        '{}'::text[]
      ) as list_names,
      coalesce(
        array(
          select distinct trim(x)
          from jsonb_array_elements_text(coalesce(elem->'food_kinds', '[]'::jsonb)) as x
          where trim(x) in ('cafe', 'hotpot', 'chinese', 'western', 'japanese', 'bbq', 'dessert', 'any_food')
        ),
        '{}'::text[]
      ) as food_kinds,
      nullif(left(trim(coalesce(elem->>'note', '')), 300), '') as note,
      nullif(left(trim(coalesce(elem->>'maps_url', '')), 500), '') as maps_url
    from jsonb_array_elements(p_items) as elem
    where elem->>'source_key' is not null
      and char_length(trim(elem->>'source_key')) between 1 and 160
      and elem->>'name' is not null
      and char_length(trim(elem->>'name')) between 1 and 200
      and (elem->>'lat') is not null
      and (elem->>'lng') is not null
      and (elem->>'lat')::double precision between -90 and 90
      and (elem->>'lng')::double precision between -180 and 180
  ),
  up as (
    insert into public.dating_map_google_saved (
      source_key, name, lat, lng, list_names, food_kinds, note, maps_url, updated_at
    )
    select source_key, name, lat, lng, list_names, food_kinds, note, maps_url, now()
    from parsed
    on conflict (source_key) do update set
      name = excluded.name,
      lat = excluded.lat,
      lng = excluded.lng,
      list_names = excluded.list_names,
      food_kinds = excluded.food_kinds,
      note = excluded.note,
      maps_url = excluded.maps_url,
      updated_at = now()
    returning 1
  )
  select count(*) into v_upserted from up;

  if p_prune then
    if p_keep_keys is null then
      raise exception 'p_prune 為 true 時必須提供 p_keep_keys';
    end if;
    with del as (
      delete from public.dating_map_google_saved
      where not (source_key = any(p_keep_keys))
      returning 1
    )
    select count(*) into v_deleted from del;
  end if;

  return query select v_upserted, v_deleted;
end;
$$;

revoke all on function public.dating_map_upsert_google_saved(jsonb, boolean, text[]) from public;
grant execute on function public.dating_map_upsert_google_saved(jsonb, boolean, text[]) to anon, authenticated;
