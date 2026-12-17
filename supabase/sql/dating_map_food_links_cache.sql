-- 美食資料合併與名單查詢先算好（change: db-food-links-cache）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
--
-- 1. 同一家店連起來：Google 收藏（dating_map_google_saved）連到名單店與破關地圖地點，
--    名單店（dating_map_food_shops.place_id）補連破關地圖的餐廳／咖啡店。
--    比對規則和 LINE／網頁一樣（line-webhook/hours.ts 的 nameMatch、sameSpotMatch）：
--    150 公尺內店名兩字組重疊 ≥ 0.5，或 100 公尺內是簡稱／分店名。
-- 2. 名單查詢先算好：原本 view dating_map_food_list_spots 每次查都翻完全部得獎紀錄（附近 1 公里約 75 毫秒），
--    改成存在 dating_map_food_list_cache，view 只讀這張表。名稱與欄位不變，網頁和 LINE 不用改就變快；
--    尾巴多一欄 google_lists（這家店在 Google 收藏的哪些清單），名單店結果也能標「你存過」。
-- 3. 料理類型補齊：424 家名單店沒有類型、沒人會用類型找到它們。表裡原本的 food_kinds 不動（匯入檔會覆寫），
--    在先算好的表裡加上依菜系、店名、名單推得出來的類型（早餐、小吃、宵夜也補）。
-- 匯入（dating_map_save_food_lists、dating_map_food_link_places、dating_map_upsert_google_saved）
-- 或地點新增／改名／搬家後會自動重連重算；每週日 04:00 也會整批重算一次。

-- ── 比對用的小函式 ──────────────────────────────────────────

-- 店名正規化：全形轉半形、小寫、臺→台、去掉括號內容與標點空白（同 hours.ts normalize）
create or replace function public.dating_map_name_norm(p_name text)
returns text
language sql
immutable
parallel safe
set search_path to 'public'
as $$
  select regexp_replace(
    regexp_replace(
      replace(lower(normalize(coalesce(p_name, ''), nfkc)), '臺', '台'),
      '[（(].*?[)）]', '', 'g'
    ),
    '[^0-9a-z\u00c0-\u024f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff]', '', 'g'
  )
$$;

-- 短的那個名字的兩字組，有幾成出現在長的那個名字裡（同 hours.ts nameMatch）
create or replace function public.dating_map_name_match(p_a text, p_b text)
returns numeric
language plpgsql
immutable
parallel safe
set search_path to 'public'
as $$
declare
  a text := public.dating_map_name_norm(p_a);
  b text := public.dating_map_name_norm(p_b);
  s text;
  l text;
  hit integer := 0;
  i integer;
begin
  if char_length(a) <= char_length(b) then s := a; l := b; else s := b; l := a; end if;
  if char_length(s) < 2 then
    return 0;
  end if;
  for i in 1 .. char_length(s) - 1 loop
    if strpos(l, substr(s, i, 2)) > 0 then
      hit := hit + 1;
    end if;
  end loop;
  return hit::numeric / (char_length(s) - 1);
end;
$$;

-- 幾乎同一個點時放寬：簡稱（科教館）或同一家店掛分店名（同 hours.ts sameSpotMatch）
create or replace function public.dating_map_same_spot_match(p_a text, p_b text)
returns boolean
language plpgsql
immutable
parallel safe
set search_path to 'public'
as $$
declare
  a text := public.dating_map_name_norm(p_a);
  b text := public.dating_map_name_norm(p_b);
  s text;
  l text;
  i integer := 1;
  ch text;
begin
  if char_length(a) <= char_length(b) then s := a; l := b; else s := b; l := a; end if;
  if char_length(s) < 3 then
    return false;
  end if;
  foreach ch in array regexp_split_to_array(l, '') loop
    if i <= char_length(s) and ch = substr(s, i, 1) then
      i := i + 1;
    end if;
  end loop;
  return i > char_length(s)
    or (s !~ '^(國立|台北|新北|台灣)' and left(s, 3) = left(l, 3));
end;
$$;

create or replace function public.dating_map_km(p_lat1 double precision, p_lng1 double precision, p_lat2 double precision, p_lng2 double precision)
returns double precision
language sql
immutable
parallel safe
set search_path to 'public'
as $$
  select 6371 * 2 * asin(sqrt(
    power(sin(radians(p_lat2 - p_lat1) / 2), 2) +
    cos(radians(p_lat1)) * cos(radians(p_lat2)) * power(sin(radians(p_lng2 - p_lng1) / 2), 2)
  ))
