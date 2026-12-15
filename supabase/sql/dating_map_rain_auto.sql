-- ☔ 下雨早上自動換室內版（change: night-check-vote）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 出遊當天早上 07:30（台北）由 pg_cron 呼叫 line-webhook/rain-morning：
--   今天排好的出遊會下雨又戶外為主、9–18 點找不到 2 小時以上的雨停空檔，就直接換成雨天 B 計畫（同 rain.ts swapToPlanB），
--   推給 rain_auto_recipients，卡片上有「↩️ 換回原計畫」；有雨停空檔或前一晚按過「☀️ 照原計畫」的不自動換，只推 B 計畫讓你們自己選
-- 每次換成 B 計畫（自動、LINE 按鈕、網頁按鈕）都記一筆換了什麼，換回原計畫靠這筆，LINE 與網頁共用
-- 讀取走 RLS（x-dating-map-pass），寫入一律走驗密碼的 SECURITY DEFINER RPC
-- 前置：dating_map_rain_check.sql
-- 順序：整份執行本檔 → 部署 line-webhook → 最後才建第 5 節的 cron（檔尾註解）

-- 1. 換 B 計畫的紀錄
--    added：B 計畫排進那天的地點與它們原本的狀態（idea／proposed）
--    reset：原本那天、被退回願望清單的戶外站與原本的順序
create table if not exists public.dating_map_rain_swaps (
  id bigint generated always as identity primary key,
  target_date date not null,
  plan_key text not null check (char_length(plan_key) between 1 and 40),
  plan_title text check (plan_title is null or char_length(plan_title) between 1 and 200),
  b_guide_id bigint references public.dating_map_guides(id) on delete set null,
  b_title text check (b_title is null or char_length(b_title) between 1 and 200),
  added jsonb not null default '[]'::jsonb check (jsonb_typeof(added) = 'array'),
  reset jsonb not null default '[]'::jsonb check (jsonb_typeof(reset) = 'array'),
  how text not null check (how in ('auto', 'line', 'web')),
  rain_chance integer check (rain_chance is null or rain_chance between 0 and 100),
  swapped_by text check (swapped_by is null or char_length(trim(swapped_by)) between 1 and 40),
  swapped_at timestamptz not null default now(),
  undone_at timestamptz,
  undone_by text check (undone_by is null or char_length(trim(undone_by)) between 1 and 40)
);
create index if not exists dating_map_rain_swaps_date on public.dating_map_rain_swaps (target_date);

alter table public.dating_map_rain_swaps enable row level security;

drop policy if exists dating_map_rain_swaps_read on public.dating_map_rain_swaps;
create policy dating_map_rain_swaps_read
  on public.dating_map_rain_swaps
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_rain_swaps to anon, authenticated;

drop trigger if exists dating_map_rain_swaps_touch_sync on public.dating_map_rain_swaps;
create trigger dating_map_rain_swaps_touch_sync
  after insert or update or delete on public.dating_map_rain_swaps
  for each statement execute function public.dating_map_touch_sync();

-- 「☀️ 照原計畫」也記下來：早上自動換的時候尊重前一晚的選擇（kept_by 有值＝不自動換）
create table if not exists public.dating_map_rain_keeps (
  target_date date not null,
  plan_key text not null check (char_length(plan_key) between 1 and 40),
  kept_by text not null check (char_length(trim(kept_by)) between 1 and 40),
  kept_at timestamptz not null default now(),
  primary key (target_date, plan_key)
);

alter table public.dating_map_rain_keeps enable row level security;

drop policy if exists dating_map_rain_keeps_read on public.dating_map_rain_keeps;
create policy dating_map_rain_keeps_read
  on public.dating_map_rain_keeps
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_rain_keeps to anon, authenticated;

drop trigger if exists dating_map_rain_keeps_touch_sync on public.dating_map_rain_keeps;
create trigger dating_map_rain_keeps_touch_sync
  after insert or update or delete on public.dating_map_rain_keeps
  for each statement execute function public.dating_map_touch_sync();

