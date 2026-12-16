-- 表情投票：地點除了 ❤ 之外多三種表情 🔥 超想去、💸 太貴、👎 不要（每人每個地點最多一種，再按一次取消）
-- 👎：LINE 去哪玩、明天排一天、連假、找吃的（含盲抽）、附近、雨天備案都不再推；網頁 💞 適合我們排最後
-- 🔥：路線推薦加分、兩人都 ❤／🔥 回覆「💞 你們都想去」；💸：推薦扣分（省錢月份多扣）
-- 也進偏好偵探（dating_map_taste_signals 的 src = 'emoji'）
-- 部署順序：先跑這支 SQL（LINE 與網頁的查詢會讀 reactions 欄位），再部署 line-webhook 與網站

-- 1. 欄位：{"阿康": "fire", "小黃": "nope"}
alter table public.dating_map_places
  add column if not exists reactions jsonb not null default '{}'::jsonb;

alter table public.dating_map_places drop constraint if exists dating_map_places_reactions_check;
alter table public.dating_map_places
  add constraint dating_map_places_reactions_check check (
    jsonb_typeof(reactions) = 'object'
    and not jsonb_path_exists(reactions, '$.* ? (@ != "fire" && @ != "pricey" && @ != "nope")')
  );

-- 2. 投表情（跟 dating_map_toggle_like 一樣檢查密碼）：同一種再按一次＝取消，換一種＝覆蓋
create or replace function public.dating_map_set_reaction(
  p_passphrase text,
  p_id bigint,
  p_identity text,
  p_reaction text
)
returns public.dating_map_places
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_row public.dating_map_places;
  v_who text := trim(coalesce(p_identity, ''));
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if char_length(v_who) not between 1 and 40 then
    raise exception '不知道是誰按的';
  end if;
  if p_reaction is null or p_reaction not in ('fire', 'pricey', 'nope') then
    raise exception '不認得的表情';
  end if;

  update public.dating_map_places set
    reactions = case
      when reactions ->> v_who = p_reaction then reactions - v_who
      else reactions || jsonb_build_object(v_who, p_reaction)
    end,
    updated_at = now()
  where id = p_id
  returning * into v_row;

  if v_row.id is null then
    raise exception '找不到這筆資料';
  end if;

  return v_row;
end;
$$;

grant execute on function public.dating_map_set_reaction(text, bigint, text, text) to anon, authenticated;

-- 3. 偏好偵探的線索多一種 emoji；其他段落和 dating_map_daily_outing.sql 第 6 段相同，欄位不變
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
react_events as (
  select distinct on (l.person, l.guide_id, l.target_date)
    l.id,
    trim(l.person) as person,
    l.guide_id,
    l.target_date,
    l.weather,
    least(l.liked_at, l.saved_at) as at,
    case when l.saved_at is not null then 1::numeric else 0.7::numeric end as w
  from (
    select l0.person, l0.guide_id, l0.target_date,
      min(l0.id) as id,
      max(l0.weather) as weather,
      min(l0.liked_at) as liked_at,
      min(l0.saved_at) as saved_at
    from public.dating_map_outing_log l0
    where l0.liked_at is not null or l0.saved_at is not null
    group by l0.person, l0.guide_id, l0.target_date
  ) l
  order by l.person, l.guide_id, l.target_date
),
react_signals as (
  select re.person, 'react'::text as src, 'r' || re.id as event_id, coalesce(re.at, now()) as at, f.key, f.val * re.w as delta,
    re.target_date as ctx_date, re.weather
  from react_events re
  join gf f on f.guide_id = re.guide_id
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
    and l.liked_at is null
    and l.saved_at is null
    and not exists (
      select 1 from public.dating_map_outing_went w
      where w.person = l.person and w.guide_id = l.guide_id and w.target_date = l.target_date
    )
),
-- 地點的表情投票：🔥 超想去比 ❤ 強（×1.2）、👎 不要是反向（×-1）、💸 太貴＝這個人比較在意省錢（cheap +0.8）
emoji_signals as (
  select
    trim(e.key) as person,
    'emoji'::text as src,
    'e' || p.id as event_id,
    coalesce(p.updated_at, p.created_at) as at,
    pf.key,
    pf.val * case e.value when 'fire' then 1.2::numeric else -1::numeric end as delta,
    null::date as ctx_date,
    null::text as weather
  from public.dating_map_places p
  cross join lateral jsonb_each_text(p.reactions) as e
  join place_features pf on pf.place_id = p.id
  where e.value in ('fire', 'nope')
  union all
  select
    trim(e.key), 'emoji'::text, 'e' || p.id, coalesce(p.updated_at, p.created_at), 'cheap'::text, 0.8::numeric, null::date, null::text
  from public.dating_map_places p
  cross join lateral jsonb_each_text(p.reactions) as e
  where e.value = 'pricey'
)
select s.person, s.src, s.event_id, s.at, s.key, round(s.delta, 4) as delta, s.ctx_date, s.weather
from (
  select * from vote_signals
  union all select * from like_signals
  union all select * from proposal_signals
  union all select * from feedback_signals
  union all select * from pick_signals
  union all select * from went_signals
  union all select * from react_signals
  union all select * from swap_signals
  union all select * from emoji_signals
) s
where s.key is not null
  and s.delta <> 0
  and char_length(coalesce(s.person, '')) between 1 and 40
  and (
    current_user not in ('anon', 'authenticated')
    or (select public.dating_map_request_authorized())
  );

grant select on public.dating_map_taste_signals to anon, authenticated;
