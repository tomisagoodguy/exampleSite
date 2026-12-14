-- 你們都想去：兩人都對同一條懶人包按了 ❤️ 喜歡或 📌 收藏，才各推一則「💞 你們都想去」，問要不要這週末就去（change: both-want-match）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 前置：先跑過 dating_map_daily_outing.sql
-- 順序：整份執行本檔 → 部署 line-webhook。反過來時 bot 呼叫不到 RPC，只記 log、照常回「記下了」，不會通知

-- 1. 配對過的懶人包：同一條、同一對人只通知一次（people 是兩人名字排序後用 | 接起來）
create table if not exists public.dating_map_outing_matches (
  guide_id bigint not null references public.dating_map_guides(id) on delete cascade,
  people text not null check (char_length(people) between 3 and 81),
  matched_at timestamptz not null default now(),
  primary key (guide_id, people)
);
alter table public.dating_map_outing_matches enable row level security;
revoke all on public.dating_map_outing_matches from anon, authenticated;

-- 2. 按完喜歡或收藏後呼叫：找 p_days 天內也按過同一條的另一個人，第一次配對才回一列（之後重按不再回）
create or replace function public.dating_map_outing_match(
  p_passphrase text,
  p_person text,
  p_guide_id bigint,
  p_days integer default 30
)
returns table(partner text, title text)
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
  v_title text;
  r record;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if char_length(v_person) not between 1 and 40 or p_guide_id is null then
    raise exception '參數不合法';
  end if;
  -- 自己真的按過才算
  if not exists (
    select 1 from public.dating_map_outing_log l
    where l.person = v_person and l.guide_id = p_guide_id
      and greatest(coalesce(l.liked_at, '-infinity'), coalesce(l.saved_at, '-infinity')) >= v_since
  ) then
    return;
  end if;
  select g.title into v_title from public.dating_map_guides g where g.id = p_guide_id;
  for r in
    select distinct trim(l.person) as other
    from public.dating_map_outing_log l
    where l.guide_id = p_guide_id
      and trim(l.person) <> v_person
      and greatest(coalesce(l.liked_at, '-infinity'), coalesce(l.saved_at, '-infinity')) >= v_since
  loop
    insert into public.dating_map_outing_matches (guide_id, people)
    values (p_guide_id, least(v_person, r.other) || '|' || greatest(v_person, r.other))
    on conflict do nothing;
    if found then
      partner := r.other;
      title := v_title;
      return next;
    end if;
  end loop;
end;
$$;
revoke all on function public.dating_map_outing_match(text, text, bigint, integer) from public;
grant execute on function public.dating_map_outing_match(text, text, bigint, integer) to anon, authenticated;
