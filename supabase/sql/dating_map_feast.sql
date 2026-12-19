-- 🥂 過節大餐：精選餐廳與生日／紀念日（change: feast-restaurants）
-- 專案 adventure-map（ugjqncbaaeghujjpkvnv）
-- 前置：dating_map_outing_feedback.sql（dating_map_settings）。讀取同其他 dating_map_* 表要密碼 header；
-- 網頁不能寫餐廳，增修用 SQL（歇業把 hidden 設 true）。種子資料在 seed_feast_shops.sql。

-- 來源 1–5 筆，每筆都要有 title 與 https 網址
create or replace function public.dating_map_feast_sources_ok(p jsonb)
returns boolean
language sql
immutable
set search_path to 'public'
as $$
  select case when jsonb_typeof(p) <> 'array' then false
    else jsonb_array_length(p) between 1 and 5
      and not exists (
        select 1 from jsonb_array_elements(p) s
        where coalesce(s->>'title', '') = '' or coalesce(s->>'url', '') not like 'https://%'
      )
  end
$$;

create table if not exists public.dating_map_feast_shops (
  id bigint generated always as identity primary key,
  name text not null check (char_length(trim(name)) between 1 and 80),
  google_place_id text not null unique check (char_length(google_place_id) between 10 and 300),
  address text not null check (char_length(address) between 5 and 200),
  -- 縣市＋行政區，「臺」一律寫「台」
  area text not null check (area ~ '^(台北市|新北市|基隆市).+區$'),
  lat double precision not null check (lat between 24.5 and 25.5),
  lng double precision not null check (lng between 121.2 and 122.1),
  kinds text[] not null check (
    cardinality(kinds) > 0
    and kinds <@ array['teppanyaki', 'steak', 'hotpot', 'italian', 'japanese', 'french', 'omakase', 'bistro', 'chinese', 'taiwanese']
  ),
  -- 每人、未含服務費；來源沒寫就兩欄都 null，不要估
  price_min integer check (price_min > 0),
  price_max integer,
  price_note text check (price_note is null or char_length(price_note) <= 60),
  phone text check (phone is null or phone ~ '^0[0-9-]{7,14}$'),
  -- 每週固定公休，0 是週日；null＝沒確認，空陣列＝沒有固定公休
  closed_weekdays integer[] check (closed_weekdays is null or closed_weekdays <@ array[0, 1, 2, 3, 4, 5, 6]),
  reason text not null check (char_length(reason) between 5 and 80),
  buzz text check (buzz is null or char_length(buzz) <= 40),
  sources jsonb not null check (public.dating_map_feast_sources_ok(sources)),
  checked_at date not null,
  hidden boolean not null default false,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  check ((price_min is null) = (price_max is null) and (price_max is null or price_max >= price_min))
);

alter table public.dating_map_feast_shops enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'dating_map_feast_shops' and policyname = 'dating_map_feast_shops_read') then
    create policy dating_map_feast_shops_read on public.dating_map_feast_shops
      for select to anon, authenticated using ((select public.dating_map_request_authorized()));
  end if;
end $$;

revoke all on public.dating_map_feast_shops from anon, authenticated;
grant select on public.dating_map_feast_shops to anon, authenticated;

-- 生日、紀念日：整組換掉 dating_map_settings 的 feast_dates，形狀 [{"key":"d1","label":"生日","md":"MM-DD"}]。
-- 有密碼的人都看得到；真實日期不要寫進 repo。任何一筆不合格就整批不存
create or replace function public.dating_map_save_feast_dates(p_passphrase text, p_dates jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v jsonb;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_dates is null or jsonb_typeof(p_dates) <> 'array' then
    raise exception '日期清單格式不對';
  end if;
  if jsonb_array_length(p_dates) > 10 then
    raise exception '最多存 10 個日子';
  end if;
  for v in select * from jsonb_array_elements(p_dates)
  loop
    if coalesce(v->>'key', '') !~ '^[a-z0-9]{1,20}$' then
      raise exception '日期代號不對';
    end if;
    if char_length(trim(coalesce(v->>'label', ''))) not between 1 and 12 then
      raise exception '名稱要 1 到 12 個字';
    end if;
    if coalesce(v->>'md', '') !~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then
      raise exception '日期不對';
    end if;
    -- 2028 是閏年，2/29 也收；2/30、4/31 這種會在這裡失敗
    begin
      perform make_date(2028, left(v->>'md', 2)::integer, right(v->>'md', 2)::integer);
    exception when others then
      raise exception '日期不對';
    end;
  end loop;
  if (select count(distinct d->>'key') from jsonb_array_elements(p_dates) d) <> jsonb_array_length(p_dates) then
    raise exception '日期代號重複';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('key', d->>'key', 'label', trim(d->>'label'), 'md', d->>'md') order by d->>'md'), '[]'::jsonb)
    into v from jsonb_array_elements(p_dates) d;
  insert into public.dating_map_settings (key, value) values ('feast_dates', v)
  on conflict (key) do update set value = excluded.value;
  return v;
end;
$$;

revoke all on function public.dating_map_save_feast_dates(text, jsonb) from public;
grant execute on function public.dating_map_save_feast_dates(text, jsonb) to anon, authenticated;
