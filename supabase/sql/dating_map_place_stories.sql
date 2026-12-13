-- 景點故事（change: guide-stories）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）；尚未套用，使用者同意後再執行
-- 一個地點寫一次故事，所有懶人包共用；推播時只讀不寫，絕不在推播當下生成
-- 讀取走 RLS（x-dating-map-pass），寫入走驗密碼的 SECURITY DEFINER RPC
-- 準確性靠資料庫把關：沒有出處（sources 空陣列、缺 title／url、不是 https）就寫不進來

-- 1. 出處格式檢查：1–5 筆 {title, url}，title 不可空白、url 必須是 https
create or replace function public.dating_map_story_sources_ok(p jsonb)
returns boolean
language sql
immutable
set search_path to 'public'
as $$
  select case
    when p is null or jsonb_typeof(p) <> 'array' then false
    when jsonb_array_length(p) not between 1 and 5 then false
    else not exists (
      select 1
      from jsonb_array_elements(p) as e
      where jsonb_typeof(e) <> 'object'
         or char_length(trim(coalesce(e ->> 'title', ''))) not between 1 and 60
         or coalesce(e ->> 'url', '') !~ '^https://[^[:space:]]+$'
         or char_length(e ->> 'url') > 900
    )
  end;
$$;

-- 2. 地點故事：一個地點一列
create table if not exists public.dating_map_place_stories (
  place_id bigint primary key references public.dating_map_places(id) on delete cascade,
  -- 卡片上那一句鉤子，「你知道嗎…」開頭
  teaser text not null check (char_length(trim(teaser)) between 1 and 60),
  -- 敘事口吻的故事（第二人稱，對兩個人說）
  story text not null check (char_length(trim(story)) between 1 and 350),
  fun_fact text check (fun_fact is null or char_length(trim(fun_fact)) between 1 and 120),
  sources jsonb not null check (public.dating_map_story_sources_ok(sources)),
  -- 誰寫的：seed:guide-stories、routine:weekly、阿康…
  written_by text not null check (char_length(trim(written_by)) between 1 and 40),
  -- 最後一次對照出處核對的時間
  checked_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.dating_map_place_stories enable row level security;

drop policy if exists dating_map_place_stories_read on public.dating_map_place_stories;
create policy dating_map_place_stories_read
  on public.dating_map_place_stories
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_place_stories to anon, authenticated;

-- 3. 懶人包故事線（選填）：把一天的各站串起來的開場
create table if not exists public.dating_map_guide_stories (
  guide_id bigint primary key references public.dating_map_guides(id) on delete cascade,
  intro text not null check (char_length(trim(intro)) between 1 and 200),
  sources jsonb not null check (public.dating_map_story_sources_ok(sources)),
  written_by text not null check (char_length(trim(written_by)) between 1 and 40),
  checked_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.dating_map_guide_stories enable row level security;

drop policy if exists dating_map_guide_stories_read on public.dating_map_guide_stories;
create policy dating_map_guide_stories_read
  on public.dating_map_guide_stories
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_guide_stories to anon, authenticated;

-- 4. 寫入 RPC：新增或整筆覆寫；出處空的直接拒絕（不靠 CHECK 的英文錯誤訊息）
create or replace function public.dating_map_save_place_story(
  p_passphrase text,
  p_place_id bigint,
  p_teaser text,
  p_story text,
  p_fun_fact text,
  p_sources jsonb,
  p_written_by text
)
returns public.dating_map_place_stories
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_row public.dating_map_place_stories;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_place_id is null or not exists (select 1 from public.dating_map_places where id = p_place_id) then
    raise exception '找不到這個地點';
  end if;
  if p_sources is null or jsonb_typeof(p_sources) <> 'array' or jsonb_array_length(p_sources) = 0 then
    raise exception '沒有出處就不寫故事';
  end if;
  if not public.dating_map_story_sources_ok(p_sources) then
    raise exception '出處格式不對：每筆要有 title 與 https 的 url，最多 5 筆';
  end if;

  insert into public.dating_map_place_stories as s
    (place_id, teaser, story, fun_fact, sources, written_by, checked_at, updated_at)
  values (
    p_place_id,
    trim(p_teaser),
    trim(p_story),
    nullif(trim(coalesce(p_fun_fact, '')), ''),
    p_sources,
    trim(coalesce(p_written_by, '')),
    now(),
    now()
  )
  on conflict (place_id) do update set
    teaser = excluded.teaser,
    story = excluded.story,
    fun_fact = excluded.fun_fact,
    sources = excluded.sources,
    written_by = excluded.written_by,
    checked_at = excluded.checked_at,
    updated_at = excluded.updated_at
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.dating_map_save_place_story(text, bigint, text, text, text, jsonb, text) from public;
grant execute on function public.dating_map_save_place_story(text, bigint, text, text, text, jsonb, text) to anon, authenticated;

create or replace function public.dating_map_save_guide_story(
  p_passphrase text,
  p_guide_id bigint,
  p_intro text,
  p_sources jsonb,
  p_written_by text
)
returns public.dating_map_guide_stories
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_row public.dating_map_guide_stories;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_guide_id is null or not exists (select 1 from public.dating_map_guides where id = p_guide_id) then
    raise exception '找不到這條懶人包';
  end if;
  if p_sources is null or jsonb_typeof(p_sources) <> 'array' or jsonb_array_length(p_sources) = 0 then
    raise exception '沒有出處就不寫故事';
  end if;
  if not public.dating_map_story_sources_ok(p_sources) then
    raise exception '出處格式不對：每筆要有 title 與 https 的 url，最多 5 筆';
  end if;

  insert into public.dating_map_guide_stories as s
    (guide_id, intro, sources, written_by, checked_at, updated_at)
  values (p_guide_id, trim(p_intro), p_sources, trim(coalesce(p_written_by, '')), now(), now())
  on conflict (guide_id) do update set
    intro = excluded.intro,
    sources = excluded.sources,
    written_by = excluded.written_by,
    checked_at = excluded.checked_at,
    updated_at = excluded.updated_at
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.dating_map_save_guide_story(text, bigint, text, jsonb, text) from public;
grant execute on function public.dating_map_save_guide_story(text, bigint, text, jsonb, text) to anon, authenticated;

-- 發現故事寫錯時下架（地點本身不動）
create or replace function public.dating_map_delete_place_story(p_passphrase text, p_place_id bigint)
returns void
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  delete from public.dating_map_place_stories where place_id = p_place_id;
end;
$$;

revoke all on function public.dating_map_delete_place_story(text, bigint) from public;
grant execute on function public.dating_map_delete_place_story(text, bigint) to anon, authenticated;

-- 5. 開著的網頁即時重讀（寫 dating_map_sync）
drop trigger if exists dating_map_place_stories_touch_sync on public.dating_map_place_stories;
create trigger dating_map_place_stories_touch_sync
  after insert or update or delete on public.dating_map_place_stories
  for each statement execute function public.dating_map_touch_sync();

drop trigger if exists dating_map_guide_stories_touch_sync on public.dating_map_guide_stories;
create trigger dating_map_guide_stories_touch_sync
  after insert or update or delete on public.dating_map_guide_stories
  for each statement execute function public.dating_map_touch_sync();
