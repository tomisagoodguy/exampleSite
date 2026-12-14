-- 美食名單（米其林、必比登、黃仁勳吃過、500碗／500盤／500甜）：
-- 一家店一列 dating_map_food_shops，每份名單每一屆一列 dating_map_food_awards（同一家上多份名單只存一家）。
-- 不寫進 dating_map_places（幾千家會塞爆願望清單），LINE「找吃的」、行程與每週排程讀 view dating_map_food_list_spots。
-- 讀取同其他 dating_map_* 表要密碼 header；寫入只走 RPC dating_map_save_food_lists（scripts/food_lists_build.py 產生的匯入檔）。

create table if not exists public.dating_map_food_shops (
  id bigint generated always as identity primary key,
  shop_key text not null unique check (char_length(shop_key) between 3 and 200),
  name text not null check (char_length(trim(name)) between 1 and 200),
  address text check (address is null or char_length(address) <= 300),
  city text check (city is null or char_length(city) <= 10),
  area text check (area is null or char_length(area) <= 20),
  lat double precision check (lat is null or lat between 21.5 and 26.6),
  lng double precision check (lng is null or lng between 117.8 and 122.2),
  geocode_by text check (geocode_by is null or char_length(geocode_by) <= 40),
  cuisine text check (cuisine is null or char_length(cuisine) <= 60),
  food_kinds text[] not null default '{}',
  place_id bigint references public.dating_map_places(id) on delete set null,
  first_seen timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((lat is null) = (lng is null))
);

create index if not exists dating_map_food_shops_lat_lng on public.dating_map_food_shops (lat, lng);
create index if not exists dating_map_food_shops_kinds on public.dating_map_food_shops using gin (food_kinds);

create table if not exists public.dating_map_food_awards (
  id bigint generated always as identity primary key,
  shop_id bigint not null references public.dating_map_food_shops(id) on delete cascade,
  list_key text not null check (list_key in ('michelin', 'bib', 'jensen', 'bowl500', 'plate500', 'sweet500')),
  edition text not null default '' check (char_length(edition) <= 20),
  award text check (award is null or char_length(award) <= 30),
  dishes text check (dishes is null or char_length(dishes) <= 300),
  source text not null check (char_length(source) between 1 and 80),
  source_url text check (source_url is null or source_url ~ '^https://'),
  last_seen timestamptz not null default now(),
  unique (shop_id, list_key, edition)
);

create index if not exists dating_map_food_awards_shop on public.dating_map_food_awards (shop_id);

alter table public.dating_map_food_shops enable row level security;
alter table public.dating_map_food_awards enable row level security;

drop policy if exists dating_map_food_shops_read on public.dating_map_food_shops;
create policy dating_map_food_shops_read on public.dating_map_food_shops
  for select to anon, authenticated using ((select public.dating_map_request_authorized()));
drop policy if exists dating_map_food_awards_read on public.dating_map_food_awards;
create policy dating_map_food_awards_read on public.dating_map_food_awards
  for select to anon, authenticated using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_food_shops, public.dating_map_food_awards to anon, authenticated;

-- 名單一項的分數（越有名越高）與顯示文字；LINE 與排程共用這裡的寫法
create or replace function public.dating_map_food_award_rank(p_list text, p_award text)
returns integer
language sql
immutable
set search_path to 'public'
as $$
  select case
    when p_list = 'michelin' and p_award like '%三星%' then 100
    when p_list = 'michelin' and p_award like '%二星%' then 92
    when p_list = 'michelin' and p_award like '%一星%' then 85
    when p_list = 'michelin' and p_award like '%綠星%' then 72
    when p_list = 'bib' then 70
    when p_list = 'jensen' then 68
    when p_list = 'michelin' then 60
    when p_list in ('bowl500', 'plate500', 'sweet500') then
      50 + least(15, 5 * coalesce(nullif(regexp_replace(coalesce(p_award, ''), '\D', '', 'g'), '')::integer, 1))
    else 40
  end
$$;

create or replace function public.dating_map_food_award_badge(p_list text, p_edition text, p_award text)
returns text
language sql
immutable
set search_path to 'public'
as $$
  select case p_list
    when 'michelin' then '🌟 米其林' || coalesce(nullif(p_award, ''), '入選')
    when 'bib' then '🍽️ 必比登'
    when 'jensen' then '🧑‍🍳 黃仁勳吃過'
    when 'bowl500' then '🥣 500碗' || coalesce(' ' || nullif(p_award, ''), '')
    when 'plate500' then '🍛 500盤' || coalesce(' ' || nullif(p_award, ''), '')
    when 'sweet500' then '🍰 500甜' || coalesce(' ' || nullif(p_award, ''), '')
    else p_list
  end
$$;

