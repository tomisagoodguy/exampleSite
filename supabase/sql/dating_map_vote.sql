-- 🗳️ 意見不同時投票（change: night-check-vote）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 兩人最近按 ❤️／📌 的路線不一樣時，各拿自己最想去的一條出來，兩個人各按一次：
--   選一樣＝直接決定；不一樣＝聽「輪到的人」，決定後換對方（輪流的人存在 dating_map_settings.vote_turn）
-- 開票、投票、決定都在這裡算，LINE 與網頁（經 line-webhook /web）呼叫同一組 RPC，規則只有一份
-- 讀取走 RLS（x-dating-map-pass），寫入一律走驗密碼的 SECURITY DEFINER RPC
-- 前置：先跑過 dating_map_daily_outing.sql（❤️／📌 欄位）與 dating_map_both_want.sql
-- 順序：整份執行本檔 → 部署 line-webhook → 最後才建第 6 節的 cron（檔尾註解）

-- 1. 一輪投票：一個週末（target_date＝那個週六）同時只有一輪開著
create table if not exists public.dating_map_votes (
  id bigint generated always as identity primary key,
  target_date date not null,
  option_a bigint not null references public.dating_map_guides(id) on delete cascade,
  option_b bigint not null references public.dating_map_guides(id) on delete cascade,
  a_by text check (a_by is null or char_length(trim(a_by)) between 1 and 40),
  b_by text check (b_by is null or char_length(trim(b_by)) between 1 and 40),
  votes jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'decided', 'cancelled')),
  winner bigint references public.dating_map_guides(id) on delete set null,
  decided_how text check (decided_how is null or decided_how in ('agree', 'turn')),
  turn_person text check (turn_person is null or char_length(trim(turn_person)) between 1 and 40),
  created_by text check (created_by is null or char_length(trim(created_by)) between 1 and 40),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (option_a <> option_b)
);
create unique index if not exists dating_map_votes_one_open on public.dating_map_votes (target_date) where status = 'open';

alter table public.dating_map_votes enable row level security;

drop policy if exists dating_map_votes_read on public.dating_map_votes;
create policy dating_map_votes_read
  on public.dating_map_votes
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_votes to anon, authenticated;

drop trigger if exists dating_map_votes_touch_sync on public.dating_map_votes;
create trigger dating_map_votes_touch_sync
  after insert or update or delete on public.dating_map_votes
  for each statement execute function public.dating_map_touch_sync();

-- 2. 誰投票、這次輪到誰（不一樣時聽誰的）；沒設＝阿康、小黃，第一次輪到小黃
insert into public.dating_map_settings (key, value) values ('vote_people', '["阿康","小黃"]'::jsonb) on conflict (key) do nothing;
insert into public.dating_map_settings (key, value) values ('vote_turn', '"小黃"'::jsonb) on conflict (key) do nothing;

create or replace function public.dating_map_vote_people()
returns text[]
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce(
    (select array_agg(x order by ord)
       from dating_map_settings s, jsonb_array_elements_text(s.value) with ordinality as t(x, ord)
      where s.key = 'vote_people' and jsonb_typeof(s.value) = 'array'),
    array['阿康', '小黃']
  );
$$;
revoke all on function public.dating_map_vote_people() from public;

