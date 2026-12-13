-- 🕵️ 寶寶的偏好偵探：二選一投票表、寫入 RPC、每人喜好 view（change: taste-detective）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 讀取走 RLS（x-dating-map-pass），寫入一律走驗密碼的 SECURITY DEFINER RPC
-- 網頁只在打開懶人包分頁時讀 view（5 分鐘內不重讀），不需要即時同步，所以投票表不掛 dating_map_touch_sync

-- 1. 二選一投票（一列＝某人在某局第幾題，從兩條懶人包選了一條）
--    axis 是這題要分辨的軸：mountain_city 山／城市、indoor_outdoor 室內／戶外、quiet_lively 安靜／熱鬧、
--    eat_stroll 吃／逛、near_far 近／遠、free_paid 免費／花錢；同一局同一題重按會覆寫，不會重複算
create table if not exists public.dating_map_taste_votes (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  person text not null check (char_length(trim(person)) between 1 and 40),
  game_id text not null check (game_id ~ '^[a-z0-9]{6}$'),
  round smallint not null check (round between 1 and 9),
  axis text not null check (axis in ('mountain_city', 'indoor_outdoor', 'quiet_lively', 'eat_stroll', 'near_far', 'free_paid')),
  winner_guide_id bigint not null references public.dating_map_guides(id) on delete cascade,
  loser_guide_id bigint not null references public.dating_map_guides(id) on delete cascade,
  source text not null default 'line' check (source in ('line', 'web')),
  check (winner_guide_id <> loser_guide_id),
  unique (person, game_id, round)
);

create index if not exists dating_map_taste_votes_person_idx
  on public.dating_map_taste_votes (person, created_at desc);

create index if not exists dating_map_taste_votes_winner_idx
  on public.dating_map_taste_votes (winner_guide_id);

create index if not exists dating_map_taste_votes_loser_idx
  on public.dating_map_taste_votes (loser_guide_id);

alter table public.dating_map_taste_votes enable row level security;

drop policy if exists dating_map_taste_votes_read on public.dating_map_taste_votes;
create policy dating_map_taste_votes_read
  on public.dating_map_taste_votes
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_taste_votes to anon, authenticated;

-- 2. 寫入一題的選擇（LINE webhook 按「選這個」時呼叫）；同一人同一局同一題重按就覆寫
create or replace function public.dating_map_taste_vote(
  p_passphrase text,
  p_person text,
  p_game_id text,
  p_round integer,
  p_axis text,
  p_winner bigint,
  p_loser bigint,
  p_source text default 'line'
)
returns bigint
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_id bigint;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if char_length(v_person) not between 1 and 40 then
    raise exception '投票者不合法';
  end if;
  if p_game_id is null or p_game_id !~ '^[a-z0-9]{6}$' then
    raise exception '局號不合法';
  end if;
  if p_round is null or p_round not between 1 and 9 then
    raise exception '題號不合法';
  end if;
  if p_axis is null or p_axis not in ('mountain_city', 'indoor_outdoor', 'quiet_lively', 'eat_stroll', 'near_far', 'free_paid') then
    raise exception '題目軸不合法';
  end if;
  if p_winner is null or p_loser is null or p_winner = p_loser then
    raise exception '兩條懶人包不合法';
  end if;
  if (select count(*) from public.dating_map_guides where id in (p_winner, p_loser)) <> 2 then
    raise exception '找不到懶人包';
  end if;

  insert into public.dating_map_taste_votes (person, game_id, round, axis, winner_guide_id, loser_guide_id, source)
  values (v_person, p_game_id, p_round::smallint, p_axis, p_winner, p_loser, coalesce(nullif(p_source, ''), 'line'))
  on conflict (person, game_id, round) do update
    set axis = excluded.axis,
        winner_guide_id = excluded.winner_guide_id,
        loser_guide_id = excluded.loser_guide_id,
        created_at = now()
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.dating_map_taste_vote(text, text, text, integer, text, bigint, bigint, text) from public;
grant execute on function public.dating_map_taste_vote(text, text, text, integer, text, bigint, bigint, text) to anon, authenticated;