$$;

-- 同一家店？（同 food.ts matchesSaved、foodlists.ts matchListed）
create or replace function public.dating_map_same_shop(
  p_name_a text, p_lat_a double precision, p_lng_a double precision,
  p_name_b text, p_lat_b double precision, p_lng_b double precision
)
returns boolean
language sql
immutable
parallel safe
set search_path to 'public'
as $$
  select case
    when p_lat_a is null or p_lat_b is null then false
    else (
      public.dating_map_km(p_lat_a, p_lng_a, p_lat_b, p_lng_b) <= 0.15
      and public.dating_map_name_match(p_name_a, p_name_b) >= 0.5
    ) or (
      public.dating_map_km(p_lat_a, p_lng_a, p_lat_b, p_lng_b) <= 0.1
      and public.dating_map_same_spot_match(p_name_a, p_name_b)
    )
  end
$$;

-- 名單店的料理類型：原本的類型加上依菜系、店名、招牌菜、名單推得出來的（只加不減）
create or replace function public.dating_map_food_kinds_more(
  p_kinds text[], p_cuisine text, p_name text, p_dishes text, p_lists text[]
)
returns text[]
language sql
immutable
parallel safe
set search_path to 'public'
as $$
  select coalesce(array(
    select distinct k from unnest(
      coalesce(p_kinds, '{}')
      || case when coalesce(p_cuisine, '') ~ '西餐|地中海|德式|德國|阿根廷|美墨|墨西哥|牛排|漢堡' then array['western'] else '{}' end
      || case when coalesce(p_cuisine, '') ~ '台菜|熱炒|肉燥|羊肉|燉湯' then array['chinese'] else '{}' end
      || case when coalesce(p_cuisine, '') ~ '烘培|烘焙|麵包' then array['dessert'] else '{}' end
      || case when coalesce(p_cuisine, '') || ' ' || coalesce(p_name, '') ~* '早午餐|早餐|brunch|蛋餅|豆漿|飯糰' then array['breakfast'] else '{}' end
      || case when coalesce(p_cuisine, '') || ' ' || coalesce(p_name, '') ~ '酒吧|居酒屋|熱炒|快炒|宵夜|深夜|夜食' then array['night'] else '{}' end
      || case when coalesce(p_name, '') || ' ' || coalesce(p_dishes, '') ~ '小吃|麵|米粉|粿|粥|餃|包子|湯包|肉圓|蚵仔|魯肉|滷肉|肉燥|豬腳|擔仔|鍋貼|水煎包|切仔|飯湯|米糕|筒仔'
            or 'bowl500' = any(coalesce(p_lists, '{}')) then array['snack'] else '{}' end
    ) k
    order by k
  ), '{}')
$$;

-- ── 1. Google 收藏連到名單店與地點 ─────────────────────────────

alter table public.dating_map_google_saved
  add column if not exists shop_id bigint references public.dating_map_food_shops(id) on delete set null,
  add column if not exists place_id bigint references public.dating_map_places(id) on delete set null;

create index if not exists dating_map_google_saved_shop_idx
  on public.dating_map_google_saved (shop_id) where shop_id is not null;
create index if not exists dating_map_google_saved_place_idx
  on public.dating_map_google_saved (place_id) where place_id is not null;
-- 地點的座標索引（重連時找附近的店，網頁和 LINE 用框查地點也會用到）
create index if not exists dating_map_places_lat_lng
  on public.dating_map_places (lat, lng) where lat is not null;
-- 效能檢查提醒過：名單店連地點的外鍵沒有索引
create index if not exists dating_map_food_shops_place_idx
  on public.dating_map_food_shops (place_id) where place_id is not null;

-- 重新連一次（內部函式）：收藏 → 名單店、收藏 → 地點整批重算；名單店 → 地點只補還沒連的，不動已經連好的
create or replace function public.dating_map_food_relink()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_saved_shop integer;
  v_saved_place integer;
  v_shop_place integer;
