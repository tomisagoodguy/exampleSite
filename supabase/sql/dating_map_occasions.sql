-- 節慶時令表與懶人包節慶標記（change: guide-occasion-weather）
-- 網站、LINE 去哪玩、每週排程都讀這張表；新增年份或調整花季直接改資料
-- 推薦期間：start_date - lead_days <= 今天 <= end_date

create table if not exists public.dating_map_occasions (
  id bigint generated always as identity primary key,
  key text not null,
  label text not null,
  emoji text not null,
  kind text not null check (kind in ('festival', 'bloom')),
  start_date date not null,
  end_date date not null,
  lead_days integer not null default 0 check (lead_days >= 0),
  constraint dating_map_occasions_range check (end_date >= start_date),
  constraint dating_map_occasions_key_start unique (key, start_date)
);

alter table public.dating_map_occasions enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'dating_map_occasions' and policyname = 'dating_map_occasions_read') then
    create policy dating_map_occasions_read on public.dating_map_occasions
      for select using ((select public.dating_map_request_authorized()));
  end if;
end $$;

grant select on public.dating_map_occasions to anon, authenticated;

-- 種子資料：節日提前 21 天（約三週）開始推，花季提前 7 天
-- 農曆節日：2027 年對照人事行政總處 116 年辦公日曆；2028 年後官方尚未公告，依農曆換算（2028 年閏五月，端午取第一個五月初五）
-- 花季是北部大致花期（估計值），實際花況不同時用 SQL 調整
insert into public.dating_map_occasions (key, label, emoji, kind, start_date, end_date, lead_days)
select v.key, v.label, v.emoji, v.kind, v.s::date, v.e::date, v.lead
from (values
  ('xmas', '聖誕', '🎄', 'festival', '2026-12-24', '2026-12-25', 21),
  ('xmas', '聖誕', '🎄', 'festival', '2027-12-24', '2027-12-25', 21),
  ('xmas', '聖誕', '🎄', 'festival', '2028-12-24', '2028-12-25', 21),
  ('xmas', '聖誕', '🎄', 'festival', '2029-12-24', '2029-12-25', 21),
  ('xmas', '聖誕', '🎄', 'festival', '2030-12-24', '2030-12-25', 21),
  ('newyear', '跨年', '🎆', 'festival', '2026-12-31', '2027-01-01', 21),
  ('newyear', '跨年', '🎆', 'festival', '2027-12-31', '2028-01-01', 21),
  ('newyear', '跨年', '🎆', 'festival', '2028-12-31', '2029-01-01', 21),
  ('newyear', '跨年', '🎆', 'festival', '2029-12-31', '2030-01-01', 21),
  ('newyear', '跨年', '🎆', 'festival', '2030-12-31', '2031-01-01', 21),
  ('valentine', '情人節', '💝', 'festival', '2027-02-14', '2027-02-14', 21),
  ('valentine', '情人節', '💝', 'festival', '2028-02-14', '2028-02-14', 21),
  ('valentine', '情人節', '💝', 'festival', '2029-02-14', '2029-02-14', 21),
  ('valentine', '情人節', '💝', 'festival', '2030-02-14', '2030-02-14', 21),
  ('lantern', '元宵', '🏮', 'festival', '2027-02-20', '2027-02-20', 21),
  ('lantern', '元宵', '🏮', 'festival', '2028-02-09', '2028-02-09', 21),
  ('lantern', '元宵', '🏮', 'festival', '2029-02-27', '2029-02-27', 21),
  ('lantern', '元宵', '🏮', 'festival', '2030-02-17', '2030-02-17', 21),
  ('dragonboat', '端午', '🐉', 'festival', '2027-06-09', '2027-06-09', 21),
  ('dragonboat', '端午', '🐉', 'festival', '2028-05-28', '2028-05-28', 21),
  ('dragonboat', '端午', '🐉', 'festival', '2029-06-16', '2029-06-16', 21),
  ('dragonboat', '端午', '🐉', 'festival', '2030-06-05', '2030-06-05', 21),
  ('midautumn', '中秋', '🥮', 'festival', '2027-09-15', '2027-09-15', 21),
  ('midautumn', '中秋', '🥮', 'festival', '2028-10-03', '2028-10-03', 21),
  ('midautumn', '中秋', '🥮', 'festival', '2029-09-22', '2029-09-22', 21),
  ('midautumn', '中秋', '🥮', 'festival', '2030-09-12', '2030-09-12', 21),
  ('maple', '楓葉', '🍁', 'bloom', '2026-11-20', '2027-01-10', 7),
  ('maple', '楓葉', '🍁', 'bloom', '2027-11-20', '2028-01-10', 7),
  ('maple', '楓葉', '🍁', 'bloom', '2028-11-20', '2029-01-10', 7),
  ('maple', '楓葉', '🍁', 'bloom', '2029-11-20', '2030-01-10', 7),
  ('maple', '楓葉', '🍁', 'bloom', '2030-11-20', '2031-01-10', 7),
  ('sakura', '櫻花', '🌸', 'bloom', '2027-01-20', '2027-03-20', 7),
  ('sakura', '櫻花', '🌸', 'bloom', '2028-01-20', '2028-03-20', 7),
  ('sakura', '櫻花', '🌸', 'bloom', '2029-01-20', '2029-03-20', 7),
  ('sakura', '櫻花', '🌸', 'bloom', '2030-01-20', '2030-03-20', 7),
  ('firefly', '螢火蟲', '✨', 'bloom', '2027-04-01', '2027-05-15', 7),
  ('firefly', '螢火蟲', '✨', 'bloom', '2028-04-01', '2028-05-15', 7),
  ('firefly', '螢火蟲', '✨', 'bloom', '2029-04-01', '2029-05-15', 7),
  ('firefly', '螢火蟲', '✨', 'bloom', '2030-04-01', '2030-05-15', 7),
  ('tung', '桐花', '🌼', 'bloom', '2027-04-15', '2027-05-15', 7),
  ('tung', '桐花', '🌼', 'bloom', '2028-04-15', '2028-05-15', 7),
  ('tung', '桐花', '🌼', 'bloom', '2029-04-15', '2029-05-15', 7),
  ('tung', '桐花', '🌼', 'bloom', '2030-04-15', '2030-05-15', 7),
  ('silvergrass', '芒花', '🌾', 'bloom', '2027-10-15', '2027-11-30', 7),
  ('silvergrass', '芒花', '🌾', 'bloom', '2028-10-15', '2028-11-30', 7),
  ('silvergrass', '芒花', '🌾', 'bloom', '2029-10-15', '2029-11-30', 7),
  ('silvergrass', '芒花', '🌾', 'bloom', '2030-10-15', '2030-11-30', 7),
  ('cny', '春節', '🧧', 'festival', '2027-02-05', '2027-02-10', 21),
  ('cny', '春節', '🧧', 'festival', '2028-01-25', '2028-01-30', 21),
  ('cny', '春節', '🧧', 'festival', '2029-02-12', '2029-02-17', 21),
  ('cny', '春節', '🧧', 'festival', '2030-02-02', '2030-02-07', 21),
  ('mazu', '媽祖進香', '🙏', 'festival', '2027-03-25', '2027-05-15', 14),
  ('mazu', '媽祖進香', '🙏', 'festival', '2028-03-25', '2028-05-15', 14),
  ('mazu', '媽祖進香', '🙏', 'festival', '2029-03-25', '2029-05-15', 14),
  ('mazu', '媽祖進香', '🙏', 'festival', '2030-03-25', '2030-05-15', 14),
  ('qixi', '七夕', '🌌', 'festival', '2027-08-08', '2027-08-08', 21),
  ('qixi', '七夕', '🌌', 'festival', '2028-08-26', '2028-08-26', 21),
  ('qixi', '七夕', '🌌', 'festival', '2029-08-16', '2029-08-16', 21),
  ('qixi', '七夕', '🌌', 'festival', '2030-08-05', '2030-08-05', 21),
  ('ghost', '中元祭', '🏮', 'festival', '2027-08-15', '2027-08-16', 14),
  ('ghost', '中元祭', '🏮', 'festival', '2028-09-02', '2028-09-03', 14),
  ('ghost', '中元祭', '🏮', 'festival', '2029-08-23', '2029-08-24', 14),
  ('ghost', '中元祭', '🏮', 'festival', '2030-08-12', '2030-08-13', 14),
  ('nuitblanche', '白晝之夜', '🦉', 'festival', '2027-10-01', '2027-10-07', 14),
  ('nuitblanche', '白晝之夜', '🦉', 'festival', '2028-10-01', '2028-10-07', 14),
  ('nuitblanche', '白晝之夜', '🦉', 'festival', '2029-10-01', '2029-10-07', 14),
  ('nuitblanche', '白晝之夜', '🦉', 'festival', '2030-10-01', '2030-10-07', 14),
  ('baldcypress', '落羽松', '🌲', 'bloom', '2026-11-25', '2027-01-25', 7),
  ('baldcypress', '落羽松', '🌲', 'bloom', '2027-11-25', '2028-01-25', 7),
  ('baldcypress', '落羽松', '🌲', 'bloom', '2028-11-25', '2029-01-25', 7),
  ('baldcypress', '落羽松', '🌲', 'bloom', '2029-11-25', '2030-01-25', 7),
  ('baldcypress', '落羽松', '🌲', 'bloom', '2030-11-25', '2031-01-25', 7),
  ('azalea', '杜鵑花', '🌺', 'bloom', '2027-03-01', '2027-05-20', 7),
  ('azalea', '杜鵑花', '🌺', 'bloom', '2028-03-01', '2028-05-20', 7),
  ('azalea', '杜鵑花', '🌺', 'bloom', '2029-03-01', '2029-05-20', 7),
  ('azalea', '杜鵑花', '🌺', 'bloom', '2030-03-01', '2030-05-20', 7),
  ('hydrangea', '海芋繡球花', '💐', 'bloom', '2027-03-15', '2027-06-20', 7),
  ('hydrangea', '海芋繡球花', '💐', 'bloom', '2028-03-15', '2028-06-20', 7),
  ('hydrangea', '海芋繡球花', '💐', 'bloom', '2029-03-15', '2029-06-20', 7),
  ('hydrangea', '海芋繡球花', '💐', 'bloom', '2030-03-15', '2030-06-20', 7),
  ('daylily', '金針花', '🌻', 'bloom', '2027-08-01', '2027-09-20', 7),
  ('daylily', '金針花', '🌻', 'bloom', '2028-08-01', '2028-09-20', 7),
  ('daylily', '金針花', '🌻', 'bloom', '2029-08-01', '2029-09-20', 7),
  ('daylily', '金針花', '🌻', 'bloom', '2030-08-01', '2030-09-20', 7),
  ('halloween', '萬聖節', '🎃', 'festival', '2027-10-24', '2027-10-31', 14),
  ('halloween', '萬聖節', '🎃', 'festival', '2028-10-24', '2028-10-31', 14),
  ('halloween', '萬聖節', '🎃', 'festival', '2029-10-24', '2029-10-31', 14),
  ('halloween', '萬聖節', '🎃', 'festival', '2030-10-24', '2030-10-31', 14),
  ('penghufireworks', '澎湖花火節', '🎇', 'festival', '2027-05-01', '2027-07-31', 21),
  ('penghufireworks', '澎湖花火節', '🎇', 'festival', '2028-05-01', '2028-07-31', 21),
  ('penghufireworks', '澎湖花火節', '🎇', 'festival', '2029-05-01', '2029-07-31', 21),
  ('penghufireworks', '澎湖花火節', '🎇', 'festival', '2030-05-01', '2030-07-31', 21),
  ('balloon', '熱氣球嘉年華', '🎈', 'festival', '2027-07-01', '2027-08-20', 21),
  ('balloon', '熱氣球嘉年華', '🎈', 'festival', '2028-07-01', '2028-08-20', 21),
  ('balloon', '熱氣球嘉年華', '🎈', 'festival', '2029-07-01', '2029-08-20', 21),
  ('balloon', '熱氣球嘉年華', '🎈', 'festival', '2030-07-01', '2030-08-20', 21),
  ('fulongsand', '福隆沙雕', '🏖️', 'festival', '2027-05-20', '2027-09-30', 14),
  ('fulongsand', '福隆沙雕', '🏖️', 'festival', '2028-05-20', '2028-09-30', 14),
  ('fulongsand', '福隆沙雕', '🏖️', 'festival', '2029-05-20', '2029-09-30', 14),
  ('fulongsand', '福隆沙雕', '🏖️', 'festival', '2030-05-20', '2030-09-30', 14),
  ('hotspring', '溫泉', '♨️', 'bloom', '2026-10-15', '2027-01-31', 7),
  ('hotspring', '溫泉', '♨️', 'bloom', '2027-10-15', '2028-01-31', 7),
  ('hotspring', '溫泉', '♨️', 'bloom', '2028-10-15', '2029-01-31', 7),
  ('hotspring', '溫泉', '♨️', 'bloom', '2029-10-15', '2030-01-31', 7),
  ('hotspring', '溫泉', '♨️', 'bloom', '2030-10-15', '2031-01-31', 7),
  ('greenreef', '老梅綠石槽', '🌿', 'bloom', '2027-03-15', '2027-05-15', 7),
  ('greenreef', '老梅綠石槽', '🌿', 'bloom', '2028-03-15', '2028-05-15', 7),
  ('greenreef', '老梅綠石槽', '🌿', 'bloom', '2029-03-15', '2029-05-15', 7),
  ('greenreef', '老梅綠石槽', '🌿', 'bloom', '2030-03-15', '2030-05-15', 7),
  ('bluetears', '藍眼淚', '💧', 'bloom', '2027-04-01', '2027-06-30', 14),
  ('bluetears', '藍眼淚', '💧', 'bloom', '2028-04-01', '2028-06-30', 14),
  ('bluetears', '藍眼淚', '💧', 'bloom', '2029-04-01', '2029-06-30', 14),
  ('bluetears', '藍眼淚', '💧', 'bloom', '2030-04-01', '2030-06-30', 14),
  ('wisteria', '紫藤花', '🟣', 'bloom', '2027-03-15', '2027-04-15', 7),
  ('wisteria', '紫藤花', '🟣', 'bloom', '2028-03-15', '2028-04-15', 7),
  ('wisteria', '紫藤花', '🟣', 'bloom', '2029-03-15', '2029-04-15', 7),
  ('wisteria', '紫藤花', '🟣', 'bloom', '2030-03-15', '2030-04-15', 7),
  ('lotus', '蓮花', '🪷', 'bloom', '2027-06-01', '2027-08-15', 7),
  ('lotus', '蓮花', '🪷', 'bloom', '2028-06-01', '2028-08-15', 7),
  ('lotus', '蓮花', '🪷', 'bloom', '2029-06-01', '2029-08-15', 7),
  ('lotus', '蓮花', '🪷', 'bloom', '2030-06-01', '2030-08-15', 7),
  ('camellia', '茶花梅花', '🌺', 'bloom', '2027-01-01', '2027-02-15', 7),
  ('camellia', '茶花梅花', '🌺', 'bloom', '2028-01-01', '2028-02-15', 7),
  ('camellia', '茶花梅花', '🌺', 'bloom', '2029-01-01', '2029-02-15', 7),
  ('camellia', '茶花梅花', '🌺', 'bloom', '2030-01-01', '2030-02-15', 7),
  ('newyearmarket', '年貨大街', '🧧', 'festival', '2027-01-20', '2027-02-04', 7),
  ('newyearmarket', '年貨大街', '🧧', 'festival', '2028-01-10', '2028-01-24', 7),
  ('newyearmarket', '年貨大街', '🧧', 'festival', '2029-01-28', '2029-02-11', 7),
  ('newyearmarket', '年貨大街', '🧧', 'festival', '2030-01-18', '2030-02-01', 7),
  ('springbloom', '春季花海', '🌼', 'bloom', '2027-01-20', '2027-03-15', 7),
  ('springbloom', '春季花海', '🌼', 'bloom', '2028-01-20', '2028-03-15', 7),
  ('springbloom', '春季花海', '🌼', 'bloom', '2029-01-20', '2029-03-15', 7),
  ('springbloom', '春季花海', '🌼', 'bloom', '2030-01-20', '2030-03-15', 7),
  ('tulip', '鬱金香', '🌷', 'bloom', '2027-02-10', '2027-03-05', 7),
  ('tulip', '鬱金香', '🌷', 'bloom', '2028-02-10', '2028-03-05', 7),
  ('tulip', '鬱金香', '🌷', 'bloom', '2029-02-10', '2029-03-05', 7),
  ('tulip', '鬱金香', '🌷', 'bloom', '2030-02-10', '2030-03-05', 7),
  ('rose', '玫瑰展', '🌹', 'bloom', '2027-03-01', '2027-04-15', 7),
  ('rose', '玫瑰展', '🌹', 'bloom', '2028-03-01', '2028-04-15', 7),
  ('rose', '玫瑰展', '🌹', 'bloom', '2029-03-01', '2029-04-15', 7),
  ('rose', '玫瑰展', '🌹', 'bloom', '2030-03-01', '2030-04-15', 7),
  ('baosheng', '保生文化祭', '🦁', 'festival', '2027-04-10', '2027-05-25', 14),
  ('baosheng', '保生文化祭', '🦁', 'festival', '2028-04-01', '2028-05-15', 14),
  ('baosheng', '保生文化祭', '🦁', 'festival', '2029-04-15', '2029-05-30', 14),
  ('baosheng', '保生文化祭', '🦁', 'festival', '2030-04-05', '2030-05-20', 14),
  ('bitanwater', '碧潭水舞', '⛲', 'festival', '2027-05-01', '2027-06-25', 14),
  ('bitanwater', '碧潭水舞', '⛲', 'festival', '2028-05-01', '2028-06-25', 14),
  ('bitanwater', '碧潭水舞', '⛲', 'festival', '2029-05-01', '2029-06-25', 14),
  ('bitanwater', '碧潭水舞', '⛲', 'festival', '2030-05-01', '2030-06-25', 14),
  ('chenghuang', '霞海城隍祭', '🏮', 'festival', '2027-05-20', '2027-06-25', 14),
  ('chenghuang', '霞海城隍祭', '🏮', 'festival', '2028-05-15', '2028-06-20', 14),
  ('chenghuang', '霞海城隍祭', '🏮', 'festival', '2029-05-25', '2029-06-30', 14),
  ('chenghuang', '霞海城隍祭', '🏮', 'festival', '2030-05-20', '2030-06-25', 14),
  ('goldenrain', '阿勃勒', '💛', 'bloom', '2027-05-25', '2027-06-30', 7),
  ('goldenrain', '阿勃勒', '💛', 'bloom', '2028-05-25', '2028-06-30', 7),
  ('goldenrain', '阿勃勒', '💛', 'bloom', '2029-05-25', '2029-06-30', 7),
  ('goldenrain', '阿勃勒', '💛', 'bloom', '2030-05-25', '2030-06-30', 7),
  ('yehliu', '夜訪女王', '✨', 'festival', '2027-06-20', '2027-07-20', 14),
  ('yehliu', '夜訪女王', '✨', 'festival', '2028-06-20', '2028-07-20', 14),
  ('yehliu', '夜訪女王', '✨', 'festival', '2029-06-20', '2029-07-20', 14),
  ('yehliu', '夜訪女王', '✨', 'festival', '2030-06-20', '2030-07-20', 14),
  ('dadaocheng', '大稻埕夏日節', '🎆', 'festival', '2027-07-01', '2027-08-20', 14),
  ('dadaocheng', '大稻埕夏日節', '🎆', 'festival', '2028-07-01', '2028-08-20', 14),
  ('dadaocheng', '大稻埕夏日節', '🎆', 'festival', '2029-07-01', '2029-08-20', 14),
  ('dadaocheng', '大稻埕夏日節', '🎆', 'festival', '2030-07-01', '2030-08-20', 14),
  ('fishermanfireworks', '淡水煙火', '🎇', 'festival', '2027-08-05', '2027-09-15', 14),
  ('fishermanfireworks', '淡水煙火', '🎇', 'festival', '2028-08-05', '2028-09-15', 14),
  ('fishermanfireworks', '淡水煙火', '🎇', 'festival', '2029-08-05', '2029-09-15', 14),
  ('fishermanfireworks', '淡水煙火', '🎇', 'festival', '2030-08-05', '2030-09-15', 14),
  ('jazz', '爵士音樂節', '🎷', 'festival', '2027-09-15', '2027-10-20', 14),
  ('jazz', '爵士音樂節', '🎷', 'festival', '2028-09-15', '2028-10-20', 14),
  ('jazz', '爵士音樂節', '🎷', 'festival', '2029-09-15', '2029-10-20', 14),
  ('jazz', '爵士音樂節', '🎷', 'festival', '2030-09-15', '2030-10-20', 14),
  ('guanduflower', '關渡花海', '🌻', 'bloom', '2027-10-20', '2027-11-30', 7),
  ('guanduflower', '關渡花海', '🌻', 'bloom', '2028-10-20', '2028-11-30', 7),
  ('guanduflower', '關渡花海', '🌻', 'bloom', '2029-10-20', '2029-11-30', 7),
  ('guanduflower', '關渡花海', '🌻', 'bloom', '2030-10-20', '2030-11-30', 7),
  ('chrysanthemum', '士林官邸菊展', '🌼', 'bloom', '2027-11-20', '2027-12-15', 7),
  ('chrysanthemum', '士林官邸菊展', '🌼', 'bloom', '2028-11-20', '2028-12-15', 7),
  ('chrysanthemum', '士林官邸菊展', '🌼', 'bloom', '2029-11-20', '2029-12-15', 7),
  ('chrysanthemum', '士林官邸菊展', '🌼', 'bloom', '2030-11-20', '2030-12-15', 7),
  ('qingshan', '青山王祭', '🥁', 'festival', '2027-11-15', '2027-12-05', 14),
  ('qingshan', '青山王祭', '🥁', 'festival', '2028-12-01', '2028-12-15', 14),
  ('qingshan', '青山王祭', '🥁', 'festival', '2029-11-20', '2029-12-05', 14),
  ('qingshan', '青山王祭', '🥁', 'festival', '2030-11-10', '2030-11-25', 14)
) as v(key, label, emoji, kind, s, e, lead)
on conflict (key, start_date) do nothing;