create or replace function public.dating_map_vote_next_turn()
returns text
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce(
    (select s.value #>> '{}' from dating_map_settings s
      where s.key = 'vote_turn' and jsonb_typeof(s.value) = 'string'
        and (s.value #>> '{}') = any (public.dating_map_vote_people())),
    (public.dating_map_vote_people())[2],
    (public.dating_map_vote_people())[1]
  );
$$;
revoke all on function public.dating_map_vote_next_turn() from public;

-- 3. 每個人最想去的路線：30 天內按過 ❤️ 或 📌 的（📌 比 ❤️ 優先、再看最近），
--    排除 60 天內已經選去過的（👍 就去這條）與 30 天內投票選出來的
create or replace function public.dating_map_vote_wants(p_person text)
returns table(guide_id bigint, title text, wanted_at timestamptz, saved boolean)
language sql
stable
security definer
set search_path to 'public'
as $$
  with mine as (
    select l.guide_id,
           max(greatest(coalesce(l.liked_at, '-infinity'), coalesce(l.saved_at, '-infinity'))) as wanted_at,
           bool_or(l.saved_at is not null) as saved
    from dating_map_outing_log l
    where trim(l.person) = trim(p_person)
      and greatest(coalesce(l.liked_at, '-infinity'), coalesce(l.saved_at, '-infinity')) >= now() - interval '30 days'
    group by l.guide_id
  )
  select m.guide_id, g.title, m.wanted_at, m.saved
  from mine m
  join dating_map_guides g on g.id = m.guide_id
  where not exists (
      select 1 from dating_map_outing_log p
      where p.guide_id = m.guide_id and p.picked_at is not null
        and p.target_date between current_date - 60 and current_date
    )
    and not exists (
      select 1 from dating_map_votes v
      where v.winner = m.guide_id and v.status = 'decided' and v.decided_at >= now() - interval '30 days'
    )
  order by m.saved desc, m.wanted_at desc, m.guide_id;
$$;
revoke all on function public.dating_map_vote_wants(text) from public;

-- 4. 一輪投票整理成 jsonb（LINE 卡片與網頁都吃這個格式）
create or replace function public.dating_map_vote_json(p_id bigint)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  select jsonb_build_object(
    'ok', true,
    'id', v.id,
    'target_date', v.target_date,
    'status', v.status,
    'option_a', v.option_a,
    'option_b', v.option_b,
    'a_title', ga.title,
    'b_title', gb.title,
    'a_by', v.a_by,
    'b_by', v.b_by,
    'votes', v.votes,
    'winner', v.winner,
    'winner_title', gw.title,
    'decided_how', v.decided_how,
    'turn_person', v.turn_person,
    'next_turn', public.dating_map_vote_next_turn(),
    'people', to_jsonb(public.dating_map_vote_people()),
    'created_by', v.created_by,
    'created_at', v.created_at,
    'decided_at', v.decided_at
  )
  from dating_map_votes v
  join dating_map_guides ga on ga.id = v.option_a
  join dating_map_guides gb on gb.id = v.option_b
  left join dating_map_guides gw on gw.id = v.winner
  where v.id = p_id;
$$;
revoke all on function public.dating_map_vote_json(bigint) from public;

-- 5a. 開一輪：那個週末已經有開著或決定好的就回那一輪（existing: true）；
--     兩人有同一條都想去＝不用投票（reason both_want，交給「💞 你們都想去」）；有人沒按過任何路線＝reason need_both
create or replace function public.dating_map_vote_start(
  p_passphrase text,
  p_target_date date,
  p_by text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_people text[] := public.dating_map_vote_people();
  v_by text := nullif(trim(coalesce(p_by, '')), '');
  v_id bigint;
  v_a record;
  v_b record;
  v_both record;
  v_missing text[] := '{}';
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_target_date is null or p_target_date < current_date then
    raise exception '日期不合法';
  end if;
  if v_by is not null and char_length(v_by) > 40 then
    raise exception '開票的人不合法';
  end if;
  if coalesce(array_length(v_people, 1), 0) <> 2 then
    raise exception '投票要剛好兩個人';
  end if;

  select v.id into v_id from dating_map_votes v
  where v.target_date = p_target_date and v.status in ('open', 'decided')
  order by (v.status = 'open') desc, v.created_at desc
  limit 1;
  if v_id is not null then
    return public.dating_map_vote_json(v_id) || jsonb_build_object('existing', true);
  end if;

  -- 兩個人都想去的同一條：直接去，不用投
  select w1.guide_id, w1.title into v_both
  from public.dating_map_vote_wants(v_people[1]) w1
  join public.dating_map_vote_wants(v_people[2]) w2 on w2.guide_id = w1.guide_id
  order by greatest(w1.wanted_at, w2.wanted_at) desc
  limit 1;
  if v_both.guide_id is not null then
    return jsonb_build_object('ok', false, 'reason', 'both_want', 'guide_id', v_both.guide_id, 'title', v_both.title);
  end if;

  select * into v_a from public.dating_map_vote_wants(v_people[1]) limit 1;
  select * into v_b from public.dating_map_vote_wants(v_people[2]) limit 1;
  if v_a.guide_id is null then v_missing := v_missing || v_people[1]; end if;
  if v_b.guide_id is null then v_missing := v_missing || v_people[2]; end if;
  if cardinality(v_missing) > 0 then
    return jsonb_build_object('ok', false, 'reason', 'need_both', 'missing', to_jsonb(v_missing));
  end if;

  insert into dating_map_votes (target_date, option_a, option_b, a_by, b_by, created_by)
  values (p_target_date, v_a.guide_id, v_b.guide_id, v_people[1], v_people[2], v_by)
  returning id into v_id;
  return public.dating_map_vote_json(v_id) || jsonb_build_object('existing', false);
end;
$$;
revoke all on function public.dating_map_vote_start(text, date, text) from public;
grant execute on function public.dating_map_vote_start(text, date, text) to anon, authenticated;

-- 5b. 投一票（可改票，決定前都能改）：兩人都投了就決定；不一樣聽輪到的人，再把輪次換給對方。
--     決定後兩個人都記一筆「👍 就去這條」（dating_map_outing_pick），出發前一晚檢查與週一回饋就看得到
create or replace function public.dating_map_vote_cast(
  p_passphrase text,
  p_vote_id bigint,
  p_person text,
  p_choice text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_people text[] := public.dating_map_vote_people();
  v_person text := trim(coalesce(p_person, ''));
  v_vote dating_map_votes%rowtype;
  v_votes jsonb;
  v_turn text;
  v_winner bigint;
  v_how text;
  v_other text;
  v_p text;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if not (v_person = any (v_people)) then
    raise exception '只有 % 可以投票', array_to_string(v_people, '、');
  end if;
  if p_choice not in ('a', 'b') then
    raise exception '選項不合法';
  end if;

  select * into v_vote from dating_map_votes where id = p_vote_id for update;
  if v_vote.id is null then
    raise exception '找不到這輪投票';
  end if;
  if v_vote.status <> 'open' then
    return public.dating_map_vote_json(v_vote.id) || jsonb_build_object('already', true);
  end if;

  v_votes := v_vote.votes || jsonb_build_object(v_person, p_choice);

  if (select count(*) from unnest(v_people) p where v_votes ? p) < cardinality(v_people) then
    update dating_map_votes set votes = v_votes where id = v_vote.id;
    return public.dating_map_vote_json(v_vote.id) || jsonb_build_object('already', false);
  end if;

  if v_votes ->> v_people[1] = v_votes ->> v_people[2] then
    v_how := 'agree';
    v_turn := null;
    v_winner := case when v_votes ->> v_people[1] = 'a' then v_vote.option_a else v_vote.option_b end;
  else
    v_how := 'turn';
    v_turn := public.dating_map_vote_next_turn();
    v_winner := case when v_votes ->> v_turn = 'a' then v_vote.option_a else v_vote.option_b end;
    v_other := (select p from unnest(v_people) p where p <> v_turn limit 1);
    insert into dating_map_settings (key, value) values ('vote_turn', to_jsonb(v_other))
    on conflict (key) do update set value = excluded.value, updated_at = now();
  end if;

  update dating_map_votes
  set votes = v_votes, status = 'decided', winner = v_winner, decided_how = v_how, turn_person = v_turn, decided_at = now()
  where id = v_vote.id;

  foreach v_p in array v_people loop
    perform public.dating_map_outing_pick(p_passphrase, v_p, v_winner, v_vote.target_date, null);
  end loop;

  return public.dating_map_vote_json(v_vote.id) || jsonb_build_object('already', false);
end;
$$;
revoke all on function public.dating_map_vote_cast(text, bigint, text, text) from public;
grant execute on function public.dating_map_vote_cast(text, bigint, text, text) to anon, authenticated;

-- 5c. 取消開著的那輪（改主意、這週不出門）
create or replace function public.dating_map_vote_cancel(p_passphrase text, p_vote_id bigint)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_count integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  update dating_map_votes set status = 'cancelled' where id = p_vote_id and status = 'open';
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;
revoke all on function public.dating_map_vote_cancel(text, bigint) from public;
grant execute on function public.dating_map_vote_cancel(text, bigint) to anon, authenticated;

-- 5d. 網頁與 LINE 看目前這輪（最近一個還沒過的週末，開著的優先）；沒有回 null
create or replace function public.dating_map_vote_current(p_passphrase text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_id bigint;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  select v.id into v_id from dating_map_votes v
  where v.target_date >= current_date - 1 and v.status in ('open', 'decided')
  order by (v.status = 'open') desc, v.target_date, v.created_at desc
  limit 1;
  return case when v_id is null then null else public.dating_map_vote_json(v_id) end;
end;
$$;
revoke all on function public.dating_map_vote_current(text) from public;
grant execute on function public.dating_map_vote_current(text) to anon, authenticated;

-- 6. 排程（部署 line-webhook 之後才執行）：週四 20:15（台北）看這週末要不要開一輪，要就推給兩個人；
--    已經有人選好這週末去哪、兩人有同一條都想去、或有人還沒按過路線，就不開
-- select cron.schedule('line-weekend-vote', '15 12 * * 4', $cron$
--   select net.http_post(
--     url := 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/vote-start',
--     headers := jsonb_build_object('Content-Type', 'application/json', 'x-reminder-key',
--       (select decrypted_secret from vault.decrypted_secrets where name = 'line_reminder_key')),
--     body := '{}'::jsonb,
--     timeout_milliseconds := 55000
--   );
-- $cron$);
-- 停用：select cron.unschedule('line-weekend-vote');
