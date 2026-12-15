-- 「去哪吃」選美食名單（米其林、必比登、500碗…）時，名單店對到的 Google 地點與平常營業時間、評分。
-- 名單本身沒有營業時間，LINE bot 第一次推到某家時查一次 Google 存在這裡，30 天內不再查（Google 找不到的 14 天後再試），
-- 省 Google 每月額度。只存平常的營業時間（regularOpeningHours），不存當週含國定假日的 currentOpeningHours。
-- 讀取同其他 dating_map_* 表要密碼 header；寫入只走 RPC dating_map_save_food_shop_google（同樣看密碼 header）。

create table if not exists public.dating_map_food_shop_google (
  shop_id bigint primary key references public.dating_map_food_shops(id) on delete cascade,
  google_id text check (google_id is null or char_length(google_id) between 1 and 300),
  place jsonb check (place is null or (jsonb_typeof(place) = 'object' and pg_column_size(place) < 16000)),
  checked_at timestamptz not null default now()
);

alter table public.dating_map_food_shop_google enable row level security;

drop policy if exists dating_map_food_shop_google_read on public.dating_map_food_shop_google;
create policy dating_map_food_shop_google_read on public.dating_map_food_shop_google
  for select to anon, authenticated using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_food_shop_google to anon, authenticated;

-- p_rows：[{shop_id, google_id, place}]，place 是 Google Places 回的那家（null＝Google 找不到）；以 shop_id upsert
create or replace function public.dating_map_save_food_shop_google(p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_row jsonb;
  v_n integer := 0;
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 50 then
    raise exception '資料格式不對';
  end if;
  for v_row in select * from jsonb_array_elements(p_rows)
  loop
    begin
      insert into public.dating_map_food_shop_google as g (shop_id, google_id, place, checked_at)
      values (
        (v_row->>'shop_id')::bigint,
        nullif(left(coalesce(v_row->>'google_id', ''), 300), ''),
        case when jsonb_typeof(v_row->'place') = 'object' then v_row->'place' end,
        now()
      )
      on conflict (shop_id) do update set
        google_id = excluded.google_id,
        place = excluded.place,
        checked_at = now();
      v_n := v_n + 1;
    exception when others then
      -- 店已不在名單或資料太大：跳過這一筆
      null;
    end;
  end loop;
  return v_n;
end;
$$;

revoke all on function public.dating_map_save_food_shop_google(jsonb) from public;
grant execute on function public.dating_map_save_food_shop_google(jsonb) to anon, authenticated;