-- 2026-12-24 擴充：雙北活動與時令（日期為往年檔期估計，官方公告後再用 SQL 調整）
insert into public.dating_map_occasions (key, label, emoji, kind, start_date, end_date, lead_days)
select v.key, v.label, v.emoji, v.kind, make_date(y, v.sm, v.sd), make_date(y + v.yr_add, v.em, v.ed), v.lead
from (values
  ('strawberry', '草莓季', '🍓', 'bloom', 12, 15, 4, 15, 1, 7, 2026),
  ('bookfair', '台北國際書展', '📚', 'festival', 2, 1, 2, 8, 0, 14, 2027),
  ('springtea', '春茶季', '🍵', 'bloom', 4, 1, 5, 15, 0, 7, 2027),
  ('beach', '海水浴場', '🏖️', 'bloom', 6, 1, 9, 15, 0, 7, 2027),
  ('bamboo', '綠竹筍季', '🎋', 'bloom', 6, 1, 8, 31, 0, 7, 2027),
  ('taipeifilm', '台北電影節', '🎬', 'festival', 6, 25, 7, 12, 0, 14, 2027),
  ('oceanmusic', '貢寮海洋音樂祭', '🎸', 'festival', 7, 25, 8, 10, 0, 14, 2027),
  ('wanlicrab', '萬里蟹季', '🦀', 'bloom', 9, 1, 11, 30, 0, 7, 2027),
  ('kite', '石門風箏節', '🪁', 'festival', 9, 20, 10, 10, 0, 14, 2027),
  ('yingge', '鶯歌陶瓷嘉年華', '🏺', 'festival', 10, 10, 11, 10, 0, 14, 2027),
  ('marathon', '台北馬拉松', '🏃', 'festival', 12, 12, 12, 21, 0, 21, 2026)
) as v(key, label, emoji, kind, sm, sd, em, ed, yr_add, lead, first_year)
cross join generate_series(2026, 2030) as y
where y >= v.first_year
on conflict (key, start_date) do nothing;

