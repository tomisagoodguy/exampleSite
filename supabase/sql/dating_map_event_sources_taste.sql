-- 活動雷達：多來源同步（觀光署、新北文化局）、跨來源去重與活動喜好學習（change: events-multi-source-taste）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 前置：先跑過 dating_map_events.sql 與 dating_map_outing_feedback.sql（本檔讀 dating_map_taste 當先驗）
-- 讀取走 RLS（x-dating-map-pass），寫入一律走驗密碼的 SECURITY DEFINER RPC

-- 1. 活動表：放寬來源、加主題標籤與去重鍵
alter table public.dating_map_events drop constraint if exists dating_map_events_source_check;
alter table public.dating_map_events
  add constraint dating_map_events_source_check
  check (source in ('iculture', 'tourism', 'ntpc', 'curated', 'manual'));

-- 主題標籤（同步時依標題與說明判斷，例如 art、photo、handmade、film、kids）；喜好學習以它為特徵
alter table public.dating_map_events add column if not exists tags text[] not null default '{}';
-- 去重鍵：標題正規化後的前 24 字；跨來源同名且日期重疊視為同一個活動
alter table public.dating_map_events add column if not exists dedup_key text;

create index if not exists dating_map_events_dedup_idx
  on public.dating_map_events (dedup_key)
  where dedup_key is not null;

-- 2. 批次寫入：多了 tags、dedup_key 與 p_prune（這次批次沒有的同來源舊活動一併刪掉）
--    p_prune 只給自動同步用，而且只在該來源這次完整抓成功時才傳 true；curated／manual 不傳就跟以前一樣
drop function if exists public.dating_map_upsert_events(text, jsonb, date);

create or replace function public.dating_map_upsert_events(
  p_source text,
  p_items jsonb,
  p_today date default (now() at time zone 'Asia/Taipei')::date,
  p_prune boolean default false
)
returns integer
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_count integer := 0;
  v_item jsonb;
  v_ext_id text;
  v_title text;
  v_cat text;
  v_start date;
  v_end date;
  v_lat double precision;
  v_lng double precision;
  v_url text;
  v_tags text[];
  v_kept text[] := array[]::text[];
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  if p_source not in ('iculture', 'tourism', 'ntpc', 'curated', 'manual') then
    raise exception '來源不合法';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception '活動清單必須是陣列';
  end if;
  if p_prune and p_source in ('curated', 'manual') then
    raise exception '只有自動同步的來源可以整批取代';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_ext_id := left(trim(coalesce(v_item->>'external_id', '')), 120);
    v_title := left(trim(coalesce(v_item->>'title', '')), 160);
    v_cat := coalesce(v_item->>'category', 'exhibition');
    if v_ext_id = '' or v_title = '' or v_cat not in ('exhibition', 'market', 'season', 'music') then
      continue;
    end if;

    begin
      v_start := (v_item->>'start_date')::date;
      v_end := greatest(v_start, (v_item->>'end_date')::date);
    exception when others then
      continue;
    end;
    if v_start is null or v_end is null or v_end < p_today then
      continue;
    end if;

    v_lat := null;
    v_lng := null;
    if (v_item->>'lat') is not null and (v_item->>'lng') is not null then
      begin
        v_lat := (v_item->>'lat')::double precision;
        v_lng := (v_item->>'lng')::double precision;
        if v_lat < -90 or v_lat > 90 or v_lng < -180 or v_lng > 180 then
          v_lat := null;
          v_lng := null;
        end if;
      exception when others then
        v_lat := null;
        v_lng := null;
      end;
    end if;

    v_url := nullif(left(trim(coalesce(v_item->>'url', '')), 500), '');
    if v_url is not null and v_url !~* '^https?://' then
      v_url := null;
    end if;

    -- 標籤只收小寫英數與底線、最多 8 個，避免來源文字混進來
    select coalesce(array_agg(distinct t), array[]::text[])
    into v_tags
    from (
      select lower(trim(x)) as t
      from jsonb_array_elements_text(
        case when jsonb_typeof(v_item->'tags') = 'array' then v_item->'tags' else '[]'::jsonb end
      ) as x
      limit 8
    ) s
    where t ~ '^[a-z0-9_]{1,24}$';

    insert into public.dating_map_events (
      source, external_id, title, category, start_date, end_date,
      area, venue, address, lat, lng,
      is_indoor, is_free, cost, summary, url, featured, tags, dedup_key, updated_at
    )
    values (
      p_source,
      v_ext_id,
      v_title,
      v_cat,
      v_start,
      v_end,
      nullif(left(trim(coalesce(v_item->>'area', '')), 40), ''),
      nullif(left(trim(coalesce(v_item->>'venue', '')), 80), ''),
      nullif(left(trim(coalesce(v_item->>'address', '')), 160), ''),
      v_lat,
      v_lng,
      coalesce((v_item->>'is_indoor')::boolean, true),
      coalesce((v_item->>'is_free')::boolean, false),
      nullif(left(trim(coalesce(v_item->>'cost', '')), 80), ''),
      nullif(left(trim(coalesce(v_item->>'summary', '')), 2000), ''),
      v_url,
      coalesce((v_item->>'featured')::boolean, p_source = 'curated'),
      v_tags,
      nullif(left(trim(coalesce(v_item->>'dedup_key', '')), 40), ''),
      now()
    )
    on conflict (source, external_id) do update set
      title = excluded.title,
      category = excluded.category,
      start_date = excluded.start_date,
      end_date = excluded.end_date,
      area = excluded.area,
      venue = excluded.venue,
      address = excluded.address,
      lat = coalesce(excluded.lat, public.dating_map_events.lat),
      lng = coalesce(excluded.lng, public.dating_map_events.lng),
      is_indoor = excluded.is_indoor,
      is_free = excluded.is_free,
      cost = excluded.cost,
      summary = excluded.summary,
      url = excluded.url,
      featured = excluded.featured,
      tags = excluded.tags,
      dedup_key = coalesce(excluded.dedup_key, public.dating_map_events.dedup_key),
      updated_at = now();

    v_kept := array_append(v_kept, v_ext_id);
    v_count := v_count + 1;
  end loop;

  -- 整批取代：來源這次沒列出的活動（取消、或被別的來源同一個活動取代）刪掉；空批次不刪，避免來源暫時壞掉時清空
  if p_prune and v_count > 0 then
    delete from public.dating_map_events
    where source = p_source
      and not (external_id = any(v_kept));
  end if;

  delete from public.dating_map_events
  where end_date < p_today - 7;

  return v_count;
