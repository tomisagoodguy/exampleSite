-- ⚡ 活動喜好預先算好：dating_map_event_taste 原本每次讀都現算（裡面要算一次 dating_map_taste），
--    資料庫平均 0.23 秒、跟進站其他讀取擠在一起時要 0.8 秒，是進站最慢的一個讀取。
--    改成算好存在 dating_map_event_taste_cache，view 只讀這張表。名稱與欄位不變，網頁和 LINE 不用改。
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 前置：dating_map_event_sources_taste.sql（原本的 view）
-- 什麼時候重算：
--   - 有人按「想去／沒興趣」（dating_map_event_signals 有變動）：當下重算，按完馬上反映
--   - 每 10 分鐘一次：跟上 dating_map_taste（回饋、按讚、去過）和隨時間衰減的變化，最多慢 10 分鐘
-- 這個檔可以重複執行。

-- ── 1. 現算的版本改名成 _live，給重算用 ───────────────────────────
create or replace view public.dating_map_event_taste_live
with (security_invoker = true)
as
with sig as (
  select
    s.*,
    exp(-greatest(extract(epoch from now() - s.updated_at) / 86400.0, 0) / 180.0) as decay,
    case s.signal when 'want' then 2::numeric else -2::numeric end
      + case when s.signal = 'want' and p.status = 'done' then 3::numeric else 0::numeric end as base
  from public.dating_map_event_signals s
  left join public.dating_map_places p on p.id = s.place_id
),
features as (
  select 'category'::text as kind, sig.category as key, sig.base * sig.decay as delta from sig
  union all
  select 'tag', t.t, sig.base * sig.decay * 0.7 from sig cross join lateral unnest(sig.tags) t(t)
  union all
  select 'area', sig.area, sig.base * sig.decay * 0.4 from sig where sig.area is not null
  union all
  select 'venue', sig.venue, sig.base * sig.decay * 0.6 from sig where sig.venue is not null
  union all
  select 'price', case when sig.is_free then 'free' else 'paid' end, sig.base * sig.decay * 0.3 from sig
  union all
  select 'setting', case when sig.is_indoor then 'indoor' else 'outdoor' end, sig.base * sig.decay * 0.3 from sig
),
prior as (
  select 'category'::text as kind, m.event_cat as key, t.raw * 0.5 as delta
  from public.dating_map_taste t
  join (values ('museum', 'exhibition'), ('shop', 'market'), ('scenery', 'season'), ('walk', 'season'), ('diy', 'music'))
    as m(place_cat, event_cat) on m.place_cat = t.key
  where t.kind = 'category'
),
agg as (
  select x.kind, x.key, sum(x.delta) as raw, count(*) as n
  from (select kind, key, delta from features union all select kind, key, delta from prior) x
  where x.key is not null and x.key <> ''
  group by x.kind, x.key
)
select kind, key, round(raw, 3) as raw, round(raw / (abs(raw) + 3), 4) as weight, n
from agg
where current_user <> all (array['anon', 'authenticated']::name[])
   or (select public.dating_map_request_authorized());

-- ── 2. 存結果的表（讀取規則同原本的 view） ─────────────────────────
create table if not exists public.dating_map_event_taste_cache (
  kind text not null,
  key text not null,
  raw numeric not null,
  weight numeric not null,
  n bigint not null,
  primary key (kind, key)
);

alter table public.dating_map_event_taste_cache enable row level security;

drop policy if exists dating_map_event_taste_cache_read on public.dating_map_event_taste_cache;
create policy dating_map_event_taste_cache_read on public.dating_map_event_taste_cache
  for select to anon, authenticated using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_event_taste_cache to anon, authenticated;

-- ── 3. 重算（內部函式） ─────────────────────────────────────────
create or replace function public.dating_map_event_taste_refresh()
returns integer
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_n integer;
begin
  -- 從 REST 寫入時 safeupdate 會擋沒有條件的 delete，所以寫 where true
  delete from public.dating_map_event_taste_cache where true;
  insert into public.dating_map_event_taste_cache (kind, key, raw, weight, n)
  select kind, key, raw, weight, n from public.dating_map_event_taste_live;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

revoke all on function public.dating_map_event_taste_refresh() from public, anon, authenticated;

-- ── 4. view 改成讀算好的表（名稱、欄位、讀取規則都不變） ────────────
create or replace view public.dating_map_event_taste
with (security_invoker = true)
as
select kind, key, raw, weight, n
from public.dating_map_event_taste_cache
where current_user <> all (array['anon', 'authenticated']::name[])
   or (select public.dating_map_request_authorized());

grant select on public.dating_map_event_taste to anon, authenticated;

-- ── 5. 按「想去／沒興趣」當下重算 ─────────────────────────────────
create or replace function public.dating_map_event_taste_touch()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
begin
  perform public.dating_map_event_taste_refresh();
  return null;
end;
$$;

revoke all on function public.dating_map_event_taste_touch() from public, anon, authenticated;

drop trigger if exists dating_map_event_signals_taste_refresh on public.dating_map_event_signals;
create trigger dating_map_event_signals_taste_refresh
  after insert or update or delete on public.dating_map_event_signals
  for each statement execute function public.dating_map_event_taste_touch();

-- ── 6. 每 10 分鐘重算一次；取消：select cron.unschedule('event-taste-refresh'); ──
do $$
begin
  if exists (select 1 from cron.job where jobname = 'event-taste-refresh') then
    perform cron.unschedule('event-taste-refresh');
  end if;
end $$;

select cron.schedule(
  'event-taste-refresh',
  '*/10 * * * *',
  $$ select public.dating_map_event_taste_refresh(); $$
);

-- ── 7. 第一次算好 ──────────────────────────────────────────────
select public.dating_map_event_taste_refresh();

-- 還原成每次現算：
--   drop trigger dating_map_event_signals_taste_refresh on public.dating_map_event_signals;
--   select cron.unschedule('event-taste-refresh');
--   再跑 dating_map_event_sources_taste.sql 第 5 節的 create view（或把 dating_map_event_taste 改成 select * from dating_map_event_taste_live）
