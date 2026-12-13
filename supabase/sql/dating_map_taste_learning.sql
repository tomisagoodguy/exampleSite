-- 推薦自己學得更準：加分訊號、換一個只扣特點、兩人分開記取交集、時間衰減、情境偏好、每週準確度（change: taste-learning）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 前置：先跑過 dating_map_outing_feedback.sql、dating_map_taste_detective.sql
-- 讀取走 RLS（x-dating-map-pass），寫入一律走驗密碼的 SECURITY DEFINER RPC
-- 本檔含 DROP FUNCTION（換掉 dating_map_log_outing 的參數），請手動整份執行；要先跑完本檔再部署 line-webhook
--
-- 線索（每筆再乘半衰期 75 天的衰減 0.5 ^ (天數 / 75)，跟偵探 view 同一套）：
--   二選一、按讚、提案：跟 dating_map_taste_person 原本一樣
--   回饋 feedback_by：loved +2／ok +1／meh −1
--   選這條 picked_by（LINE 卡片「👍 就去這條」）：+1
--   真的出門（回饋不是「沒去」，或行程的站在出遊日前後被標「去過」）：+0.5，記在被推薦的那個人
--   換一個：被換掉那條的每個特徵 × −0.5 × (這條的值 − 全部懶人包的平均值)；
--     大部分路線都有的特徵（例如吃）幾乎不扣，少見的特徵（例如博物館）扣得多；戶外路線被換掉反而讓「室內」略升

-- 1. 推薦紀錄多記三件事：誰在什麼時候選了這條、推薦當下那天的天氣（wet 會下雨／dry）
alter table public.dating_map_outing_log add column if not exists picked_at timestamptz;
alter table public.dating_map_outing_log add column if not exists picked_by text
  check (picked_by is null or char_length(trim(picked_by)) between 1 and 40);
alter table public.dating_map_outing_log add column if not exists weather text
  check (weather is null or weather in ('wet', 'dry'));

create index if not exists dating_map_outing_log_person_guide_date_idx
  on public.dating_map_outing_log (person, guide_id, target_date);

-- 2. 寫入推薦紀錄：多一個 p_weather（不給就是 null）。舊的 6 個參數版本要先刪，否則 PostgREST 會分不出呼叫哪一個
drop function if exists public.dating_map_log_outing(text, text, bigint, date, text, bigint);

create or replace function public.dating_map_log_outing(
  p_passphrase text,
  p_kind text,
  p_guide_id bigint,
  p_target_date date,
  p_person text,
  p_replaced_log_id bigint default null,
  p_weather text default null
)
returns bigint
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_replaced_id bigint := p_replaced_log_id;
  v_weather text := case when p_weather in ('wet', 'dry') then p_weather end;
  v_id bigint;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_kind is null or p_kind not in ('weekly', 'suggest') then
    raise exception '推薦種類不合法';
  end if;
  if p_guide_id is null then
    raise exception '缺少懶人包編號';
  end if;
  if p_target_date is null then
    raise exception '缺少目標日期';
  end if;
  if char_length(v_person) not between 1 and 40 then
    raise exception '收件人不合法';
  end if;
  if v_replaced_id is not null
     and not exists (select 1 from public.dating_map_outing_log where id = v_replaced_id) then
    v_replaced_id := null;
  end if;

  insert into public.dating_map_outing_log (kind, guide_id, target_date, person, replaced_log_id, weather)
  values (p_kind, p_guide_id, p_target_date, v_person, v_replaced_id, v_weather)
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.dating_map_log_outing(text, text, bigint, date, text, bigint, text) from public;
grant execute on function public.dating_map_log_outing(text, text, bigint, date, text, bigint, text) to anon, authenticated;

