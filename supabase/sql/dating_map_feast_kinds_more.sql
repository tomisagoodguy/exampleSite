-- 🥂 吃大餐多兩種類型：chinese 中餐・粵菜、taiwanese 台菜
-- 專案 adventure-map（ugjqncbaaeghujjpkvnv）；前置：dating_map_feast.sql、dating_map_feast_feedback.sql
-- 分不進任何類型的米其林店也會在「都可以」列出，按回饋時 kinds 是空陣列，所以回饋表改成允許 0 個
-- 部署順序：先跑這支，再部署 line-webhook 與網站（沒跑時對中餐、台菜、沒類型的店按 🔥😋 會失敗）

alter table public.dating_map_feast_shops drop constraint if exists dating_map_feast_shops_kinds_check;
alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_kinds_check check (
  cardinality(kinds) > 0
  and kinds <@ array['teppanyaki', 'steak', 'hotpot', 'italian', 'japanese', 'french', 'omakase', 'bistro', 'chinese', 'taiwanese']
);

alter table public.dating_map_feast_reactions drop constraint if exists dating_map_feast_reactions_kinds_check;
alter table public.dating_map_feast_reactions add constraint dating_map_feast_reactions_kinds_check check (
  cardinality(kinds) between 0 and 10
  and kinds <@ array['teppanyaki', 'steak', 'hotpot', 'italian', 'japanese', 'french', 'omakase', 'bistro', 'chinese', 'taiwanese']
);