-- 一家店一列：badges 依分數排、同一份名單只留最新一屆；rank 是最高分＋多上一份名單 +5
create or replace view public.dating_map_food_list_spots
with (security_invoker = true)
as
with latest as (
  select distinct on (a.shop_id, a.list_key)
    a.shop_id, a.list_key, a.edition, a.award, a.dishes,
    public.dating_map_food_award_rank(a.list_key, a.award) as award_rank
  from public.dating_map_food_awards a
  order by a.shop_id, a.list_key, a.edition desc
),
editions as (
  select shop_id, list_key, array_agg(edition order by edition) filter (where edition <> '') as editions
  from public.dating_map_food_awards
  group by shop_id, list_key
)
select
  s.id, s.name, s.address, s.city, s.area, s.lat, s.lng, s.cuisine, s.food_kinds, s.place_id,
  array_agg(public.dating_map_food_award_badge(l.list_key, l.edition, l.award) order by l.award_rank desc) as badges,
  array_agg(l.list_key order by l.award_rank desc) as list_keys,
  jsonb_object_agg(l.list_key, coalesce(e.editions, '{}'::text[])) as editions,
  (array_agg(l.dishes order by l.award_rank desc) filter (where l.dishes is not null))[1] as dishes,
  max(l.award_rank) + 5 * (count(*) - 1) as rank
from public.dating_map_food_shops s
join latest l on l.shop_id = s.id
left join editions e on e.shop_id = s.id and e.list_key = l.list_key
group by s.id;

grant select on public.dating_map_food_list_spots to anon, authenticated;

-- 附近的名單美食（排程與網頁用；LINE 直接讀 view 自己算）：p_radius_m 公尺內、有座標的，依 rank 再依距離
create or replace function public.dating_map_food_list_near(
  p_lat double precision,
  p_lng double precision,
  p_radius_m integer default 1000,
  p_limit integer default 10
)
returns table (
  id bigint, name text, address text, area text, badges text[], dishes text, rank integer, meters integer, lat double precision, lng double precision
)
language sql
stable
security invoker
set search_path to 'public'
as $$
  select v.id, v.name, v.address, v.area, v.badges, v.dishes, v.rank::integer,
    round(6371000 * 2 * asin(sqrt(
      power(sin(radians(v.lat - p_lat) / 2), 2) +
      cos(radians(p_lat)) * cos(radians(v.lat)) * power(sin(radians(v.lng - p_lng) / 2), 2)
    )))::integer as meters,
    v.lat, v.lng
  from public.dating_map_food_list_spots v
  where v.lat between p_lat - least(p_radius_m, 50000) / 111000.0 and p_lat + least(p_radius_m, 50000) / 111000.0
    and v.lng between p_lng - least(p_radius_m, 50000) / (111000.0 * cos(radians(p_lat)))
                  and p_lng + least(p_radius_m, 50000) / (111000.0 * cos(radians(p_lat)))
  order by
    (6371000 * 2 * asin(sqrt(
      power(sin(radians(v.lat - p_lat) / 2), 2) +
      cos(radians(p_lat)) * cos(radians(v.lat)) * power(sin(radians(v.lng - p_lng) / 2), 2)
    ))) > p_radius_m,
    v.rank desc,
    2 * asin(sqrt(
      power(sin(radians(v.lat - p_lat) / 2), 2) +
      cos(radians(p_lat)) * cos(radians(v.lat)) * power(sin(radians(v.lng - p_lng) / 2), 2)
    ))
  limit greatest(1, least(p_limit, 50))
$$;

grant execute on function public.dating_map_food_list_near(double precision, double precision, integer, integer) to anon, authenticated;