end;
$$;

-- 3. 活動反應紀錄：一個人對一個活動只留最新一種反應（想去／沒興趣），特徵當下快照，活動過期刪掉後仍可學
create table if not exists public.dating_map_event_signals (
  id bigint generated always as identity primary key,
  event_id bigint references public.dating_map_events(id) on delete set null,
  event_key text not null check (char_length(event_key) between 1 and 200),
  person text not null check (char_length(trim(person)) between 1 and 40),
  signal text not null check (signal in ('want', 'skip')),
  title text not null check (char_length(title) between 1 and 160),
  category text not null check (category in ('exhibition', 'market', 'season', 'music')),
  tags text[] not null default '{}',
  area text,
  venue text,
  is_free boolean not null default false,
  is_indoor boolean not null default true,
  -- 按「想去」時收進願望清單的地點；之後那個地點標成去過，就當作「真的去了」加分
  place_id bigint references public.dating_map_places(id) on delete set null,
  via text not null default 'line' check (via in ('line', 'web')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_key, person)
);

create index if not exists dating_map_event_signals_event_idx
  on public.dating_map_event_signals (event_id)
  where event_id is not null;

create index if not exists dating_map_event_signals_place_idx
  on public.dating_map_event_signals (place_id)
  where place_id is not null;

alter table public.dating_map_event_signals enable row level security;

drop policy if exists dating_map_event_signals_read on public.dating_map_event_signals;
create policy dating_map_event_signals_read
  on public.dating_map_event_signals
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_event_signals to anon, authenticated;