begin
  with best as (
    select g.id, (
      select s.id
      from public.dating_map_food_shops s
      where s.lat between g.lat - 0.0015 and g.lat + 0.0015
        and s.lng between g.lng - 0.0017 and g.lng + 0.0017
        and public.dating_map_same_shop(g.name, g.lat, g.lng, s.name, s.lat, s.lng)
      order by public.dating_map_km(g.lat, g.lng, s.lat, s.lng), s.id
      limit 1
    ) as shop_id
    from public.dating_map_google_saved g
  ), up as (
    update public.dating_map_google_saved g
    set shop_id = b.shop_id
    from best b
    where g.id = b.id and g.shop_id is distinct from b.shop_id
    returning 1
  )
  select count(*) into v_saved_shop from up;

  with best as (
    select g.id, (
      select p.id
      from public.dating_map_places p
      where p.category in ('food', 'cafe')
        and p.lat between g.lat - 0.0015 and g.lat + 0.0015
        and p.lng between g.lng - 0.0017 and g.lng + 0.0017
        and public.dating_map_same_shop(g.name, g.lat, g.lng, p.name, p.lat, p.lng)
      order by public.dating_map_km(g.lat, g.lng, p.lat, p.lng), p.id
      limit 1
    ) as place_id
    from public.dating_map_google_saved g
  ), up as (
    update public.dating_map_google_saved g
    set place_id = b.place_id
    from best b
    where g.id = b.id and g.place_id is distinct from b.place_id
    returning 1
  )
  select count(*) into v_saved_place from up;

  with best as (
    select s.id, (
      select p.id
      from public.dating_map_places p
      where p.category in ('food', 'cafe')
        and p.lat between s.lat - 0.0015 and s.lat + 0.0015
        and p.lng between s.lng - 0.0017 and s.lng + 0.0017
        and public.dating_map_same_shop(s.name, s.lat, s.lng, p.name, p.lat, p.lng)
      order by public.dating_map_km(s.lat, s.lng, p.lat, p.lng), p.id
      limit 1
    ) as place_id
    from public.dating_map_food_shops s
    where s.place_id is null and s.lat is not null
  ), up as (
    update public.dating_map_food_shops s
    set place_id = b.place_id
    from best b
    where s.id = b.id and b.place_id is not null
    returning 1
  )
  select count(*) into v_shop_place from up;

  return jsonb_build_object('saved_to_shop', v_saved_shop, 'saved_to_place', v_saved_place, 'shop_to_place', v_shop_place);
end;
$$;

revoke all on function public.dating_map_food_relink() from public, anon, authenticated;

-- ── 2. 名單查詢先算好 ─────────────────────────────────────────

create table if not exists public.dating_map_food_list_cache (
  id bigint primary key references public.dating_map_food_shops(id) on delete cascade,
  name text not null,
  address text,
  city text,
  area text,
  lat double precision,
  lng double precision,
  cuisine text,
  food_kinds text[] not null default '{}',
  place_id bigint,
  badges text[] not null default '{}',
  list_keys text[] not null default '{}',
  editions jsonb not null default '{}',
  dishes text,
  rank bigint not null default 0,
  google_lists text[] not null default '{}'
);

create index if not exists dating_map_food_list_cache_lat_lng on public.dating_map_food_list_cache (lat, lng);
create index if not exists dating_map_food_list_cache_rank on public.dating_map_food_list_cache (rank desc);
create index if not exists dating_map_food_list_cache_lists on public.dating_map_food_list_cache using gin (list_keys);
create index if not exists dating_map_food_list_cache_kinds on public.dating_map_food_list_cache using gin (food_kinds);

alter table public.dating_map_food_list_cache enable row level security;

drop policy if exists dating_map_food_list_cache_read on public.dating_map_food_list_cache;
create policy dating_map_food_list_cache_read on public.dating_map_food_list_cache
  for select to anon, authenticated using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_food_list_cache to anon, authenticated;

-- 重算（內部函式）：寫法同原本的 view，一家店一列
create or replace function public.dating_map_food_list_refresh()
returns integer
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_n integer;
begin
  -- 從 REST 寫入時 safeupdate 會擋沒有條件的 delete，所以寫 where true
  delete from public.dating_map_food_list_cache where true;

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
  ),
  saved as (
    select g.shop_id, array_agg(distinct ln order by ln) as lists
    from public.dating_map_google_saved g
    cross join lateral unnest(coalesce(g.list_names, '{}')) ln
    where g.shop_id is not null and trim(ln) <> ''
    group by g.shop_id
  ),
  shop as (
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
    group by s.id
  )
  insert into public.dating_map_food_list_cache
    (id, name, address, city, area, lat, lng, cuisine, food_kinds, place_id, badges, list_keys, editions, dishes, rank, google_lists)
  select
    sh.id, sh.name, sh.address, sh.city, sh.area, sh.lat, sh.lng, sh.cuisine,
    public.dating_map_food_kinds_more(sh.food_kinds, sh.cuisine, sh.name, sh.dishes, sh.list_keys),
    sh.place_id, sh.badges, sh.list_keys, sh.editions, sh.dishes, sh.rank,
    coalesce(sv.lists, '{}')
  from shop sh
  left join saved sv on sv.shop_id = sh.id;

  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke all on function public.dating_map_food_list_refresh() from public, anon, authenticated;

