-- 每週去哪玩：整理懶人包時試過的文章紀錄（排程的記憶）
-- 每週排程開頭讀 dating_map_guide_source_stats 決定先搜哪些來源、跳過試過的網址，
-- 結束前把這次試過的每一篇寫進 dating_map_guide_articles。只由排程以 SQL 寫入，網頁不寫。

create table if not exists public.dating_map_guide_articles (
  id bigint generated always as identity primary key,
  url text not null unique,
  domain text not null,
  author text not null default '',
  title text,
  tried_on date not null default current_date,
  result text not null check (result in ('accepted', 'rejected')),
  reason text,
  guide_id bigint references public.dating_map_guides(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists dating_map_guide_articles_source on public.dating_map_guide_articles (domain, author);

alter table public.dating_map_guide_articles enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'dating_map_guide_articles' and policyname = 'dating_map_guide_articles_read') then
    create policy dating_map_guide_articles_read on public.dating_map_guide_articles
      for select using ((select public.dating_map_request_authorized()));
  end if;
end $$;

grant select on public.dating_map_guide_articles to anon, authenticated;

-- 各來源（網域＋作者）的成績：試幾篇、收幾篇、最近不收的原因
create or replace view public.dating_map_guide_source_stats
with (security_invoker = true) as
select
  domain,
  author,
  count(*)::int as tried,
  count(*) filter (where result = 'accepted')::int as accepted,
  round(count(*) filter (where result = 'accepted')::numeric / count(*), 2) as accept_rate,
  max(tried_on) as last_tried,
  max(tried_on) filter (where result = 'accepted') as last_accepted,
  (array_agg(reason order by tried_on desc) filter (where result = 'rejected' and reason is not null))[1:3] as recent_reject_reasons
from public.dating_map_guide_articles
group by domain, author;

grant select on public.dating_map_guide_source_stats to anon, authenticated;

-- 常打不開的網站：30 天內 2 次以上打不開、而且一篇都沒讀到過。每日收集開頭讀它，這些網站直接跳過；
-- 30 天後紀錄過期會自動再試一次，不用人工解除。
create or replace view public.dating_map_guide_blocked_domains
with (security_invoker = true) as
select domain, count(*)::int as failed, max(tried_on) as last_failed
from public.dating_map_guide_articles
where tried_on >= current_date - 30
group by domain
having count(*) >= 2 and bool_and(coalesce(reason, '') ~ '^(打不開|連不上)');

revoke all on public.dating_map_guide_blocked_domains from anon, authenticated;

-- 既有自動整理的懶人包補成已收紀錄
insert into public.dating_map_guide_articles (url, domain, title, tried_on, result, guide_id)
select g.source_url,
       regexp_replace(split_part(split_part(g.source_url, '://', 2), '/', 1), '^www\.', ''),
       g.title, g.created_at::date, 'accepted', g.id
from public.dating_map_guides g
where '🤖自動整理' = any(g.tags) and g.source_url is not null
on conflict (url) do nothing;