insert into public.dating_map_settings (key, value) values ('rain_auto_recipients', '["阿康","小黃"]'::jsonb) on conflict (key) do nothing;

-- 2. 記一筆換 B 計畫；回傳紀錄 id
create or replace function public.dating_map_rain_swap_record(
  p_passphrase text,
  p_target_date date,
  p_plan_key text,
  p_plan_title text,
  p_b_guide_id bigint,
  p_b_title text,
  p_added jsonb,
  p_reset jsonb,
  p_how text,
  p_rain_chance integer default null,
  p_by text default null
)
returns bigint
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_id bigint;
  v_item jsonb;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_target_date is null or char_length(trim(coalesce(p_plan_key, ''))) not between 1 and 40 then
    raise exception '日期或計畫代號不合法';
  end if;
  if jsonb_typeof(coalesce(p_added, '[]')) <> 'array' or jsonb_typeof(coalesce(p_reset, '[]')) <> 'array'
     or jsonb_array_length(coalesce(p_added, '[]')) > 30 or jsonb_array_length(coalesce(p_reset, '[]')) > 30 then
    raise exception '換了哪些地點的格式不對';
  end if;
  for v_item in select * from jsonb_array_elements(coalesce(p_added, '[]')) loop
    if jsonb_typeof(v_item -> 'id') <> 'number' or coalesce(v_item ->> 'status', '') not in ('idea', 'proposed') then
      raise exception '換了哪些地點的格式不對';
    end if;
  end loop;
  for v_item in select * from jsonb_array_elements(coalesce(p_reset, '[]')) loop
    if jsonb_typeof(v_item -> 'id') <> 'number' then
      raise exception '換了哪些地點的格式不對';
    end if;
  end loop;

  insert into dating_map_rain_swaps (target_date, plan_key, plan_title, b_guide_id, b_title, added, reset, how, rain_chance, swapped_by)
  values (
    p_target_date,
    trim(p_plan_key),
    nullif(left(trim(coalesce(p_plan_title, '')), 200), ''),
    case when exists (select 1 from dating_map_guides where id = p_b_guide_id) then p_b_guide_id end,
    nullif(left(trim(coalesce(p_b_title, '')), 200), ''),
    coalesce(p_added, '[]'),
    coalesce(p_reset, '[]'),
    p_how,
    case when p_rain_chance between 0 and 100 then p_rain_chance end,
    nullif(left(trim(coalesce(p_by, '')), 40), '')
  )
  returning id into v_id;
  -- 換成 B 計畫＝不再「照原計畫」
  delete from dating_map_rain_keeps where target_date = p_target_date and plan_key = trim(p_plan_key);
  return v_id;
end;
$$;
revoke all on function public.dating_map_rain_swap_record(text, date, text, text, bigint, text, jsonb, jsonb, text, integer, text) from public;
grant execute on function public.dating_map_rain_swap_record(text, date, text, text, bigint, text, jsonb, jsonb, text, integer, text) to anon, authenticated;

