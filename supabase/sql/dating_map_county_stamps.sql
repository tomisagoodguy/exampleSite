-- 🏮 點亮台灣：手動集章冊（change: county-light-up）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 讀取走 RLS（x-dating-map-pass），寫入一律走驗密碼的 SECURITY DEFINER RPC；蓋章的人由 x-dating-map-who header 取（dating_map_request_actor）
-- 縣市是否點亮由前端與 LINE 依多種證據即時計算（去過的地點、已出發的旅行、記帳、成就、這張表的手動章），這張表只存手動蓋的章

-- 1. 手動章：一個縣市（或離島徽章）最多一個章
create table if not exists public.dating_map_county_stamps (
  county text primary key check (county in (
    '台北市', '新北市', '基隆市', '桃園市', '新竹市', '新竹縣', '苗栗縣', '台中市', '彰化縣', '南投縣', '雲林縣',
    '嘉義市', '嘉義縣', '台南市', '高雄市', '屏東縣', '宜蘭縣', '花蓮縣', '台東縣', '澎湖縣', '金門縣', '連江縣',
    -- 離島徽章（不算在 22 縣市裡）
    '小琉球', '綠島', '蘭嶼'
  )),
  stamped_on date not null,
  note text check (note is null or char_length(note) <= 200),
  stamped_by text check (stamped_by is null or char_length(stamped_by) <= 40),
  created_at timestamptz not null default now()
);

alter table public.dating_map_county_stamps enable row level security;

drop policy if exists dating_map_county_stamps_read on public.dating_map_county_stamps;
create policy dating_map_county_stamps_read
  on public.dating_map_county_stamps
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_county_stamps to anon, authenticated;

-- 網頁即時同步：資料表鎖了密碼，Realtime 改訂閱 dating_map_sync
drop trigger if exists dating_map_county_stamps_touch_sync on public.dating_map_county_stamps;
create trigger dating_map_county_stamps_touch_sync
  after insert or update or delete on public.dating_map_county_stamps
  for each statement execute function public.dating_map_touch_sync();

-- 2. 蓋章（同一個縣市再蓋一次＝改日期與備註）
create or replace function public.dating_map_stamp_county(
  p_passphrase text,
  p_county text,
  p_stamped_on date default ((now() at time zone 'Asia/Taipei'))::date,
  p_note text default null
)
returns public.dating_map_county_stamps
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_county text := replace(trim(coalesce(p_county, '')), '臺', '台');
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_row public.dating_map_county_stamps;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if v_county = '' then
    raise exception '缺少縣市';
  end if;
  if p_stamped_on is null or p_stamped_on > ((now() at time zone 'Asia/Taipei'))::date then
    raise exception '蓋章日期不能是未來';
  end if;
  if v_note is not null and char_length(v_note) > 200 then
    raise exception '備註太長';
  end if;

  insert into public.dating_map_county_stamps (county, stamped_on, note, stamped_by)
  values (v_county, p_stamped_on, v_note, public.dating_map_request_actor())
  on conflict (county) do update
    set stamped_on = excluded.stamped_on,
        note = excluded.note,
        stamped_by = excluded.stamped_by
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.dating_map_stamp_county(text, text, date, text) from public;
grant execute on function public.dating_map_stamp_county(text, text, date, text) to anon, authenticated;

-- 3. 撤銷手動章（其他證據點亮的縣市不受影響）；回傳是否真的刪到
create or replace function public.dating_map_unstamp_county(
  p_passphrase text,
  p_county text
)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_county text := replace(trim(coalesce(p_county, '')), '臺', '台');
  v_count int;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  delete from public.dating_map_county_stamps where county = v_county;
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;

revoke all on function public.dating_map_unstamp_county(text, text) from public;
grant execute on function public.dating_map_unstamp_county(text, text) to anon, authenticated;
