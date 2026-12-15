-- 💧 喝水提醒：每天台北 10–22 點整點，LINE bot 推一句喝水的話＋一張 LINE 官方會動貼圖（change: water-reminder）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 順序：整份執行本檔（不含最後的排程）→ 部署 line-webhook → dryRun 確認卡片與 LINE 剩餘則數 → 設定收件人 → 執行最後一段建立 pg_cron
-- 設定存在 dating_map_settings.water_reminder：{ "recipients": ["小黃"], "hours": [10,11,...,22], "reserve": 40 }
--   recipients：要收提醒的人（LINE_USER_MAP 裡的名字）；沒設或空陣列就誰都不推
--   hours：台北幾點推（0–23），沒設就 10–22 每小時
--   reserve：LINE 本月剩餘則數低於這個數就先不推喝水，留給每日推薦、雨天提醒等（沒設 40）
-- 網頁和 LINE 用同一份設定與紀錄：LINE 打「停止喝水提醒／開啟喝水提醒」、按「💧 喝了」，網頁 💧 喝水 視窗開關與「我喝了」都走下面的函式

-- 1. 紀錄：sent 推過（同一人同一天同一小時只會有一筆，補跑不重推）、drank 按了喝了、snooze 今天先停
create table if not exists public.dating_map_water_log (
  id bigint generated always as identity primary key,
  person text not null check (char_length(trim(person)) between 1 and 40),
  day date not null,
  hour smallint check (hour is null or hour between 0 and 23),
  kind text not null check (kind in ('sent', 'drank', 'snooze')),
  created_at timestamptz not null default now()
);

create unique index if not exists dating_map_water_log_sent_uniq
  on public.dating_map_water_log (person, day, hour) where kind = 'sent';
create unique index if not exists dating_map_water_log_snooze_uniq
  on public.dating_map_water_log (person, day) where kind = 'snooze';
create index if not exists dating_map_water_log_day_idx
  on public.dating_map_water_log (day, person);

alter table public.dating_map_water_log enable row level security;
drop policy if exists dating_map_water_log_read on public.dating_map_water_log;
create policy dating_map_water_log_read on public.dating_map_water_log
  for select to anon, authenticated using ((select public.dating_map_request_authorized()));
grant select on public.dating_map_water_log to anon, authenticated;

-- 2. 推之前先佔位：回傳新紀錄 id；這小時推過、今天按過先停、或沒開提醒都回 0（不推）
create or replace function public.dating_map_water_claim(
  p_passphrase text,
  p_person text,
  p_day date,
  p_hour integer
)
returns bigint
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_id bigint;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if char_length(v_person) not between 1 and 40 then
    raise exception '收件人不合法';
  end if;
  if p_day is null or p_hour is null or p_hour not between 0 and 23 then
    raise exception '日期或時間不合法';
  end if;
  if exists (
    select 1 from public.dating_map_water_log
    where person = v_person and day = p_day and kind = 'snooze'
  ) then
    return 0;
  end if;

  insert into public.dating_map_water_log (person, day, hour, kind)
  values (v_person, p_day, p_hour, 'sent')
  on conflict do nothing
  returning id into v_id;

  return coalesce(v_id, 0);
end;
$$;

revoke all on function public.dating_map_water_claim(text, text, date, integer) from public;
grant execute on function public.dating_map_water_claim(text, text, date, integer) to anon, authenticated;

-- 3. 推播送不出去時收回剛佔的位（只限 30 分鐘內的 sent），補跑才會再推
create or replace function public.dating_map_water_discard(p_passphrase text, p_id bigint)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_n integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  delete from public.dating_map_water_log
  where id = p_id and kind = 'sent' and created_at > now() - interval '30 minutes';
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$$;

revoke all on function public.dating_map_water_discard(text, bigint) from public;
grant execute on function public.dating_map_water_discard(text, bigint) to anon, authenticated;

-- 4. 「喝了」或「今天先停」：drank 每人每天最多記 30 次；snooze 一天一次。回傳今天喝了幾次
create or replace function public.dating_map_water_mark(
  p_passphrase text,
  p_person text,
  p_day date,
  p_kind text
)
returns integer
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
    raise exception '名字不合法';
  end if;
  if p_day is null or p_day not between current_date - 1 and current_date + 1 then
    raise exception '日期不合法';
  end if;
  if p_kind is null or p_kind not in ('drank', 'snooze') then
    raise exception '種類不合法';
  end if;

  select count(*) into v_count
  from public.dating_map_water_log
  where person = v_person and day = p_day and kind = 'drank';

  if p_kind = 'drank' and v_count < 30 then
    insert into public.dating_map_water_log (person, day, kind) values (v_person, p_day, 'drank');
    v_count := v_count + 1;
  elsif p_kind = 'snooze' then
    insert into public.dating_map_water_log (person, day, kind)
    values (v_person, p_day, 'snooze')
    on conflict do nothing;
  end if;

  return v_count;
end;
$$;

revoke all on function public.dating_map_water_mark(text, text, date, text) from public;
grant execute on function public.dating_map_water_mark(text, text, date, text) to anon, authenticated;

-- 5. 開關某個人的提醒：改 water_reminder.recipients，其他欄位不動；回傳新的設定
create or replace function public.dating_map_water_set(
  p_passphrase text,
  p_person text,
  p_on boolean
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_value jsonb;
  v_list jsonb;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if v_person not in ('阿康', '小黃') then
    raise exception '名字不合法';
  end if;
  if p_on is null then
    raise exception '缺少開或關';
  end if;

  select value into v_value from public.dating_map_settings where key = 'water_reminder' for update;
  if v_value is null or jsonb_typeof(v_value) <> 'object' then
    v_value := '{}'::jsonb;
  end if;
  v_list := case when jsonb_typeof(v_value -> 'recipients') = 'array' then v_value -> 'recipients' else '[]'::jsonb end;
  v_list := coalesce(
    (select jsonb_agg(e) from jsonb_array_elements(v_list) e where e <> to_jsonb(v_person)),
    '[]'::jsonb
  );
  if p_on then
    v_list := v_list || to_jsonb(v_person);
  end if;
  v_value := jsonb_set(v_value, '{recipients}', v_list, true);

  insert into public.dating_map_settings (key, value) values ('water_reminder', v_value)
  on conflict (key) do update set value = excluded.value;

  return v_value;
end;
$$;

revoke all on function public.dating_map_water_set(text, text, boolean) from public;
grant execute on function public.dating_map_water_set(text, text, boolean) to anon, authenticated;

-- 6. 健檢：超過 26 小時沒跑（22 點到隔天 10 點中間本來就不跑）才算漏掉
insert into public.dating_map_job_expectations (job, label, max_age_hours, enabled)
values ('line-water-remind', '喝水提醒', 26, true)
on conflict (job) do nothing;

-- 7. 排程（⚠️ 部署 line-webhook、dryRun 正常、使用者說好之後才執行）：台北 10–22 點每小時整點（UTC 2–14 點）
--    先設收件人（只推寶寶）：
--    select public.dating_map_water_set('<密碼>', '小黃', true);
--    函式自己看 hours 決定這小時推不推，所以改頻率只要改設定，不必改排程。
--
-- select cron.schedule('line-water-remind', '0 2-14 * * *', $cron$
--   select net.http_post(
--     url := 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/water-remind',
--     body := '{}'::jsonb,
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-reminder-key', (select decrypted_secret from vault.decrypted_secrets where name = 'line_reminder_key')
--     ),
--     timeout_milliseconds := 30000
--   );
-- $cron$);