-- 匯入／更新：p_shops 是陣列，每筆
--   {shop_key, name, address, city, area, lat, lng, geocode_by, cuisine, food_kinds[],
--    awards: [{list_key, edition, award, dishes, source, source_url}]}
-- 以 shop_key upsert 店、以 (店, 名單, 屆) upsert 名單項。不刪舊資料（名單是累積的：前幾屆上榜仍算）。
-- 回傳 {"shops": n, "awards": n, "skipped": n}
create or replace function public.dating_map_save_food_lists(p_passphrase text, p_shops jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_shop jsonb;
  v_award jsonb;
  v_id bigint;
  v_shops integer := 0;
  v_awards integer := 0;
  v_skipped integer := 0;
  v_lat double precision;
  v_lng double precision;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_shops is null or jsonb_typeof(p_shops) <> 'array' then
    raise exception '店家清單必須是陣列';
  end if;
  if jsonb_array_length(p_shops) > 1000 then
    raise exception '一次最多 1000 家';
  end if;

  for v_shop in select * from jsonb_array_elements(p_shops)
  loop
    begin
      v_lat := (v_shop->>'lat')::double precision;
      v_lng := (v_shop->>'lng')::double precision;
      if v_lat is null or v_lng is null or v_lat not between 21.5 and 26.6 or v_lng not between 117.8 and 122.2 then
        v_lat := null;
        v_lng := null;
      end if;
      insert into public.dating_map_food_shops as s
        (shop_key, name, address, city, area, lat, lng, geocode_by, cuisine, food_kinds, updated_at)
      values (
        trim(v_shop->>'shop_key'),
        left(trim(v_shop->>'name'), 200),
        nullif(left(trim(coalesce(v_shop->>'address', '')), 300), ''),
        nullif(left(trim(coalesce(v_shop->>'city', '')), 10), ''),
        nullif(left(trim(coalesce(v_shop->>'area', '')), 20), ''),
        v_lat, v_lng,
        nullif(left(coalesce(v_shop->>'geocode_by', ''), 40), ''),
        nullif(left(trim(coalesce(v_shop->>'cuisine', '')), 60), ''),
        coalesce(array(
          select distinct k from jsonb_array_elements_text(coalesce(v_shop->'food_kinds', '[]'::jsonb)) k
          where k in ('cafe', 'hotpot', 'chinese', 'western', 'japanese', 'bbq', 'dessert')
        ), '{}'),
        now()
      )
      on conflict (shop_key) do update set
        name = excluded.name,
        address = coalesce(excluded.address, s.address),
        city = coalesce(excluded.city, s.city),
        area = coalesce(excluded.area, s.area),
        lat = coalesce(excluded.lat, s.lat),
        lng = coalesce(excluded.lng, s.lng),
        geocode_by = case when excluded.lat is not null then excluded.geocode_by else s.geocode_by end,
        cuisine = coalesce(excluded.cuisine, s.cuisine),
        food_kinds = case when cardinality(excluded.food_kinds) > 0 then excluded.food_kinds else s.food_kinds end,
        updated_at = now()
      returning s.id into v_id;
      v_shops := v_shops + 1;

      for v_award in select * from jsonb_array_elements(coalesce(v_shop->'awards', '[]'::jsonb))
      loop
        insert into public.dating_map_food_awards as a
          (shop_id, list_key, edition, award, dishes, source, source_url, last_seen)
        values (
          v_id,
          v_award->>'list_key',
          left(coalesce(v_award->>'edition', ''), 20),
          nullif(left(trim(coalesce(v_award->>'award', '')), 30), ''),
          nullif(left(trim(coalesce(v_award->>'dishes', '')), 300), ''),
          left(trim(v_award->>'source'), 80),
          nullif(v_award->>'source_url', ''),
          now()
        )
        on conflict (shop_id, list_key, edition) do update set
          award = coalesce(excluded.award, a.award),
          dishes = coalesce(excluded.dishes, a.dishes),
          source = excluded.source,
          source_url = coalesce(excluded.source_url, a.source_url),
          last_seen = now();
        v_awards := v_awards + 1;
      end loop;
    exception when others then
      v_skipped := v_skipped + 1;
    end;
  end loop;

  return jsonb_build_object('shops', v_shops, 'awards', v_awards, 'skipped', v_skipped);
end;
$$;

revoke all on function public.dating_map_save_food_lists(text, jsonb) from public;
grant execute on function public.dating_map_save_food_lists(text, jsonb) to anon, authenticated;

-- 名單店若就是破關地圖存過的地點（150 公尺內、店名互相包含），連上 place_id；匯入後跑一次即可，重跑無害
create or replace function public.dating_map_food_link_places(p_passphrase text)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_n integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  with m as (
    select distinct on (s.id) s.id as shop_id, p.id as place_id
    from public.dating_map_food_shops s
    join public.dating_map_places p
      on p.category in ('food', 'cafe')
     and p.lat between s.lat - 0.0015 and s.lat + 0.0015
     and p.lng between s.lng - 0.0016 and s.lng + 0.0016
     and (position(regexp_replace(p.name, '[\s（）()・．.-]', '', 'g') in regexp_replace(s.name, '[\s（）()・．.-]', '', 'g')) > 0
       or position(regexp_replace(s.name, '[\s（）()・．.-]', '', 'g') in regexp_replace(p.name, '[\s（）()・．.-]', '', 'g')) > 0)
    where s.lat is not null and s.place_id is null
    order by s.id, abs(p.lat - s.lat) + abs(p.lng - s.lng)
  ), up as (
    update public.dating_map_food_shops s set place_id = m.place_id from m where s.id = m.shop_id returning 1
  )
  select count(*) into v_n from up;
  return v_n;
end;
$$;

revoke all on function public.dating_map_food_link_places(text) from public;
grant execute on function public.dating_map_food_link_places(text) to anon, authenticated;

-- Realtime 只收 dating_map_sync（見 CLAUDE.md）；名單是批次匯入，不需要即時同步，所以不掛 dating_map_touch_sync
