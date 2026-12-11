-- LINE 出遊推薦查 Google 地圖營業時間的每月次數上限；2026-12-11 以 migration dating_map_maps_usage 套用
-- 月份照 Google 計費用太平洋時間。免費額度每月 1000 次，留 200 次給同一把金鑰的其他用途
create table public.dating_map_maps_usage (
  month date primary key,
  calls integer not null default 0 check (calls >= 0)
);
alter table public.dating_map_maps_usage enable row level security;

create function public.dating_map_take_maps_quota(p_calls integer)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  c_limit constant integer := 800;
  v_month date := date_trunc('month', now() at time zone 'America/Los_Angeles')::date;
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  if p_calls is null or p_calls < 1 or p_calls > 50 then
    raise exception '次數不合法';
  end if;
  insert into public.dating_map_maps_usage (month) values (v_month) on conflict do nothing;
  update public.dating_map_maps_usage set calls = calls + p_calls
  where month = v_month and calls + p_calls <= c_limit;
  return found;
end;
$$;
