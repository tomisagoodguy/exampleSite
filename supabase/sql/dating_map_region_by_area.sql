-- 地區（region）改成先看縣市，沒有縣市才用座標猜
--
-- 原因：dating_map_guess_region 只用矩形框，花蓮／台東會猜成中南部、宜蘭／桃園猜成北北基、
-- 苗栗猜成台中（2026-12-24 清出 43 筆標錯）。
-- 移動座標時 dating_map_places_clear_area 會先清空 area（trigger 依名稱順序，clear_area 早於 fill_attrs），
-- 所以補回 area 時也要重算，光改「猜」的規則不夠。
--
-- 判斷順序：area 的縣市 → address 開頭的縣市 → 座標矩形框（dating_map_guess_region，沒有改）
-- 不會動到現有資料；可以重複執行。不含 DROP。

begin;

-- 從「縣市＋鄉鎮區」或地址開頭取地區；看不出縣市回 null
create or replace function public.dating_map_region_from_text(p_text text)
returns text
language sql
immutable
set search_path to 'public'
as $function$
  select case
    when t ~ '^(台東縣(綠島|蘭嶼)|屏東縣琉球)鄉' then 'islands'
    when left(t, 3) in ('澎湖縣', '金門縣', '連江縣') then 'islands'
    when left(t, 3) in ('台北市', '新北市', '基隆市') then 'north'
    when left(t, 3) in ('桃園市', '新竹市', '新竹縣', '苗栗縣') then 'tzm'
    when left(t, 3) = '台中市' then 'taichung'
    when left(t, 3) in ('宜蘭縣', '花蓮縣', '台東縣') then 'east'
    when left(t, 3) in ('彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣',
                        '台南市', '高雄市', '屏東縣') then 'central_south'
  end
  -- 去掉開頭的郵遞區號與「台灣」，「臺」一律當「台」
  from (select regexp_replace(replace(p_text, '臺', '台'), '^\s*\d*\s*(台灣)?\s*', '') as t) s
$function$;

create or replace function public.dating_map_resolve_region(
  p_area text, p_address text, p_lat double precision, p_lng double precision)
returns text
language sql
immutable
set search_path to 'public'
as $function$
  select case
    -- 地址只寫到「台東縣」「屏東縣」時，座標落在綠島／蘭嶼／小琉球仍算離島
    when g = 'islands' and t in ('east', 'central_south') then 'islands'
    else coalesce(t, g)
  end
  from (select
    coalesce(public.dating_map_region_from_text(p_area),
             public.dating_map_region_from_text(p_address)) as t,
    public.dating_map_guess_region(p_lat, p_lng) as g) s
$function$;

create or replace function public.dating_map_places_fill_attrs()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if new.is_indoor is null then
    new.is_indoor := new.category in ('food','cafe','museum','diy','stay');
  end if;
  -- 沒座標的不補（region 為 null 代表「活動點子」）
  -- 同一次更新有明確改 region 的，以寫入的值為準
  if new.lat is not null and (
    new.region is null
    or (tg_op = 'UPDATE'
        and new.region is not distinct from old.region
        and (new.lat is distinct from old.lat
             or new.lng is distinct from old.lng
             or (new.area is not null and new.area is distinct from old.area)))
  ) then
    new.region := public.dating_map_resolve_region(new.area, new.address, new.lat, new.lng);
  end if;
  return new;
end;
$function$;

commit;

-- 套用後檢查：列出地區和縣市對不上的地點，應該是 0 筆
select id, name, area, region,
       public.dating_map_resolve_region(area, address, lat, lng) as expected
from public.dating_map_places
where area is not null
  and region is distinct from public.dating_map_resolve_region(area, address, lat, lng);

-- 要還原：把 dating_map_places_fill_attrs 裡的
--   dating_map_resolve_region(new.area, new.address, new.lat, new.lng)
-- 換回 dating_map_guess_region(new.lat, new.lng)，並拿掉 new.area 那個條件。