-- 同名同欄位的 view 改讀先算好的表（尾巴多 google_lists），網頁與 LINE 照舊讀 dating_map_food_list_spots
create or replace view public.dating_map_food_list_spots
with (security_invoker = true)
as
select id, name, address, city, area, lat, lng, cuisine, food_kinds, place_id,
  badges, list_keys, editions, dishes, rank, google_lists
from public.dating_map_food_list_cache;

grant select on public.dating_map_food_list_spots to anon, authenticated;

-- ── 3. 自動重連重算 ───────────────────────────────────────────

-- 匯入 RPC 是一家一家寫（一次上千句），不能每句都重算：每句只記「有變」，
-- 交易要結束時（deferred constraint trigger）才重連重算一次
create table if not exists public.dating_map_food_dirty (
  k integer primary key default 1 check (k = 1),
  marked_at timestamptz not null default now()
);
-- 內部用，不開放讀寫（RLS 開著、沒有 policy）
alter table public.dating_map_food_dirty enable row level security;

create or replace function public.dating_map_food_mark_dirty()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
begin
  -- 重算本身改到的表不再記（pg_trigger_depth）
  if pg_trigger_depth() > 1 then
    return null;
  end if;
  insert into public.dating_map_food_dirty (k) values (1) on conflict (k) do nothing;
  return null;
end;
$$;

revoke all on function public.dating_map_food_mark_dirty() from public, anon, authenticated;

create or replace function public.dating_map_food_dirty_run()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
begin
  perform public.dating_map_food_relink();
  perform public.dating_map_food_list_refresh();
  -- 從 REST 寫入時 safeupdate 會擋沒有條件的 delete，所以寫 where true
  delete from public.dating_map_food_dirty where true;
  return null;
end;
$$;

revoke all on function public.dating_map_food_dirty_run() from public, anon, authenticated;

drop trigger if exists dating_map_food_dirty_run on public.dating_map_food_dirty;
create constraint trigger dating_map_food_dirty_run
  after insert on public.dating_map_food_dirty
  deferrable initially deferred
  for each row execute function public.dating_map_food_dirty_run();

drop trigger if exists dating_map_food_shops_relink on public.dating_map_food_shops;
create trigger dating_map_food_shops_relink
  after insert or update or delete on public.dating_map_food_shops
  for each statement execute function public.dating_map_food_mark_dirty();

drop trigger if exists dating_map_food_awards_relink on public.dating_map_food_awards;
create trigger dating_map_food_awards_relink
  after insert or update or delete on public.dating_map_food_awards
  for each statement execute function public.dating_map_food_mark_dirty();

drop trigger if exists dating_map_google_saved_relink on public.dating_map_google_saved;
create trigger dating_map_google_saved_relink
  after insert or update or delete on public.dating_map_google_saved
  for each statement execute function public.dating_map_food_mark_dirty();

-- 地點只在新增、刪除、改名、搬家、改類別時重連（改狀態、按讚不觸發）
drop trigger if exists dating_map_places_food_relink on public.dating_map_places;
create trigger dating_map_places_food_relink
  after insert or delete or update of name, lat, lng, category on public.dating_map_places
  for each statement execute function public.dating_map_food_mark_dirty();

-- 每週日 04:00（台北）整批重算一次，保險用；取消：select cron.unschedule('food-list-refresh');
do $$
begin
  if exists (select 1 from cron.job where jobname = 'food-list-refresh') then
    perform cron.unschedule('food-list-refresh');
  end if;
end $$;

select cron.schedule(
  'food-list-refresh',
  '0 20 * * 6',
  $$ select public.dating_map_food_relink(); select public.dating_map_food_list_refresh(); $$
);

-- ── 4. 第一次連線與算好 ─────────────────────────────────────────
select public.dating_map_food_relink();
select public.dating_map_food_list_refresh();

-- 還原成原本每次現算的 view：
--   drop trigger dating_map_food_shops_relink on public.dating_map_food_shops; （awards、google_saved、places 的同理）
--   select cron.unschedule('food-list-refresh');
--   drop view public.dating_map_food_list_spots; 再跑 dating_map_food_lists.sql 裡的 create view
