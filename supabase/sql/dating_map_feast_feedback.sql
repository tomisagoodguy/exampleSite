-- 🥂 吃大餐回饋：每人每家一個狀態，加上每人對餐廳類型的喜好（change: feast-learning）
-- 專案 adventure-map（ugjqncbaaeghujjpkvnv）；前置：dating_map_feast.sql
-- 跟 dating_map_taste_signals 分開：那邊餐廳全算 food，一次大餐會讓「去哪玩」一直推吃的
-- 部署順序：先跑這支，再部署 line-webhook 與網站（讀不到時兩邊都照原本順序列店）

-- 1. shop_key：g:<google_place_id> 是精選店，m:<dating_map_food_shops.id> 是米其林名單店
--    kinds 存按下當時的類型，類型喜好只靠這張表就算得出來
create table if not exists public.dating_map_feast_reactions (
  shop_key text not null check (shop_key ~ '^(g:[A-Za-z0-9_-]{10,200}|m:[0-9]{1,18})$'),
  person text not null check (person in ('阿康', '小黃')),
  name text not null check (char_length(trim(name)) between 1 and 80),
  kinds text[] not null check (
    cardinality(kinds) between 0 and 10
    and kinds <@ array['teppanyaki', 'steak', 'hotpot', 'italian', 'japanese', 'french', 'omakase', 'bistro', 'chinese', 'taiwanese']
  ),
  reaction text not null check (reaction in ('want', 'good', 'ok', 'nope')),
  updated_at timestamptz not null default now(),
  primary key (shop_key, person)
);

alter table public.dating_map_feast_reactions enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'dating_map_feast_reactions' and policyname = 'dating_map_feast_reactions_read') then
    create policy dating_map_feast_reactions_read on public.dating_map_feast_reactions
      for select to anon, authenticated using ((select public.dating_map_request_authorized()));
  end if;
end $$;

revoke all on public.dating_map_feast_reactions from anon, authenticated;
grant select on public.dating_map_feast_reactions to anon, authenticated;

-- 2. 按一下：同一個狀態再按＝取消，換一個＝覆蓋。p_shop_keys 第一個是主要的鍵，
--    其他是同一家店的舊鍵（米其林店後來變精選），會一起換掉。回傳這家店目前全部的回饋
create or replace function public.dating_map_feast_react(
  p_passphrase text,
  p_person text,
  p_shop_keys text[],
  p_name text,
  p_kinds text[],
  p_reaction text
)
returns setof public.dating_map_feast_reactions
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_current text;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if coalesce(cardinality(p_shop_keys), 0) not between 1 and 5 or array_position(p_shop_keys, null) is not null then
    raise exception '不知道是哪一家店';
  end if;
  if p_reaction is null or p_reaction not in ('want', 'good', 'ok', 'nope') then
    raise exception '不認得的狀態';
  end if;

  select r.reaction into v_current
  from public.dating_map_feast_reactions r
  where r.shop_key = any(p_shop_keys) and r.person = p_person
  order by r.updated_at desc
  limit 1;

  delete from public.dating_map_feast_reactions r
  where r.shop_key = any(p_shop_keys) and r.person = p_person;

  if v_current is distinct from p_reaction then
    insert into public.dating_map_feast_reactions (shop_key, person, name, kinds, reaction)
    values (p_shop_keys[1], p_person, trim(p_name), p_kinds, p_reaction);
  end if;

  return query
    select * from public.dating_map_feast_reactions r where r.shop_key = any(p_shop_keys);
end;
$$;

revoke all on function public.dating_map_feast_react(text, text, text[], text, text[], text) from public;
grant execute on function public.dating_map_feast_react(text, text, text[], text, text[], text) to anon, authenticated;

-- 3. 每人對每種類型的喜好，網頁、LINE、美食挑店排程共用
--    線索：好吃 +2、想吃 +1、普通 0、不要 −1；weight = raw / (|raw| + 3)；confidence = 這個人的回饋筆數 / 6，最多 1
--    不做時間衰減：大餐次數少。3 和 6 是初始值，累積 30 筆後再檢討
create or replace view public.dating_map_feast_taste
with (security_invoker = true)
as
with per_person as (
  select person, count(*) as n from public.dating_map_feast_reactions group by person
),
per_kind as (
  select r.person, k.kind, count(*)::int as events,
    sum(case r.reaction when 'good' then 2 when 'want' then 1 when 'nope' then -1 else 0 end)::numeric as raw
  from public.dating_map_feast_reactions r
  cross join lateral unnest(r.kinds) as k(kind)
  group by r.person, k.kind
)
select
  pk.person,
  pk.kind,
  pk.events,
  round(pk.raw / (abs(pk.raw) + 3), 3)::double precision as weight,
  round(least(1, pp.n / 6.0), 3)::double precision as confidence
from per_kind pk
join per_person pp on pp.person = pk.person;

revoke all on public.dating_map_feast_taste from anon, authenticated;
grant select on public.dating_map_feast_taste to anon, authenticated;
