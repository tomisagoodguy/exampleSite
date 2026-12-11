-- 雙北／北北基近期活動（展覽快閃、文創市集、花季限定、音樂演出講座）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 讀取走 RLS（x-dating-map-pass），寫入／刪除一律走驗密碼的 SECURITY DEFINER RPC

create table if not exists public.dating_map_events (
  id bigserial primary key,
  source text not null check (source in ('iculture', 'curated', 'manual')),
  external_id text not null check (char_length(external_id) between 1 and 120),
  title text not null check (char_length(title) between 1 and 160),
  category text not null check (category in ('exhibition', 'market', 'season', 'music')),
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  area text check (area is null or char_length(area) <= 40),
  venue text check (venue is null or char_length(venue) <= 80),
  address text check (address is null or char_length(address) <= 160),
  lat double precision check (lat is null or (lat >= -90 and lat <= 90)),
  lng double precision check (lng is null or (lng >= -180 and lng <= 180)),
  is_indoor boolean not null default true,
  is_free boolean not null default false,
  cost text check (cost is null or char_length(cost) <= 80),
  summary text check (summary is null or char_length(summary) <= 300),
  url text check (url is null or char_length(url) <= 500),
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, external_id)
);

create index if not exists dating_map_events_active_idx
  on public.dating_map_events (end_date, start_date);

create index if not exists dating_map_events_cat_end_idx
  on public.dating_map_events (category, end_date);

alter table public.dating_map_events enable row level security;

drop policy if exists dating_map_events_select on public.dating_map_events;
create policy dating_map_events_select
  on public.dating_map_events
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_events to anon, authenticated;

-- 批次寫入／更新活動（Open Data 同步與每週排程共用）；同時清理同 source 過期超過 7 天的舊資料
create or replace function public.dating_map_upsert_events(
  p_source text,
  p_items jsonb,
  p_today date default (now() at time zone 'Asia/Taipei')::date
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
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  if p_source not in ('iculture', 'curated', 'manual') then
    raise exception '來源不合法';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception '活動清單必須是陣列';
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

    insert into public.dating_map_events (
      source, external_id, title, category, start_date, end_date,
      area, venue, address, lat, lng,
      is_indoor, is_free, cost, summary, url, featured, updated_at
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
      nullif(left(trim(coalesce(v_item->>'summary', '')), 300), ''),
      v_url,
      coalesce((v_item->>'featured')::boolean, p_source = 'curated'),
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
      updated_at = now();

    v_count := v_count + 1;
  end loop;

  delete from public.dating_map_events
  where source = p_source
    and end_date < p_today - 7;

  return v_count;
end;
$$;

-- 網頁手動新增／修改活動
create or replace function public.dating_map_save_event(
  p_id bigint default null,
  p_title text default '',
  p_category text default 'exhibition',
  p_start_date date default null,
  p_end_date date default null,
  p_area text default null,
  p_venue text default null,
  p_address text default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_is_indoor boolean default true,
  p_is_free boolean default false,
  p_cost text default null,
  p_summary text default null,
  p_url text default null,
  p_featured boolean default true
)
returns bigint
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_id bigint;
  v_title text := left(trim(coalesce(p_title, '')), 160);
  v_url text := nullif(left(trim(coalesce(p_url, '')), 500), '');
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  if v_title = '' then
    raise exception '請填寫活動名稱';
  end if;
  if p_category not in ('exhibition', 'market', 'season', 'music') then
    raise exception '活動分類不合法';
  end if;
  if p_start_date is null or p_end_date is null or p_end_date < p_start_date then
    raise exception '活動日期不合法';
  end if;
  if v_url is not null and v_url !~* '^https?://' then
    raise exception '活動網址須以 http:// 或 https:// 開頭';
  end if;
  if (p_lat is not null and (p_lat < -90 or p_lat > 90))
     or (p_lng is not null and (p_lng < -180 or p_lng > 180)) then
    raise exception '座標不合法';
  end if;

  if p_id is null then
    insert into public.dating_map_events (
      source, external_id, title, category, start_date, end_date,
      area, venue, address, lat, lng,
      is_indoor, is_free, cost, summary, url, featured, updated_at
    )
    values (
      'manual',
      'm-' || replace(gen_random_uuid()::text, '-', ''),
      v_title,
      p_category,
      p_start_date,
      p_end_date,
      nullif(left(trim(coalesce(p_area, '')), 40), ''),
      nullif(left(trim(coalesce(p_venue, '')), 80), ''),
      nullif(left(trim(coalesce(p_address, '')), 160), ''),
      p_lat,
      p_lng,
      coalesce(p_is_indoor, true),
      coalesce(p_is_free, false),
      nullif(left(trim(coalesce(p_cost, '')), 80), ''),
      nullif(left(trim(coalesce(p_summary, '')), 300), ''),
      v_url,
      coalesce(p_featured, true),
      now()
    )
    returning id into v_id;
  else
    update public.dating_map_events set
      title = v_title,
      category = p_category,
      start_date = p_start_date,
      end_date = p_end_date,
      area = nullif(left(trim(coalesce(p_area, '')), 40), ''),
      venue = nullif(left(trim(coalesce(p_venue, '')), 80), ''),
      address = nullif(left(trim(coalesce(p_address, '')), 160), ''),
      lat = p_lat,
      lng = p_lng,
      is_indoor = coalesce(p_is_indoor, true),
      is_free = coalesce(p_is_free, false),
      cost = nullif(left(trim(coalesce(p_cost, '')), 80), ''),
      summary = nullif(left(trim(coalesce(p_summary, '')), 300), ''),
      url = v_url,
      featured = coalesce(p_featured, true),
      updated_at = now()
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception '找不到活動';
    end if;
  end if;

  return v_id;
end;
$$;

-- 網頁刪除活動
create or replace function public.dating_map_delete_event(p_id bigint)
returns void
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  delete from public.dating_map_events where id = p_id;
end;
$$;

-- 每日凌晨 04:00（台北時間 ＝ UTC 20:00）自動同步文化部雙北／北北基開放資料
-- 取消排程：select cron.unschedule('line-events-sync');
select cron.schedule(
  'line-events-sync',
  '0 20 * * *',
  $$
  select net.http_post(
    url := 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/events-sync',
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-reminder-key', (select decrypted_secret from vault.decrypted_secrets where name = 'line_reminder_key')
    ),
    timeout_milliseconds := 45000
  );
  $$
);
