-- Threads 旅遊貼文候選表：GitHub Actions 每週跑 scripts/threads_scrape.py 寫入，
-- 每週去哪玩排程第 4 節讀 view dating_map_threads_ideas 當找懶人包的點子來源。
-- 試過的貼文照舊寫進 dating_map_guide_articles（url 唯一），view 就不再列出，不需要另外標記狀態。
-- 只開帶密碼的 SELECT；寫入只走 RPC dating_map_save_threads_posts。

create table if not exists public.dating_map_threads_posts (
  id bigint generated always as identity primary key,
  post_id text not null unique,
  code text not null,
  url text not null unique,
  username text not null,
  text text not null,
  thread_text text not null default '',
  like_count integer not null default 0,
  reply_count integer not null default 0,
  image_count integer not null default 0,
  published_at timestamptz,
  found_by text not null check (found_by in ('search', 'account')),
  query text not null,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create index if not exists dating_map_threads_posts_recent on public.dating_map_threads_posts (published_at desc);

alter table public.dating_map_threads_posts enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'dating_map_threads_posts' and policyname = 'dating_map_threads_posts_read') then
    create policy dating_map_threads_posts_read on public.dating_map_threads_posts
      for select using ((select public.dating_map_request_authorized()));
  end if;
end $$;

grant select on public.dating_map_threads_posts to anon, authenticated;

-- 批次 upsert（以 post_id）：新貼文插入；已有的更新讚數、回覆數、文字與 last_seen，保留 first_seen。
-- 欄位不合格的那筆略過。每次順便刪掉 90 天沒再被抓到的貼文。回傳 {"saved": n, "skipped": n, "pruned": n}。
create or replace function public.dating_map_save_threads_posts(p_passphrase text, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_item jsonb;
  v_saved integer := 0;
  v_skipped integer := 0;
  v_pruned integer := 0;
  v_post_id text;
  v_code text;
  v_url text;
  v_username text;
  v_text text;
  v_found_by text;
  v_query text;
  v_published timestamptz;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception '貼文清單必須是陣列';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception '一次最多 100 篇';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_post_id := left(trim(coalesce(v_item->>'post_id', '')), 64);
    v_code := left(trim(coalesce(v_item->>'code', '')), 64);
    v_username := left(trim(coalesce(v_item->>'username', '')), 64);
    v_url := trim(coalesce(v_item->>'url', ''));
    v_text := left(trim(coalesce(v_item->>'text', '')), 4000);
    v_found_by := coalesce(v_item->>'found_by', '');
    v_query := left(trim(coalesce(v_item->>'query', '')), 80);
    begin
      v_published := (v_item->>'published_at')::timestamptz;
    exception when others then
      v_published := null;
    end;

    if v_post_id = '' or v_code = '' or v_username = '' or v_text = '' or v_query = ''
       or v_found_by not in ('search', 'account')
       or v_url <> 'https://www.threads.com/@' || v_username || '/post/' || v_code then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    insert into public.dating_map_threads_posts as t
      (post_id, code, url, username, text, thread_text, like_count, reply_count, image_count, published_at, found_by, query)
    values (
      v_post_id, v_code, v_url, v_username, v_text,
      left(coalesce(v_item->>'thread_text', ''), 4000),
      greatest(coalesce((v_item->>'like_count')::int, 0), 0),
      greatest(coalesce((v_item->>'reply_count')::int, 0), 0),
      greatest(coalesce((v_item->>'image_count')::int, 0), 0),
      v_published, v_found_by, v_query
    )
    on conflict (post_id) do update set
      text = excluded.text,
      thread_text = case when excluded.thread_text <> '' then excluded.thread_text else t.thread_text end,
      like_count = excluded.like_count,
      reply_count = excluded.reply_count,
      image_count = excluded.image_count,
      published_at = coalesce(excluded.published_at, t.published_at),
      last_seen = now();
    v_saved := v_saved + 1;
  end loop;

  delete from public.dating_map_threads_posts where last_seen < now() - interval '90 days';
  get diagnostics v_pruned = row_count;

  return jsonb_build_object('saved', v_saved, 'skipped', v_skipped, 'pruned', v_pruned);
end;
$$;

revoke all on function public.dating_map_save_threads_posts(text, jsonb) from public;
grant execute on function public.dating_map_save_threads_posts(text, jsonb) to anon, authenticated;

-- 排程用的點子清單：45 天內發的、還沒在來源記憶表試過的，讚多的在前。
-- author_stats 是這個 Threads 帳號在來源記憶表的成績（domain = 'threads.com'），沒試過是 null。
create or replace view public.dating_map_threads_ideas
with (security_invoker = true) as
select
  t.post_id,
  t.url,
  t.username,
  t.text,
  t.thread_text,
  t.like_count,
  t.reply_count,
  t.image_count,
  t.published_at,
  t.found_by,
  t.query,
  s.tried as author_tried,
  s.accepted as author_accepted
from public.dating_map_threads_posts t
left join public.dating_map_guide_source_stats s
  on s.domain = 'threads.com' and s.author = t.username
where t.published_at > now() - interval '45 days'
  and not exists (select 1 from public.dating_map_guide_articles a where a.url = t.url)
order by t.like_count desc;

grant select on public.dating_map_threads_ideas to anon, authenticated;
