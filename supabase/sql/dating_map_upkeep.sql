-- 願望清單歇業與展期檢查＋排程執行紀錄與每日健康檢查
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 讀取走 RLS（x-dating-map-pass），寫入一律走驗密碼的 SECURITY DEFINER RPC

-- ============================================================
-- 1. 願望清單歇業／展期標記（dating_map_places）
-- ============================================================

alter table public.dating_map_places
  add column if not exists stale_reason text
    check (stale_reason is null or stale_reason in ('closed', 'paused', 'ended')),
  add column if not exists stale_checked_at timestamptz;

create index if not exists dating_map_places_stale_check_idx
  on public.dating_map_places (stale_checked_at nulls first, id)
  where status in ('idea', 'proposed', 'confirmed');

-- 設定或清除地點的歇業／展期標記；p_checked 為 null 時保留原本的 stale_checked_at（例如展期標記不耗 Google 額度）
create or replace function public.dating_map_set_stale(
  p_passphrase text,
  p_id bigint,
  p_reason text default null,
  p_checked timestamptz default now()
)
returns public.dating_map_places
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_row public.dating_map_places;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  if v_reason is not null and v_reason not in ('closed', 'paused', 'ended') then
    raise exception '標記原因不合法';
  end if;

  update public.dating_map_places set
    stale_reason = v_reason,
    stale_checked_at = coalesce(p_checked, stale_checked_at),
    updated_at = now()
  where id = p_id
  returning * into v_row;

  if v_row.id is null then
    raise exception '找不到這筆資料';
  end if;

  return v_row;
end;
$$;

-- ============================================================
-- 2. 排程執行紀錄、預期頻率與異常通知去重
-- ============================================================

create table if not exists public.dating_map_job_runs (
  id bigserial primary key,
  job text not null check (char_length(job) between 1 and 60),
  ran_at timestamptz not null default now(),
  ok boolean not null,
  detail text check (detail is null or char_length(detail) <= 500)
);

create index if not exists dating_map_job_runs_job_ran_idx
  on public.dating_map_job_runs (job, ran_at desc, id desc);

alter table public.dating_map_job_runs enable row level security;

drop policy if exists dating_map_job_runs_select on public.dating_map_job_runs;
create policy dating_map_job_runs_select
  on public.dating_map_job_runs
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_job_runs to anon, authenticated;

create table if not exists public.dating_map_job_expectations (
  job text primary key check (char_length(job) between 1 and 60),
  label text not null check (char_length(label) between 1 and 60),
  max_age_hours integer not null check (max_age_hours >= 0),
  enabled boolean not null default true,
  since timestamptz not null default now()
);

alter table public.dating_map_job_expectations enable row level security;

drop policy if exists dating_map_job_expectations_select on public.dating_map_job_expectations;
create policy dating_map_job_expectations_select
  on public.dating_map_job_expectations
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_job_expectations to anon, authenticated;

insert into public.dating_map_job_expectations (job, label, max_age_hours, enabled)
values
  ('line-reminder-morning', '早上提醒', 26, true),
  ('line-events-sync', '活動同步', 26, true),
  ('line-outing-feedback', '週一回饋', 192, false),
  ('weekly-outing', '每週去哪玩', 192, true),
  ('personal-spend', '個人卡月報', 840, true),
  ('bank-statements', '銀行對帳單', 840, true)
on conflict (job) do nothing;

create table if not exists public.dating_map_job_alerts (
  id bigserial primary key,
  job text not null check (char_length(job) between 1 and 60),
  status text not null check (status in ('failed', 'missing')),
  alerted_at timestamptz not null default now()
);

create index if not exists dating_map_job_alerts_job_status_idx
  on public.dating_map_job_alerts (job, status, alerted_at desc);

alter table public.dating_map_job_alerts enable row level security;

drop policy if exists dating_map_job_alerts_select on public.dating_map_job_alerts;
create policy dating_map_job_alerts_select
  on public.dating_map_job_alerts
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_job_alerts to anon, authenticated;

-- webhook 路由寫入排程執行紀錄；雲端排程用 Supabase 連接器直接 INSERT
create or replace function public.dating_map_job_report(
  p_passphrase text,
  p_job text,
  p_ok boolean,
  p_detail text default null
)
returns bigint
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_job text := left(trim(coalesce(p_job, '')), 60);
  v_detail text := nullif(left(trim(coalesce(p_detail, '')), 500), '');
  v_id bigint;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  if v_job = '' then
    raise exception '排程名稱不可為空';
  end if;

  if p_ok is null then
    raise exception '執行結果不可為空';
  end if;

  insert into public.dating_map_job_runs (job, ok, detail)
  values (v_job, p_ok, v_detail)
  returning id into v_id;

  return v_id;
end;
$$;

-- /health-check 推播成功後批次寫入通知紀錄（供 72 小時去重）
create or replace function public.dating_map_job_record_alerts(
  p_passphrase text,
  p_items jsonb
)
returns integer
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_item jsonb;
  v_job text;
  v_status text;
  v_count integer := 0;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception '通知清單必須是陣列';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_job := left(trim(coalesce(v_item->>'job', '')), 60);
    v_status := trim(coalesce(v_item->>'status', ''));
    if v_job = '' or v_status not in ('failed', 'missing') then
      raise exception '通知項目不合法';
    end if;

    insert into public.dating_map_job_alerts (job, status)
    values (v_job, v_status);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- 每日健康檢查判斷：回傳每個啟用中排程的狀態（failed / missing / ok）與最新 detail
create or replace function public.dating_map_job_health(
  p_passphrase text,
  p_now timestamptz default now()
)
returns table(job text, label text, status text, detail text)
language plpgsql
stable
security definer
set search_path to 'public', 'extensions'
as $$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  return query
    select
      e.job,
      e.label,
      case
        when r.id is not null and not r.ok then 'failed'
        when (r.id is null or r.ran_at < p_now - make_interval(hours => e.max_age_hours))
             and (p_now - e.since) > make_interval(hours => e.max_age_hours)
          then 'missing'
        else 'ok'
      end as status,
      r.detail
    from public.dating_map_job_expectations e
    left join lateral (
      select jr.id, jr.ran_at, jr.ok, jr.detail
      from public.dating_map_job_runs jr
      where jr.job = e.job
      order by jr.ran_at desc, jr.id desc
      limit 1
    ) r on true
    where e.enabled
    order by e.job;
end;
$$;

-- ============================================================
-- 3. pg_cron 排程
-- ============================================================
-- 停用指令：
--   select cron.unschedule('line-places-freshness'), cron.unschedule('line-health-check');

-- 每週三 03:00（台北時間 ＝ UTC 週二 19:00）檢查願望清單展期與最多 15 筆商家營業狀態
select cron.schedule(
  'line-places-freshness',
  '0 19 * * 2',
  $$
  select net.http_post(
    url := 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/freshness',
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-reminder-key', (select decrypted_secret from vault.decrypted_secrets where name = 'line_reminder_key')
    ),
    timeout_milliseconds := 55000
  );
  $$
);

-- 每日 09:30（台北時間 ＝ UTC 01:30）檢查排程健康狀態，異常時 LINE 通知主人
select cron.schedule(
  'line-health-check',
  '30 1 * * *',
  $$
  select net.http_post(
    url := 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/health-check',
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-reminder-key', (select decrypted_secret from vault.decrypted_secrets where name = 'line_reminder_key')
    ),
    timeout_milliseconds := 45000
  );
  $$
);
