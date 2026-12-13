-- ☔ 雨天 B 計畫自動備好（change: rain-plan-b）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 前一晚 20:30 由 pg_cron 呼叫 line-webhook/rain-check：明天排好的出遊會下雨又戶外為主，就推室內的 B 計畫
-- 讀取走 RLS（x-dating-map-pass），寫入一律走驗密碼的 SECURITY DEFINER RPC
-- ⚠️ 整個檔案（含第 5 節 pg_cron）等使用者說好之後才套用

-- 1. 推播紀錄：同一天、同一個計畫、同一個人只推一次（補跑與手動重打都靠它去重）
--    plan_key：day＝行程裡那天定案的地點；g:<懶人包 id>＝每週推薦／去哪玩推過的懶人包
create table if not exists public.dating_map_rain_checks (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  target_date date not null,
  plan_key text not null check (char_length(plan_key) between 1 and 40),
  person text not null check (char_length(trim(person)) between 1 and 40),
  rain_chance integer check (rain_chance is null or rain_chance between 0 and 100),
  b_guide_id bigint references public.dating_map_guides(id) on delete set null,
  unique (target_date, plan_key, person)
);

alter table public.dating_map_rain_checks enable row level security;

drop policy if exists dating_map_rain_checks_read on public.dating_map_rain_checks;
create policy dating_map_rain_checks_read
  on public.dating_map_rain_checks
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_rain_checks to anon, authenticated;

-- 2. 推播成功後記一筆；已經有就不動，回傳這次有沒有新增
create or replace function public.dating_map_rain_check_record(
  p_passphrase text,
  p_target_date date,
  p_plan_key text,
  p_person text,
  p_rain_chance integer default null,
  p_b_guide_id bigint default null
)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_key text := trim(coalesce(p_plan_key, ''));
  v_count integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_target_date is null then
    raise exception '缺少日期';
  end if;
  if char_length(v_key) not between 1 and 40 then
    raise exception '計畫代號不合法';
  end if;
  if char_length(v_person) not between 1 and 40 then
    raise exception '收件人不合法';
  end if;

  insert into public.dating_map_rain_checks (target_date, plan_key, person, rain_chance, b_guide_id)
  values (
    p_target_date,
    v_key,
    v_person,
    case when p_rain_chance between 0 and 100 then p_rain_chance end,
    case when exists (select 1 from public.dating_map_guides where id = p_b_guide_id) then p_b_guide_id end
  )
  on conflict (target_date, plan_key, person) do nothing;

  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;

revoke all on function public.dating_map_rain_check_record(text, date, text, text, integer, bigint) from public;
grant execute on function public.dating_map_rain_check_record(text, date, text, text, integer, bigint) to anon, authenticated;

-- 3. 推播收件人（名字陣列，要跟 LINE_USER_MAP 的名字一樣）；沒有這筆時 webhook 也只推阿康
--    兩個人都要收：update public.dating_map_settings set value = '["阿康","小黃"]'::jsonb, updated_at = now() where key = 'rain_check_recipients';
insert into public.dating_map_settings (key, value)
values ('rain_check_recipients', '["阿康"]'::jsonb)
on conflict (key) do nothing;

-- 4. 排程健康檢查：每天都會寫一筆 job run（沒排出遊也寫），超過 26 小時沒跑就通知
insert into public.dating_map_job_expectations (job, label, max_age_hours, enabled)
values ('line-rain-check', '雨天 B 計畫', 26, true)
on conflict (job) do nothing;

-- 5. pg_cron（⚠️ 使用者說好之後才套用）
--    每天 20:30 台北（UTC 12:30）檢查明天；21:30 台北（UTC 13:30）帶 retry 再呼叫一次，
--    今晚第一次成功（推出去或不用推）就直接結束，只有第一次失敗（例如 LINE 用量用完）才補推，已推過的計畫不重推
-- 取消排程：select cron.unschedule('line-rain-check'), cron.unschedule('line-rain-check-retry');
do $$
begin
  if exists (select 1 from cron.job where jobname = 'line-rain-check') then
    perform cron.unschedule('line-rain-check');
  end if;
  if exists (select 1 from cron.job where jobname = 'line-rain-check-retry') then
    perform cron.unschedule('line-rain-check-retry');
  end if;
end $$;

select cron.schedule(
  'line-rain-check',
  '30 12 * * *',
  $$
  select net.http_post(
    url := 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/rain-check',
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-reminder-key', (select decrypted_secret from vault.decrypted_secrets where name = 'line_reminder_key')
    ),
    timeout_milliseconds := 55000
  );
  $$
);

select cron.schedule(
  'line-rain-check-retry',
  '30 13 * * *',
  $$
  select net.http_post(
    url := 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/rain-check',
    body := '{"retry":true}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-reminder-key', (select decrypted_secret from vault.decrypted_secrets where name = 'line_reminder_key')
    ),
    timeout_milliseconds := 55000
  );
  $$
);
