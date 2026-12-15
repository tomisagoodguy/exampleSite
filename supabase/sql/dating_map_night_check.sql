-- 🌙 出發前一晚檢查（change: night-check-vote）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 每天 20:00 由 pg_cron 呼叫 line-webhook/night-check：明天有排出遊才檢查，逐站查公休、路上名單美食有沒有開、天氣、要不要先訂位，
-- 結果存進 dating_map_night_checks，LINE 推播與網頁 🧭 行程的「🌙 出發前檢查」讀同一份（網頁按「重新檢查」也走同一支 line-webhook）
-- 讀取走 RLS（x-dating-map-pass），寫入一律走驗密碼的 SECURITY DEFINER RPC
-- 順序：整份執行本檔 → 部署 line-webhook → 最後才建第 5 節的 cron（檔尾註解）

-- 1. 檢查結果：一天、一個計畫一列（plan_key 同雨天 B 計畫：day＝行程裡那天定案的地點；g:<懶人包 id>＝推過、選過的懶人包）
create table if not exists public.dating_map_night_checks (
  target_date date not null,
  plan_key text not null check (char_length(plan_key) between 1 and 40),
  title text not null check (char_length(title) between 1 and 200),
  result jsonb not null,
  checked_at timestamptz not null default now(),
  checked_by text check (checked_by is null or char_length(trim(checked_by)) between 1 and 40),
  pushed_to text[] not null default '{}',
  primary key (target_date, plan_key)
);

alter table public.dating_map_night_checks enable row level security;

drop policy if exists dating_map_night_checks_read on public.dating_map_night_checks;
create policy dating_map_night_checks_read
  on public.dating_map_night_checks
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_night_checks to anon, authenticated;

-- 網頁靠 dating_map_sync 知道要重讀
drop trigger if exists dating_map_night_checks_touch_sync on public.dating_map_night_checks;
create trigger dating_map_night_checks_touch_sync
  after insert or update or delete on public.dating_map_night_checks
  for each statement execute function public.dating_map_touch_sync();

-- 2. 存一次檢查：那天的計畫整組換掉（同一個計畫保留已推過的人），順手刪 30 天前的
--    p_plans：[{ "key": "day", "title": "…", "result": {…} }, …]；空陣列＝那天沒排出遊，清掉舊的
create or replace function public.dating_map_night_check_save(
  p_passphrase text,
  p_target_date date,
  p_plans jsonb,
  p_by text default null
)
returns integer
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_by text := nullif(trim(coalesce(p_by, '')), '');
  v_keys text[];
  v_count integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_target_date is null then
    raise exception '缺少日期';
  end if;
  if p_plans is null or jsonb_typeof(p_plans) <> 'array' or jsonb_array_length(p_plans) > 20 then
    raise exception '檢查結果格式不對';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_plans) e
    where jsonb_typeof(e -> 'result') <> 'object'
      or char_length(coalesce(e ->> 'key', '')) not between 1 and 40
      or char_length(coalesce(e ->> 'title', '')) not between 1 and 200
  ) then
    raise exception '檢查結果格式不對';
  end if;
  if v_by is not null and char_length(v_by) > 40 then
    raise exception '檢查的人不合法';
  end if;

  select coalesce(array_agg(e ->> 'key'), '{}') into v_keys from jsonb_array_elements(p_plans) e;

  delete from public.dating_map_night_checks
  where (target_date = p_target_date and not (plan_key = any (v_keys)))
     or target_date < current_date - 30;

  insert into public.dating_map_night_checks (target_date, plan_key, title, result, checked_at, checked_by)
  select p_target_date, e ->> 'key', e ->> 'title', e -> 'result', now(), v_by
  from jsonb_array_elements(p_plans) e
  on conflict (target_date, plan_key) do update
    set title = excluded.title,
        result = excluded.result,
        checked_at = excluded.checked_at,
        checked_by = excluded.checked_by;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.dating_map_night_check_save(text, date, jsonb, text) from public;
grant execute on function public.dating_map_night_check_save(text, date, jsonb, text) to anon, authenticated;

-- 3. 推播成功後記下推給誰了；回傳這次是不是新加的（補跑與手動重打都靠它去重）
create or replace function public.dating_map_night_check_pushed(
  p_passphrase text,
  p_target_date date,
  p_plan_key text,
  p_person text
)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_count integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if char_length(v_person) not between 1 and 40 then
    raise exception '收件人不合法';
  end if;
  update public.dating_map_night_checks
  set pushed_to = array_append(pushed_to, v_person)
  where target_date = p_target_date and plan_key = p_plan_key and not (v_person = any (pushed_to));
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;
revoke all on function public.dating_map_night_check_pushed(text, date, text, text) from public;
grant execute on function public.dating_map_night_check_pushed(text, date, text, text) to anon, authenticated;

-- 4. 收件人：兩個人都收（明天有排出遊的晚上各一則）
insert into public.dating_map_settings (key, value)
values ('night_check_recipients', '["阿康","小黃"]'::jsonb)
on conflict (key) do nothing;

-- 5. 排程（部署 line-webhook 之後才執行）：每天 20:00（台北）呼叫，明天沒排出遊就什麼都不推；
--    21:00 帶 retry 補跑，今晚第一次成功就直接結束
-- select cron.schedule('line-night-check', '0 12 * * *', $cron$
--   select net.http_post(
--     url := 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/night-check',
--     headers := jsonb_build_object('Content-Type', 'application/json', 'x-reminder-key',
--       (select decrypted_secret from vault.decrypted_secrets where name = 'line_reminder_key')),
--     body := '{}'::jsonb,
--     timeout_milliseconds := 55000
--   );
-- $cron$);
-- select cron.schedule('line-night-check-retry', '0 13 * * *', $cron$
--   select net.http_post(
--     url := 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/night-check',
--     headers := jsonb_build_object('Content-Type', 'application/json', 'x-reminder-key',
--       (select decrypted_secret from vault.decrypted_secrets where name = 'line_reminder_key')),
--     body := '{"retry":true}'::jsonb,
--     timeout_milliseconds := 55000
--   );
-- $cron$);
-- 停用：select cron.unschedule('line-night-check'), cron.unschedule('line-night-check-retry');