-- 3. 每人喜好 view（security_invoker）：每人 × 16 個 key（9 地點分類＋3 場景＋4 個正負軸）
--    正負軸：indoor（＋室內／－戶外）、cheap（＋免費／－花錢）、near（＋15 公里內／－30 公里外，從士林算）、
--    quiet（＋安靜：museum/cafe/scenery/walk/stay 多／－熱鬧：food/shop/diy 多）
--    懶人包特徵與 line-webhook/taste.ts guideFeatures 同一套門檻，改一邊要兩邊一起改
--    線索與加權（再乘半衰期 75 天的時間衰減 0.5 ^ (天數 / 75)）：
--      二選一：贏的特徵 − 輸的特徵；這題的軸 ×1，其他順帶不同的 ×0.3
--      按讚 liked_by（自己提案的不重複算）：想做清單（proposed/confirmed，LINE「想去」）×0.8，其他 ×0.5；時間用地點 updated_at（沒有按讚時間，近似）
--      提案 proposed_by：地點、懶人包 ×0.7
--      回饋 feedback_by：loved +2／ok +1／meh −1（同一次回饋去重，同 dating_map_taste）
--      換一個：被換掉的推薦對那位要推薦的人 ×(−0.5)
--    raw＝衰減後加總，weight＝raw / (|raw| + 3)；recent＝30 天內未衰減加總（看最近升溫）
--    evidence＝各來源 [正向筆數, 負向筆數]；person_events＝這人有幾件線索（一題、一個讚、一次回饋各算一件）
--    confidence＝least(1, person_events / 12)
create or replace view public.dating_map_taste_person
with (security_invoker = true)
as
with keys(key, kind) as (
  values
    ('food', 'category'),
    ('cafe', 'category'),
    ('shop', 'category'),
    ('walk', 'category'),
    ('museum', 'category'),
    ('diy', 'category'),
    ('scenery', 'category'),
    ('stay', 'category'),
    ('quest', 'category'),
    ('mountain', 'scene'),
    ('sea', 'scene'),
    ('city', 'scene'),
    ('indoor', 'axis'),
    ('cheap', 'axis'),
    ('near', 'axis'),
    ('quiet', 'axis')
),
axis_keys(axis, key) as (
  values
    ('mountain_city', 'mountain'),
    ('mountain_city', 'city'),
    ('indoor_outdoor', 'indoor'),
    ('quiet_lively', 'quiet'),
    ('eat_stroll', 'food'),
    ('eat_stroll', 'cafe'),
    ('eat_stroll', 'shop'),
    ('eat_stroll', 'walk'),
    ('eat_stroll', 'museum'),
    ('near_far', 'near'),
    ('free_paid', 'cheap')
),
stop_places as (
  select
    s.guide_id,
    p.category,
    p.is_indoor,
    s.cost,
    case
      when p.lat is not null and p.lng is not null then
        6371 * 2 * asin(sqrt(
          power(sin(radians(p.lat - 25.0936) / 2), 2)
          + cos(radians(25.0936)) * cos(radians(p.lat)) * power(sin(radians(p.lng - 121.5262) / 2), 2)
        ))
    end as km
  from public.dating_map_guide_stops s
  left join public.dating_map_places p on p.id = s.place_id
),
guide_stats as (
  select
    sp.guide_id,
    count(*) as n_stops,
    count(sp.category) as n_cat,
    count(sp.is_indoor) as n_ind,
    count(*) filter (where sp.is_indoor) as n_in,
    count(*) filter (where sp.category in ('museum', 'cafe', 'scenery', 'walk', 'stay')) as n_quiet,
    count(*) filter (where sp.category in ('food', 'shop', 'diy')) as n_lively,
    coalesce(bool_or(sp.category in ('stay', 'diy')), false) as has_paid_cat,
    coalesce(bool_or(coalesce(trim(sp.cost), '') <> '' and position('免費' in sp.cost) = 0), false) as has_cost,
    max(sp.km) as max_km
  from stop_places sp
  group by sp.guide_id
),
guide_features as (
  select distinct sp.guide_id, sp.category as key, 1::numeric as val
  from stop_places sp
  where sp.category is not null
  union all
  select distinct g.id, sc, 1::numeric
  from public.dating_map_guides g
  cross join lateral unnest(coalesce(g.scenes, '{}')) as sc
  where sc in ('mountain', 'sea', 'city')
  union all
  select gs.guide_id, 'indoor', case when gs.n_in * 2 >= gs.n_ind then 1::numeric else -1::numeric end
  from guide_stats gs
  where gs.n_ind > 0
  union all
  select gs.guide_id, 'cheap', case when gs.has_paid_cat or gs.has_cost then -1::numeric else 1::numeric end
  from guide_stats gs
  where gs.n_stops > 0
  union all
  select gs.guide_id, 'near', case when gs.max_km < 15 then 1::numeric else -1::numeric end
  from guide_stats gs
  where gs.max_km is not null and (gs.max_km < 15 or gs.max_km > 30)
  union all
  select gs.guide_id, 'quiet', round((gs.n_quiet - gs.n_lively)::numeric / gs.n_cat, 2)
  from guide_stats gs
  where gs.n_cat > 0 and gs.n_quiet <> gs.n_lively
),
place_features as (
  select p.id as place_id, p.category as key, 1::numeric as val
  from public.dating_map_places p
  where p.category is not null
  union all
  select p.id, 'indoor', case when p.is_indoor then 1::numeric else -1::numeric end
  from public.dating_map_places p
  where p.is_indoor is not null
  union all
  select p.id, 'quiet', case when p.category in ('museum', 'cafe', 'scenery', 'walk', 'stay') then 1::numeric else -1::numeric end
  from public.dating_map_places p
  where p.category in ('museum', 'cafe', 'scenery', 'walk', 'stay', 'food', 'shop', 'diy')
  union all
  select p.id, 'near', case when d.km < 15 then 1::numeric else -1::numeric end
  from public.dating_map_places p
  cross join lateral (
    select 6371 * 2 * asin(sqrt(
      power(sin(radians(p.lat - 25.0936) / 2), 2)
      + cos(radians(25.0936)) * cos(radians(p.lat)) * power(sin(radians(p.lng - 121.5262) / 2), 2)
    )) as km
  ) d
  where p.lat is not null and p.lng is not null and (d.km < 15 or d.km > 30)
),
vote_feats as (
  select v.id, v.person, v.axis, v.created_at, gf.key, gf.val as w_val, 0::numeric as l_val
  from public.dating_map_taste_votes v
  join guide_features gf on gf.guide_id = v.winner_guide_id
  union all
  select v.id, v.person, v.axis, v.created_at, gf.key, 0::numeric, gf.val
  from public.dating_map_taste_votes v
  join guide_features gf on gf.guide_id = v.loser_guide_id
),
vote_signals as (
  select
    vf.person,
    'vote'::text as src,
    'v' || vf.id as event_id,
    vf.created_at as at,
    vf.key,
    (sum(vf.w_val) - sum(vf.l_val))
      * case
          when exists (select 1 from axis_keys ak where ak.axis = vf.axis and ak.key = vf.key) then 1::numeric
          else 0.3::numeric
        end as delta
  from vote_feats vf
  group by vf.id, vf.person, vf.axis, vf.created_at, vf.key
),
like_signals as (
  select
    who as person,
    'like'::text as src,
    'l' || p.id as event_id,
    coalesce(p.updated_at, p.created_at) as at,
    pf.key,
    pf.val * case when p.status in ('proposed', 'confirmed') then 0.8::numeric else 0.5::numeric end as delta
  from public.dating_map_places p
  cross join lateral unnest(coalesce(p.liked_by, '{}')) as who
  join place_features pf on pf.place_id = p.id
  where char_length(trim(coalesce(who, ''))) between 1 and 40
    -- 自己提案又自己按讚的只算提案一次
    and trim(who) is distinct from trim(p.proposed_by)
),
proposal_signals as (
  select
    trim(p.proposed_by) as person,
    'proposal'::text as src,
    'pp' || p.id as event_id,
    p.created_at as at,
    pf.key,
    pf.val * 0.7::numeric as delta
  from public.dating_map_places p
  join place_features pf on pf.place_id = p.id
  where char_length(trim(coalesce(p.proposed_by, ''))) between 1 and 40
  union all
  select
    trim(g.proposed_by),
    'proposal',
    'gp' || g.id,
    g.created_at,
    gf.key,
    gf.val * 0.7::numeric
  from public.dating_map_guides g
  join guide_features gf on gf.guide_id = g.id
  where char_length(trim(coalesce(g.proposed_by, ''))) between 1 and 40
),
feedback_events as (
  select distinct on (
    l.guide_id,
    case when l.feedback_at is not null then l.feedback_at::text else l.id::text end,
    coalesce(l.feedback_by, '')
  )
    l.id,
    trim(l.feedback_by) as person,
    l.guide_id,
    coalesce(l.feedback_at, l.created_at) as at,
    case l.feedback
      when 'loved' then 2::numeric
      when 'ok' then 1::numeric
      else -1::numeric
    end as rating
  from public.dating_map_outing_log l
  where l.feedback in ('loved', 'ok', 'meh')
    and char_length(trim(coalesce(l.feedback_by, ''))) between 1 and 40
  order by
    l.guide_id,
    case when l.feedback_at is not null then l.feedback_at::text else l.id::text end,
    coalesce(l.feedback_by, ''),
    l.id
),
feedback_signals as (
  select fe.person, 'feedback'::text as src, 'f' || fe.id as event_id, fe.at, gf.key, gf.val * fe.rating as delta
  from feedback_events fe
  join guide_features gf on gf.guide_id = fe.guide_id
),
swap_signals as (
  select
    trim(l.person) as person,
    'swap'::text as src,
    's' || l.id as event_id,
    r.created_at as at,
    gf.key,
    gf.val * -0.5::numeric as delta
  from public.dating_map_outing_log l
  join lateral (
    select min(r0.created_at) as created_at
    from public.dating_map_outing_log r0
    where r0.replaced_log_id = l.id
  ) r on r.created_at is not null
  join guide_features gf on gf.guide_id = l.guide_id
),
signals as (
  select s.*,
    s.delta * power(0.5::numeric, (extract(epoch from (now() - s.at)) / 86400.0 / 75.0)::numeric) as decayed
  from (
    select * from vote_signals
    union all select * from like_signals
    union all select * from proposal_signals
    union all select * from feedback_signals
    union all select * from swap_signals
  ) s
  where s.delta <> 0 and s.key is not null
),
by_src as (
  select
    person,
    key,
    src,
    sum(decayed) as raw_s,
    coalesce(sum(delta) filter (where at >= now() - interval '30 days'), 0) as recent_s,
    count(*) filter (where delta > 0) as pos_n,
    count(*) filter (where delta < 0) as neg_n,
    max(at) as last_at
  from signals
  group by person, key, src
),
agg as (
  select
    person,
    key,
    sum(raw_s) as raw,
    sum(recent_s) as recent,
    sum(pos_n + neg_n)::integer as evidence_n,
    jsonb_object_agg(src, jsonb_build_array(pos_n, neg_n)) as evidence,
    max(last_at) as last_at
  from by_src
  group by person, key
),
person_src as (
  select person, src, count(distinct event_id) as n
  from signals
  group by person, src
),
persons as (
  select
    person,
    sum(n)::integer as person_events,
    jsonb_object_agg(src, n) as person_sources
  from person_src
  group by person
)
select
  p.person,
  k.key,
  k.kind,
  round(coalesce(a.raw, 0), 3) as raw,
  round(coalesce(a.raw, 0) / (abs(coalesce(a.raw, 0)) + 3), 3) as weight,
  round(coalesce(a.recent, 0), 3) as recent,
  coalesce(a.evidence_n, 0) as evidence_n,
  coalesce(a.evidence, '{}'::jsonb) as evidence,
  a.last_at,
  p.person_events,
  p.person_sources,
  round(least(1::numeric, p.person_events / 12.0), 2) as confidence
from persons p
cross join keys k
left join agg a on a.person = p.person and a.key = k.key
where current_user not in ('anon', 'authenticated')
   or (select public.dating_map_request_authorized());

grant select on public.dating_map_taste_person to anon, authenticated;