-- 3. 選了這條（LINE 卡片「👍 就去這條」）：優先標卡片帶的那列，不是自己的就找自己同懶人包同日期最新一列，
--    都沒有（例如對方推播卡片被轉給自己）就補一列 suggest；已經選過的不改時間。回傳懶人包標題
create or replace function public.dating_map_outing_pick(
  p_passphrase text,
  p_person text,
  p_guide_id bigint,
  p_target_date date,
  p_log_id bigint default null
)
returns text
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_id bigint;
  v_title text;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if char_length(v_person) not between 1 and 40 then
    raise exception '選擇者不合法';
  end if;
  if p_guide_id is null or p_target_date is null then
    raise exception '缺少懶人包或日期';
  end if;

  select g.title into v_title from public.dating_map_guides g where g.id = p_guide_id;
  if v_title is null then
    raise exception '找不到懶人包';
  end if;

  if p_log_id is not null then
    select l.id into v_id
    from public.dating_map_outing_log l
    where l.id = p_log_id and l.person = v_person and l.guide_id = p_guide_id
    for update;
  end if;
  if v_id is null then
    select l.id into v_id
    from public.dating_map_outing_log l
    where l.person = v_person and l.guide_id = p_guide_id and l.target_date = p_target_date
    order by l.created_at desc, l.id desc
    limit 1
    for update;
  end if;
  if v_id is null then
    insert into public.dating_map_outing_log (kind, guide_id, target_date, person)
    values ('suggest', p_guide_id, p_target_date, v_person)
    returning id into v_id;
  end if;

  update public.dating_map_outing_log
  set picked_at = coalesce(picked_at, clock_timestamp()),
      picked_by = coalesce(picked_by, v_person)
  where id = v_id;

  return v_title;
end;
$$;

revoke all on function public.dating_map_outing_pick(text, text, bigint, date, bigint) from public;
grant execute on function public.dating_map_outing_pick(text, text, bigint, date, bigint) to anon, authenticated;

-- 4. 懶人包特徵（每條 × key × 值），跟原本 dating_map_taste_person 裡的 guide_features 同一套門檻；
--    line-webhook/taste.ts guideFeatures 也是同一套，改一邊要兩邊一起改
create or replace view public.dating_map_guide_features
with (security_invoker = true)
as
with stop_places as (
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
)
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
where gs.n_cat > 0 and gs.n_quiet <> gs.n_lively;

grant select on public.dating_map_guide_features to anon, authenticated;

-- 5. 真的出門：每人 × 懶人包 × 出遊日一列。回饋是 loved／ok／meh（不是「沒去」），
--    或行程有站在出遊日前後被標「去過」（visit_date 在前一天到後一天；沒填 visit_date 就看 updated_at 在當天到三天後）
create or replace view public.dating_map_outing_went
with (security_invoker = true)
as
with fb as (
  select l.person, l.guide_id, l.target_date, min(l.feedback_at) as at
  from public.dating_map_outing_log l
  where l.feedback in ('loved', 'ok', 'meh')
  group by l.person, l.guide_id, l.target_date
),
done as (
  select l.person, l.guide_id, l.target_date, min(coalesce(p.updated_at, l.target_date::timestamptz)) as at
  from public.dating_map_outing_log l
  join public.dating_map_guide_stops s on s.guide_id = l.guide_id
  join public.dating_map_places p on p.id = s.place_id
  where p.status = 'done'
    and (
      (p.visit_date is not null and p.visit_date between l.target_date - 1 and l.target_date + 1)
      or (p.visit_date is null and (p.updated_at at time zone 'Asia/Taipei')::date between l.target_date and l.target_date + 3)
    )
    -- 回饋說「沒去」就不算
    and not exists (
      select 1 from public.dating_map_outing_log x
      where x.person = l.person and x.guide_id = l.guide_id and x.target_date = l.target_date and x.feedback = 'skipped'
    )
  group by l.person, l.guide_id, l.target_date
)
select
  coalesce(fb.person, done.person) as person,
  coalesce(fb.guide_id, done.guide_id) as guide_id,
  coalesce(fb.target_date, done.target_date) as target_date,
  coalesce(fb.at, done.at) as went_at,
  case when fb.person is not null then 'feedback' else 'done' end as how
from fb
full join done on done.person = fb.person and done.guide_id = fb.guide_id and done.target_date = fb.target_date;

grant select on public.dating_map_outing_went to anon, authenticated;

