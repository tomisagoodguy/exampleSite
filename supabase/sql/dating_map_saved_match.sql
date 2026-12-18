-- 📌 存過的地點：對得上自己 Google 收藏的地點與吃大餐的店（change: taste-hub）
-- 專案 adventure-map（ugjqncbaaeghujjpkvnv）；前置：dating_map_google_saved.sql、dating_map_feast.sql、dating_map_food_lists.sql
-- 只看「這個地點有沒有存過」，不用收藏的分類比例（收藏本來就多是餐廳，比例會把展覽誤判成不喜歡）
-- 兩個 view 都不輸出清單名稱：清單名稱是私人內容
-- 讀不到時網頁與 LINE 當作沒有存過的地點，排序照舊

-- 1. 對得上的鍵：kind = 'place' 時 ref 是 dating_map_places.id；kind = 'feast' 時 ref 是吃大餐店鍵
--    （精選 g:<google_place_id>、名單店 m:<dating_map_food_shops.id>，名單店只比雙北基隆）
--    條件：約 150 公尺內，且任一邊名稱前 4 字出現在另一邊
create or replace view public.dating_map_saved_matches
with (security_invoker = true)
as
-- 自己存的收藏：至少一個清單不是匯入的名單（字樣同 mealdb.ts AWARD_LIST），座標在台灣
with own as (
select
  g.id,
  g.lat,
  g.lng,
  g.food_kinds,
  regexp_replace(lower(g.name), '[[:space:]（）()【】「」『』・\-｜|,，.。、/&＆]', '', 'g') as nm
from public.dating_map_google_saved g
where g.lat between 21.8 and 26.5
  and g.lng between 118 and 122.2
  and exists (
    select 1 from unnest(g.list_names) as l(name)
    where l.name !~ '500碗|500盤|500甜|米其林|必比登|黃仁勳'
  )
),
cand as (
  select 'place'::text as kind, p.id::text as ref, p.lat, p.lng,
    regexp_replace(lower(p.name), '[[:space:]（）()【】「」『』・\-｜|,，.。、/&＆]', '', 'g') as nm
  from public.dating_map_places p
  where p.lat is not null and p.lng is not null
  union all
  select 'feast', 'g:' || f.google_place_id, f.lat, f.lng,
    regexp_replace(lower(f.name), '[[:space:]（）()【】「」『』・\-｜|,，.。、/&＆]', '', 'g')
  from public.dating_map_feast_shops f
  union all
  select 'feast', 'm:' || s.id::text, s.lat, s.lng,
    regexp_replace(lower(s.name), '[[:space:]（）()【】「」『』・\-｜|,，.。、/&＆]', '', 'g')
  from public.dating_map_food_shops s
  where s.lat between 24.6 and 25.35 and s.lng between 121.2 and 122.05
)
select distinct c.kind, c.ref
from cand c
join own o
  on abs(o.lat - c.lat) < 0.0014
 and abs(o.lng - c.lng) < 0.0015
where c.nm <> '' and o.nm <> ''
  and (position(left(c.nm, 4) in o.nm) > 0 or position(left(o.nm, 4) in c.nm) > 0);

-- 2. 自己存的收藏的料理種類統計：只給口味摘要描述用，不算分
create or replace view public.dating_map_saved_food_kinds
with (security_invoker = true)
as
with own as (
select
  g.id,
  g.lat,
  g.lng,
  g.food_kinds,
  regexp_replace(lower(g.name), '[[:space:]（）()【】「」『』・\-｜|,，.。、/&＆]', '', 'g') as nm
from public.dating_map_google_saved g
where g.lat between 21.8 and 26.5
  and g.lng between 118 and 122.2
  and exists (
    select 1 from unnest(g.list_names) as l(name)
    where l.name !~ '500碗|500盤|500甜|米其林|必比登|黃仁勳'
  )
)
select k.kind, count(*)::int as n
from own o
cross join lateral unnest(o.food_kinds) as k(kind)
where k.kind <> 'any_food'
group by k.kind;

revoke all on public.dating_map_saved_matches from anon, authenticated;
revoke all on public.dating_map_saved_food_kinds from anon, authenticated;
grant select on public.dating_map_saved_matches to anon, authenticated;
grant select on public.dating_map_saved_food_kinds to anon, authenticated;