-- 懶人包的適合節慶（每個元素是 dating_map_occasions.key）
alter table public.dating_map_guides
  add column if not exists occasions text[] not null default '{}';

create or replace function public.dating_map_set_guide_occasions(
  p_passphrase text,
  p_id bigint,
  p_occasions text[]
)
returns public.dating_map_guides
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_keys text[];
  v_bad text;
  v_row public.dating_map_guides;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  select coalesce(array_agg(distinct k order by k), '{}')
    into v_keys
    from unnest(coalesce(p_occasions, '{}')) as k
    where k is not null and k <> '';

  select k into v_bad
    from unnest(v_keys) as k
    where not exists (select 1 from public.dating_map_occasions o where o.key = k)
    limit 1;
  if v_bad is not null then
    raise exception '沒有這個節慶：%', v_bad;
  end if;

  update public.dating_map_guides set occasions = v_keys
  where id = p_id
  returning * into v_row;

  if v_row.id is null then
    raise exception '找不到這條懶人包';
  end if;

  return v_row;
end;
$$;

revoke all on function public.dating_map_set_guide_occasions(text, bigint, text[]) from public;
grant execute on function public.dating_map_set_guide_occasions(text, bigint, text[]) to anon, authenticated;

-- 上線時標記的既有路線（主題就是該節慶／花季的）
update public.dating_map_guides set occasions = '{silvergrass}' where id in (11, 12, 13, 14);
update public.dating_map_guides set occasions = '{sakura}' where id = 141;
update public.dating_map_guides set occasions = '{maple}' where id = 150;