-- 6. 所有線索一列一筆（每人、每個 key）：ctx_date／weather 只有跟出遊有關的線索（回饋、選這條、出門、換一個）才有，
--    情境偏好只從這些學；二選一、按讚、提案沒有出遊日，只算進整體
create or replace view public.dating_map_taste_signals
with (security_invoker = true)
as
with axis_keys(axis, key) as (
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
gf as (
  select guide_id, key, val from public.dating_map_guide_features
),
catalog_mean as (
  select gf.key, sum(gf.val) / nullif((select count(distinct guide_id) from gf), 0) as mean_val
  from gf
  group by gf.key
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
  select v.id, v.person, v.axis, v.created_at, f.key, f.val as w_val, 0::numeric as l_val
  from public.dating_map_taste_votes v
  join gf f on f.guide_id = v.winner_guide_id
  union all
  select v.id, v.person, v.axis, v.created_at, f.key, 0::numeric, f.val
  from public.dating_map_taste_votes v
  join gf f on f.guide_id = v.loser_guide_id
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
        end as delta,
    null::date as ctx_date,
    null::text as weather
  from vote_feats vf
  group by vf.id, vf.person, vf.axis, vf.created_at, vf.key
),
like_signals as (
  select
    trim(who) as person,
    'like'::text as src,
    'l' || p.id as event_id,
    coalesce(p.updated_at, p.created_at) as at,
    pf.key,
    pf.val * case when p.status in ('proposed', 'confirmed') then 0.8::numeric else 0.5::numeric end as delta,
    null::date as ctx_date,
    null::text as weather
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
    pf.val * 0.7::numeric as delta,
    null::date as ctx_date,
    null::text as weather
  from public.dating_map_places p
  join place_features pf on pf.place_id = p.id
  where char_length(trim(coalesce(p.proposed_by, ''))) between 1 and 40
  union all
  select
    trim(g.proposed_by),
    'proposal',
    'gp' || g.id,
    g.created_at,
    f.key,
    f.val * 0.7::numeric,
    null::date,
    null::text
  from public.dating_map_guides g
  join gf f on f.guide_id = g.id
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
    l.target_date,
    l.weather,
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
  select fe.person, 'feedback'::text as src, 'f' || fe.id as event_id, fe.at, f.key, f.val * fe.rating as delta,
    fe.target_date as ctx_date, fe.weather
  from feedback_events fe
  join gf f on f.guide_id = fe.guide_id
),
pick_events as (
  select distinct on (trim(l.picked_by), l.guide_id, l.target_date)
    l.id, trim(l.picked_by) as person, l.guide_id, l.target_date, l.weather, l.picked_at as at
  from public.dating_map_outing_log l
  where l.picked_at is not null
    and char_length(trim(coalesce(l.picked_by, ''))) between 1 and 40
  order by trim(l.picked_by), l.guide_id, l.target_date, l.picked_at, l.id
),
pick_signals as (
  select pe.person, 'pick'::text as src, 'p' || pe.id as event_id, pe.at, f.key, f.val as delta,
    pe.target_date as ctx_date, pe.weather
  from pick_events pe
  join gf f on f.guide_id = pe.guide_id
),
went_signals as (
  select
    trim(w.person) as person,
    'went'::text as src,
    'w' || w.guide_id || ':' || w.target_date as event_id,
    w.went_at as at,
    f.key,
    f.val * 0.5::numeric as delta,
    w.target_date as ctx_date,
    (
      select l.weather from public.dating_map_outing_log l
      where l.person = w.person and l.guide_id = w.guide_id and l.target_date = w.target_date and l.weather is not null
      order by l.created_at desc
      limit 1
    ) as weather
  from public.dating_map_outing_went w
  join gf f on f.guide_id = w.guide_id
  where w.went_at is not null
),
swap_signals as (
  select
    trim(l.person) as person,
    'swap'::text as src,
    's' || l.id as event_id,
    r.created_at as at,
    f.key,
    -0.5::numeric * (f.val - coalesce(cm.mean_val, 0)) as delta,
    l.target_date as ctx_date,
    l.weather
  from public.dating_map_outing_log l
  join lateral (
    select min(r0.created_at) as created_at
    from public.dating_map_outing_log r0
    where r0.replaced_log_id = l.id
  ) r on r.created_at is not null
  join gf f on f.guide_id = l.guide_id
  left join catalog_mean cm on cm.key = f.key
  -- 換掉之後還是選了、或真的去了同一條，就不算不喜歡
  where l.picked_at is null
    and not exists (
      select 1 from public.dating_map_outing_went w
      where w.person = l.person and w.guide_id = l.guide_id and w.target_date = l.target_date
    )
)
select s.person, s.src, s.event_id, s.at, s.key, round(s.delta, 4) as delta, s.ctx_date, s.weather
from (
  select * from vote_signals
  union all select * from like_signals
  union all select * from proposal_signals
  union all select * from feedback_signals
  union all select * from pick_signals
  union all select * from went_signals
  union all select * from swap_signals
) s
where s.key is not null
  and s.delta <> 0
  and char_length(coalesce(s.person, '')) between 1 and 40
  and (
    current_user not in ('anon', 'authenticated')
    or (select public.dating_map_request_authorized())
  );

grant select on public.dating_map_taste_signals to anon, authenticated;

-- 7. 每人喜好：欄位與原本一樣（偵探報告、網頁小卡、去哪玩照常讀），改成從 dating_map_taste_signals 算，
--    多了選這條、真的出門，換一個改成只扣特點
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
signals as (
  select s.*,
    s.delta * power(0.5::numeric, (extract(epoch from (now() - s.at)) / 86400.0 / 75.0)::numeric) as decayed
  from public.dating_map_taste_signals s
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

-- 8. 兩人合計喜好（每週排程、活動雷達先驗、去哪玩的備用都讀這張）：一樣 12 列、key／kind／raw／weight 四欄在前
--    weight 改成「兩人都喜歡」：每個 key 取各人 weight，
--      trust = 線索較少那人的 confidence ÷ 較多那人的；weight = trust × 最低的那人 + (1 − trust) × 依 confidence 加權平均
--      （寶寶線索還很少時主要看阿康，兩人線索都夠時看比較不喜歡的那位，不會推只有一個人想去的）
--    沒有任何個人線索時退回 weight_total
--    raw＝所有人的線索（衰減後）加上沒有人名的「去過」地點 +0.5；weight_total = raw / (|raw| + 5)（原本的算法）
--    by_person＝{ 人: [weight, confidence] }
create or replace view public.dating_map_taste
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
    ('city', 'scene')
),
decayed as (
  select s.key,
    s.delta * power(0.5::numeric, (extract(epoch from (now() - s.at)) / 86400.0 / 75.0)::numeric) as d
  from public.dating_map_taste_signals s
  union all
  select p.category,
    0.5::numeric * power(0.5::numeric, (extract(epoch from (now() - coalesce(p.updated_at, p.created_at))) / 86400.0 / 75.0)::numeric)
  from public.dating_map_places p
  where p.status = 'done' and p.category is not null
),
total as (
  select key, sum(d) as raw from decayed group by key
),
per_person as (
  select tp.key, tp.person, tp.weight, tp.confidence
  from public.dating_map_taste_person tp
  where tp.confidence > 0
),
pair as (
  select
    pp.key,
    min(pp.weight) as lo,
    sum(pp.weight * pp.confidence) / sum(pp.confidence) as mean_w,
    case when count(*) > 1 then min(pp.confidence) / max(pp.confidence) else 0 end as trust,
    jsonb_object_agg(pp.person, jsonb_build_array(pp.weight, pp.confidence)) as by_person
  from per_person pp
  group by pp.key
)
select
  k.key,
  k.kind,
  round(coalesce(t.raw, 0::numeric), 3) as raw,
  round(
    case
      when pr.key is not null then pr.trust * pr.lo + (1 - pr.trust) * pr.mean_w
      else coalesce(t.raw, 0::numeric) / (abs(coalesce(t.raw, 0::numeric)) + 5::numeric)
    end,
    3
  ) as weight,
  round(coalesce(t.raw, 0::numeric) / (abs(coalesce(t.raw, 0::numeric)) + 5::numeric), 3) as weight_total,
  coalesce(pr.by_person, '{}'::jsonb) as by_person
from keys k
left join total t on t.key = k.key
left join pair pr on pr.key = k.key
where current_user not in ('anon', 'authenticated')
   or (select public.dating_map_request_authorized());

grant select on public.dating_map_taste to anon, authenticated;

-- 9. 情境偏好：每人 × 情境（season 季節 spring/summer/autumn/winter、daytype 平日 weekday／假日 weekend、weather wet／dry）× key
--    只從跟出遊有關的線索學（有 ctx_date 的）；季節月份同 line-webhook suggest.ts MONTH_SEASON
--    weight_ctx = raw / (|raw| + 3)；weight = 線索少時偏向整體：(n × weight_ctx + 4 × 整體 weight) / (n + 4)，n＝這個情境的線索件數
--    只有出現過的情境才有列，查不到就用 dating_map_taste_person 的整體 weight
create or replace view public.dating_map_taste_context
with (security_invoker = true)
as
with signals as (
  select s.*,
    s.delta * power(0.5::numeric, (extract(epoch from (now() - s.at)) / 86400.0 / 75.0)::numeric) as decayed
  from public.dating_map_taste_signals s
  where s.ctx_date is not null
),
tagged as (
  select person, key, event_id, decayed, 'season'::text as dim,
    (array['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'])[extract(month from ctx_date)::int] as ctx
  from signals
  union all
  select person, key, event_id, decayed, 'daytype',
    case when extract(isodow from ctx_date)::int in (6, 7) then 'weekend' else 'weekday' end
  from signals
  union all
  select person, key, event_id, decayed, 'weather', weather
  from signals
  where weather is not null
),
agg as (
  select person, dim, ctx, key, sum(decayed) as raw, count(distinct event_id)::integer as n
  from tagged
  group by person, dim, ctx, key
)
select
  a.person,
  a.dim,
  a.ctx,
  a.key,
  tp.kind,
  round(a.raw, 3) as raw,
  a.n,
  round(a.raw / (abs(a.raw) + 3), 3) as weight_ctx,
  coalesce(tp.weight, 0) as weight_overall,
  round((a.n * (a.raw / (abs(a.raw) + 3)) + 4 * coalesce(tp.weight, 0)) / (a.n + 4), 3) as weight
from agg a
left join public.dating_map_taste_person tp on tp.person = a.person and tp.key = a.key
where current_user not in ('anon', 'authenticated')
   or (select public.dating_map_request_authorized());

grant select on public.dating_map_taste_context to anon, authenticated;

-- 10. 每週準確度：依出遊日所在週（週一開始）算，一個人 × 一條懶人包 × 一天算一次推薦
--     recommended 推了幾條（含被換掉的）、swapped 被換掉、picked 按了就去這條、went 真的出門、
--     loved／ok／meh 回饋、skipped 說沒去；pick_rate＝picked ÷ recommended、went_rate＝went ÷ recommended、
--     like_rate＝(loved + ok) ÷ (loved + ok + meh)，沒有回饋是 null
create or replace view public.dating_map_outing_accuracy
with (security_invoker = true)
as
with recs as (
  select
    l.person,
    l.guide_id,
    l.target_date,
    bool_or(l.kind = 'weekly') as weekly,
    bool_or(exists (select 1 from public.dating_map_outing_log r where r.replaced_log_id = l.id)) as swapped,
    bool_or(l.picked_at is not null) as picked,
    max(case l.feedback when 'loved' then 4 when 'ok' then 3 when 'meh' then 2 when 'skipped' then 1 else 0 end) as fb
  from public.dating_map_outing_log l
  group by l.person, l.guide_id, l.target_date
),
joined as (
  select r.*, date_trunc('week', r.target_date)::date as week_start,
    exists (
      select 1 from public.dating_map_outing_went w
      where w.person = r.person and w.guide_id = r.guide_id and w.target_date = r.target_date
    ) as went
  from recs r
)
select
  week_start,
  count(*)::integer as recommended,
  count(*) filter (where weekly)::integer as weekly,
  count(*) filter (where swapped)::integer as swapped,
  count(*) filter (where picked)::integer as picked,
  count(*) filter (where went)::integer as went,
  count(*) filter (where fb = 4)::integer as loved,
  count(*) filter (where fb = 3)::integer as ok,
  count(*) filter (where fb = 2)::integer as meh,
  count(*) filter (where fb = 1)::integer as skipped,
  round(count(*) filter (where picked)::numeric / count(*), 2) as pick_rate,
  round(count(*) filter (where went)::numeric / count(*), 2) as went_rate,
  round(
    count(*) filter (where fb in (3, 4))::numeric / nullif(count(*) filter (where fb in (2, 3, 4)), 0),
    2
  ) as like_rate
from joined
where current_user not in ('anon', 'authenticated')
   or (select public.dating_map_request_authorized())
group by week_start
order by week_start desc;

grant select on public.dating_map_outing_accuracy to anon, authenticated;