-- 4. 記一筆反應（LINE 與網頁共用）。誰按的取 header x-dating-map-who；p_place_id 是同時收進願望清單的地點
create or replace function public.dating_map_event_signal(
  p_event_id bigint,
  p_signal text,
  p_place_id bigint default null,
  p_via text default 'line'
)
returns text
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_ev public.dating_map_events%rowtype;
  v_person text := left(trim(coalesce(public.dating_map_request_actor(), '')), 40);
  v_key text;
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  if p_signal not in ('want', 'skip') then
    raise exception '反應不合法';
  end if;
  if p_via not in ('line', 'web') then
    raise exception '來源不合法';
  end if;
  if v_person = '' then
    v_person := '未知';
  end if;

  select * into v_ev from public.dating_map_events where id = p_event_id;
  if not found then
    raise exception '找不到這個活動，可能已經結束';
  end if;

  v_key := v_ev.source || ':' || v_ev.external_id;

  insert into public.dating_map_event_signals (
    event_id, event_key, person, signal, title, category, tags, area, venue,
    is_free, is_indoor, place_id, via
  )
  values (
    v_ev.id, v_key, v_person, p_signal, v_ev.title, v_ev.category, v_ev.tags, v_ev.area, v_ev.venue,
    v_ev.is_free, v_ev.is_indoor, p_place_id, p_via
  )
  on conflict (event_key, person) do update set
    event_id = excluded.event_id,
    signal = excluded.signal,
    place_id = coalesce(excluded.place_id, public.dating_map_event_signals.place_id),
    via = excluded.via,
    updated_at = now();

  return v_ev.title;
end;
$$;

revoke all on function public.dating_map_event_signal(bigint, text, bigint, text) from public;
grant execute on function public.dating_map_event_signal(bigint, text, bigint, text) to anon, authenticated;

-- 5. 活動喜好分數（security_invoker）：每個特徵 key 的 raw 與 weight
--    訊號：想去 +2、去過（收進的願望地點標成 done）再 +3、沒興趣 -2，依反應時間半衰（約 180 天降到 37%）
--    先驗：既有 dating_map_taste 的地點分類對應到活動分類（museum→exhibition、shop→market、scenery／walk→season、diy→music），乘 0.5
--    weight = raw / (|raw| + 3)，跟 dating_map_taste 同一種收斂方式，但門檻較低，活動反應少也能較快反映
create or replace view public.dating_map_event_taste
with (security_invoker = true)
as
with sig as (
  select
    s.*,
    exp(-greatest(extract(epoch from (now() - s.updated_at)) / 86400.0, 0) / 180.0)::numeric as decay,
    case s.signal when 'want' then 2::numeric else -2::numeric end
      + case when s.signal = 'want' and p.status = 'done' then 3::numeric else 0::numeric end as base
  from public.dating_map_event_signals s
  left join public.dating_map_places p on p.id = s.place_id
),
features as (
  select 'category'::text as kind, category as key, base * decay as delta from sig
  union all
  select 'tag', t, base * decay * 0.7 from sig cross join lateral unnest(tags) as t
  union all
  select 'area', area, base * decay * 0.4 from sig where area is not null
  union all
  select 'venue', venue, base * decay * 0.6 from sig where venue is not null
  union all
  select 'price', case when is_free then 'free' else 'paid' end, base * decay * 0.3 from sig
  union all
  select 'setting', case when is_indoor then 'indoor' else 'outdoor' end, base * decay * 0.3 from sig
),
prior as (
  select 'category'::text as kind, m.event_cat as key, t.raw * 0.5 as delta
  from public.dating_map_taste t
  join (values
    ('museum', 'exhibition'),
    ('shop', 'market'),
    ('scenery', 'season'),
    ('walk', 'season'),
    ('diy', 'music')
  ) as m(place_cat, event_cat) on m.place_cat = t.key
  where t.kind = 'category'
),
agg as (
  select kind, key, sum(delta) as raw, count(*) as n
  from (select * from features union all select kind, key, delta from prior) x
  where key is not null and key <> ''
  group by kind, key
)
select
  kind,
  key,
  round(raw, 3) as raw,
  round(raw / (abs(raw) + 3::numeric), 4) as weight,
  n
from agg
where current_user not in ('anon', 'authenticated')
   or (select public.dating_map_request_authorized());

grant select on public.dating_map_event_taste to anon, authenticated;
