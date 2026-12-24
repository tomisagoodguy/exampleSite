-- 📈 破關地圖真實使用者速度紀錄（change: adventure-map-vitals）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 解鎖後量的 LCP／INP／CLS／FCP／TTFB 與自訂指標（先畫出手機存的資料、網路資料畫好），離開頁面時由前端一次送來
-- 讀取走 RLS（x-dating-map-pass），寫入只走驗密碼的 SECURITY DEFINER RPC；寫的人由 x-dating-map-who 取（dating_map_request_actor）
-- 刻意不接 dating_map_touch_sync：每次離開頁面都會寫，接了會讓另一個人開著的頁面重讀全部資料
-- 只有 create，沒有 DROP；要拿掉請手動 drop view、function、table

-- 1. 紀錄：一次進站（page_id）每種指標一列
create table if not exists public.dating_map_vitals (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  page_id uuid not null,
  metric text not null check (metric in ('LCP', 'INP', 'CLS', 'FCP', 'TTFB', 'adv_cached_render', 'adv_fresh_render')),
  value double precision not null check (value >= 0 and value <= case when metric = 'CLS' then 10 else 120000 end),
  rating text check (rating is null or rating in ('good', 'needs-improvement', 'poor')),
  device text not null check (device in ('mobile', 'desktop')),
  conn text check (conn is null or char_length(conn) <= 16),
  version text check (version is null or char_length(version) <= 40),
  note text check (note is null or char_length(note) <= 20),
  who text check (who is null or char_length(who) <= 40)
);

create index if not exists dating_map_vitals_created_at_idx on public.dating_map_vitals (created_at);

-- 一次進站每種指標只留一列；離開頁面好幾次時，RPC 用最新值更新
create unique index if not exists dating_map_vitals_page_metric_idx
  on public.dating_map_vitals (page_id, metric);

alter table public.dating_map_vitals enable row level security;

-- 沒有就建（不用 drop policy，整個檔案都不含 DROP，可以重跑）
do $do$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'dating_map_vitals' and policyname = 'dating_map_vitals_read'
  ) then
    create policy dating_map_vitals_read
      on public.dating_map_vitals
      for select
      to anon, authenticated
      using ((select public.dating_map_request_authorized()));
  end if;
end;
$do$;

grant select on public.dating_map_vitals to anon, authenticated;

-- 2. 寫入：整批檢查，任何一筆不合格整次拒絕；回傳寫入筆數；順便刪掉 180 天前的紀錄
create or replace function public.dating_map_log_vitals(p_passphrase text, p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $fn$
declare
  v_row jsonb;
  v_metric text;
  v_value double precision;
  v_device text;
  v_rating text;
  v_who text := public.dating_map_request_actor();
  v_count integer := 0;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'p_rows 要是陣列';
  end if;
  if jsonb_array_length(p_rows) > 20 then
    raise exception '一次最多 20 筆';
  end if;

  for v_row in select value from jsonb_array_elements(p_rows) loop
    v_metric := v_row ->> 'metric';
    v_device := v_row ->> 'device';
    v_rating := nullif(v_row ->> 'rating', '');
    if v_metric is null or v_metric not in ('LCP', 'INP', 'CLS', 'FCP', 'TTFB', 'adv_cached_render', 'adv_fresh_render') then
      raise exception '不認得的指標：%', coalesce(v_metric, '(空)');
    end if;
    if jsonb_typeof(v_row -> 'value') <> 'number' then
      raise exception '% 的值要是數字', v_metric;
    end if;
    v_value := (v_row ->> 'value')::double precision;
    if v_value < 0 or v_value > (case when v_metric = 'CLS' then 10 else 120000 end) then
      raise exception '% 的值超出範圍：%', v_metric, v_value;
    end if;
    if v_device is null or v_device not in ('mobile', 'desktop') then
      raise exception '裝置只能是 mobile 或 desktop';
    end if;

    -- page_id 不是 uuid、字串太長時，cast 與資料表的 CHECK 會讓整次失敗
    insert into public.dating_map_vitals (page_id, metric, value, rating, device, conn, version, note, who)
    values (
      (v_row ->> 'page_id')::uuid,
      v_metric,
      v_value,
      v_rating,
      v_device,
      nullif(v_row ->> 'conn', ''),
      nullif(v_row ->> 'version', ''),
      nullif(v_row ->> 'note', ''),
      v_who
    )
    on conflict (page_id, metric) do update
      set value = excluded.value,
          rating = excluded.rating,
          note = excluded.note;
    v_count := v_count + 1;
  end loop;

  delete from public.dating_map_vitals where created_at < now() - interval '180 days';

  return v_count;
end;
$fn$;

revoke all on function public.dating_map_log_vitals(text, jsonb) from public;
grant execute on function public.dating_map_log_vitals(text, jsonb) to anon, authenticated;

-- 3. 每週彙總：台北時間週一為一週的開始；security invoker，讀的人一樣要帶密碼 header
create or replace view public.dating_map_vitals_weekly
with (security_invoker = true)
as
select
  date_trunc('week', created_at at time zone 'Asia/Taipei')::date as week,
  metric,
  device,
  count(*)::integer as n,
  percentile_cont(0.75) within group (order by value) as p75,
  (count(*) filter (where metric = 'adv_fresh_render' and note = 'unchanged'))::integer as unchanged
from public.dating_map_vitals
group by 1, 2, 3;

grant select on public.dating_map_vitals_weekly to anon, authenticated;