-- 3. 換回原計畫：只動「還停在換完那樣」的地點，之後你們自己改過的不碰
--    B 計畫排進來的：還在那天定案的退回原本的狀態（願望清單／想做清單）
--    原本被退回的戶外站：還在願望清單、沒排到別天的，排回那天原本的順序
create or replace function public.dating_map_rain_swap_undo(
  p_passphrase text,
  p_swap_id bigint,
  p_by text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_swap dating_map_rain_swaps%rowtype;
  v_removed integer := 0;
  v_back integer := 0;
  v_count integer;
  v_item jsonb;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  select * into v_swap from dating_map_rain_swaps where id = p_swap_id for update;
  if v_swap.id is null then
    raise exception '找不到這次換 B 計畫的紀錄';
  end if;
  if v_swap.undone_at is not null then
    return jsonb_build_object('ok', true, 'already', true, 'removed', 0, 'back', 0, 'date', v_swap.target_date, 'plan_title', v_swap.plan_title, 'b_title', v_swap.b_title);
  end if;
  if v_swap.target_date < (now() at time zone 'Asia/Taipei')::date then
    raise exception '日期已經過了';
  end if;

  for v_item in select * from jsonb_array_elements(v_swap.added) loop
    update dating_map_places set
      status = v_item ->> 'status',
      visit_date = null,
      sort_order = null,
      updated_at = now()
    where id = (v_item ->> 'id')::bigint and status = 'confirmed' and visit_date = v_swap.target_date;
    get diagnostics v_count = row_count;
    v_removed := v_removed + v_count;
  end loop;

  for v_item in select * from jsonb_array_elements(v_swap.reset) loop
    update dating_map_places set
      status = 'confirmed',
      visit_date = v_swap.target_date,
      sort_order = case when jsonb_typeof(v_item -> 'sort_order') = 'number' then (v_item ->> 'sort_order')::integer else sort_order end,
      updated_at = now()
    where id = (v_item ->> 'id')::bigint and status = 'idea' and visit_date is null;
    get diagnostics v_count = row_count;
    v_back := v_back + v_count;
  end loop;

  update dating_map_rain_swaps set undone_at = now(), undone_by = nullif(left(trim(coalesce(p_by, '')), 40), '') where id = v_swap.id;
  -- 換回來＝照原計畫，當天早上不會再自動換
  insert into dating_map_rain_keeps (target_date, plan_key, kept_by)
  values (v_swap.target_date, v_swap.plan_key, coalesce(nullif(left(trim(coalesce(p_by, '')), 40), ''), '換回原計畫'))
  on conflict (target_date, plan_key) do update set kept_by = excluded.kept_by, kept_at = now();

  return jsonb_build_object('ok', true, 'already', false, 'removed', v_removed, 'back', v_back, 'date', v_swap.target_date, 'plan_title', v_swap.plan_title, 'b_title', v_swap.b_title);
end;
$$;
revoke all on function public.dating_map_rain_swap_undo(text, bigint, text) from public;
grant execute on function public.dating_map_rain_swap_undo(text, bigint, text) to anon, authenticated;

-- 4. 按「☀️ 照原計畫」：記下來（同一天同一個計畫只留最新一筆）
create or replace function public.dating_map_rain_keep(
  p_passphrase text,
  p_target_date date,
  p_plan_key text,
  p_by text
)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_target_date is null or char_length(trim(coalesce(p_plan_key, ''))) not between 1 and 40
     or char_length(trim(coalesce(p_by, ''))) not between 1 and 40 then
    raise exception '資料不合法';
  end if;
  insert into dating_map_rain_keeps (target_date, plan_key, kept_by)
  values (p_target_date, trim(p_plan_key), trim(p_by))
  on conflict (target_date, plan_key) do update set kept_by = excluded.kept_by, kept_at = now();
  delete from dating_map_rain_keeps where target_date < current_date - 30;
  return true;
end;
$$;
revoke all on function public.dating_map_rain_keep(text, date, text, text) from public;
grant execute on function public.dating_map_rain_keep(text, date, text, text) to anon, authenticated;

-- 5. 排程（部署 line-webhook 之後才執行）：每天 07:30（台北）看今天，08:15 補跑一次（第一次成功就直接結束）
-- select cron.schedule('line-rain-morning', '30 23 * * *', $cron$
--   select net.http_post(
--     url := 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/rain-morning',
--     headers := jsonb_build_object('Content-Type', 'application/json', 'x-reminder-key',
--       (select decrypted_secret from vault.decrypted_secrets where name = 'line_reminder_key')),
--     body := '{}'::jsonb,
--     timeout_milliseconds := 55000
--   );
-- $cron$);
-- select cron.schedule('line-rain-morning-retry', '15 0 * * *', $cron$
--   select net.http_post(
--     url := 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/rain-morning',
--     headers := jsonb_build_object('Content-Type', 'application/json', 'x-reminder-key',
--       (select decrypted_secret from vault.decrypted_secrets where name = 'line_reminder_key')),
--     body := '{"retry":true}'::jsonb,
--     timeout_milliseconds := 55000
--   );
-- $cron$);
-- 停用：select cron.unschedule('line-rain-morning'), cron.unschedule('line-rain-morning-retry');
