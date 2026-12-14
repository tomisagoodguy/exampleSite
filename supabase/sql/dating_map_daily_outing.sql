-- 每日去哪玩推播：每天中午推一條這週末的路線，按 ❤️ 喜歡、📌 收藏、👍 就去這條都會回饋喜好（change: daily-outing-push）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 前置：先跑過 dating_map_taste_learning.sql
-- 順序：整份執行本檔（不含最後的排程）→ 部署 line-webhook → 確認後再執行最後一段建立 pg_cron 排程
-- 線索：收藏 +1、只按喜歡 +0.7（同一人、同一條、同一個出遊日只算一次；收藏與喜歡都按算收藏），按過喜歡或收藏的「換一個」不扣分

-- 1. 推薦紀錄多一種 daily，多記喜歡與收藏
alter table public.dating_map_outing_log drop constraint if exists dating_map_outing_log_kind_check;
alter table public.dating_map_outing_log add constraint dating_map_outing_log_kind_check
  check (kind in ('weekly', 'suggest', 'daily'));
alter table public.dating_map_outing_log add column if not exists liked_at timestamptz;
alter table public.dating_map_outing_log add column if not exists liked_by text
  check (liked_by is null or char_length(trim(liked_by)) between 1 and 40);
alter table public.dating_map_outing_log add column if not exists saved_at timestamptz;
alter table public.dating_map_outing_log add column if not exists saved_by text
  check (saved_by is null or char_length(trim(saved_by)) between 1 and 40);

create index if not exists dating_map_outing_log_daily_idx
  on public.dating_map_outing_log (person, created_at) where kind = 'daily';

-- 2. 寫推薦紀錄：多允許 daily（參數不變）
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
  if p_kind is null or p_kind not in ('weekly', 'suggest', 'daily') then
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

-- 3. 推播送不出去時收回剛寫的每日紀錄（只限 30 分鐘內、沒有任何反應的 daily），補跑才會再推
create or replace function public.dating_map_outing_log_discard(p_passphrase text, p_log_id bigint)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_n integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  delete from public.dating_map_outing_log l
  where l.id = p_log_id
    and l.kind = 'daily'
    and l.created_at > now() - interval '30 minutes'
    and l.picked_at is null and l.liked_at is null and l.saved_at is null and l.feedback is null
    and not exists (select 1 from public.dating_map_outing_log r where r.replaced_log_id = l.id);
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$$;

revoke all on function public.dating_map_outing_log_discard(text, bigint) from public;
grant execute on function public.dating_map_outing_log_discard(text, bigint) to anon, authenticated;

-- 4. ❤️ 喜歡／📌 收藏：找列的方式同 dating_map_outing_pick（卡片帶的那列 → 自己同懶人包同日期最新一列 → 補一列 suggest），
--    已經按過的不改時間；p_reaction 是 like 或 save。回傳懶人包標題
create or replace function public.dating_map_outing_react(
  p_passphrase text,
  p_person text,
  p_guide_id bigint,
  p_target_date date,
  p_reaction text,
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
    raise exception '按的人不合法';
  end if;
  if p_reaction is null or p_reaction not in ('like', 'save') then
    raise exception '反應不合法';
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

  if p_reaction = 'like' then
    update public.dating_map_outing_log
    set liked_at = coalesce(liked_at, clock_timestamp()), liked_by = coalesce(liked_by, v_person)
    where id = v_id;
  else
    update public.dating_map_outing_log
    set saved_at = coalesce(saved_at, clock_timestamp()), saved_by = coalesce(saved_by, v_person)
    where id = v_id;
  end if;

  return v_title;
end;
$$;

revoke all on function public.dating_map_outing_react(text, text, bigint, date, text, bigint) from public;
grant execute on function public.dating_map_outing_react(text, text, bigint, date, text, bigint) to anon, authenticated;

-- 5. 收藏的路線：每人 × 懶人包一列（最近一次收藏），LINE「我的收藏」讀
create or replace view public.dating_map_outing_saved
with (security_invoker = true)
as
select distinct on (l.person, l.guide_id)
  l.person,
  l.guide_id,
  g.title,
  l.saved_at
from public.dating_map_outing_log l
join public.dating_map_guides g on g.id = l.guide_id
where l.saved_at is not null
  and (
    current_user not in ('anon', 'authenticated')
    or (select public.dating_map_request_authorized())
  )
order by l.person, l.guide_id, l.saved_at desc;

grant select on public.dating_map_outing_saved to anon, authenticated;

-- 6. 所有線索：多了 react（收藏 +1、只按喜歡 +0.7）；按過喜歡或收藏的「換一個」不扣分。欄位不變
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
) s
where s.key is not null
  and s.delta <> 0
  and char_length(coalesce(s.person, '')) between 1 and 40
  and (
    current_user not in ('anon', 'authenticated')
    or (select public.dating_map_request_authorized())
  );

grant select on public.dating_map_taste_signals to anon, authenticated;

-- 7. 每週準確度：多三欄 daily（每日推播幾條）、hearted（按喜歡）、saved（收藏），原本的欄位不變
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
    bool_or(l.kind = 'daily') as daily,
    bool_or(l.liked_at is not null) as liked,
    bool_or(l.saved_at is not null) as saved,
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
  ) as like_rate,
  count(*) filter (where daily)::integer as daily,
  count(*) filter (where liked)::integer as hearted,
  count(*) filter (where saved)::integer as saved
from joined
where current_user not in ('anon', 'authenticated')
   or (select public.dating_map_request_authorized())
group by week_start
order by week_start desc;

grant select on public.dating_map_outing_accuracy to anon, authenticated;

-- 8. 週一回饋：每日推播只看過、沒按任何反應的不問（不然一週五條都要問）
create or replace function public.dating_map_outing_feedback_due(p_passphrase text, p_today date default ((now() at time zone 'Asia/Taipei'::text))::date)
returns table(person text, log_id bigint, guide_id bigint, title text, target_date date, kind text)
language plpgsql
stable security definer
set search_path to 'public', 'extensions'
as $function$
declare
  v_today date := coalesce(p_today, (now() at time zone 'Asia/Taipei')::date);
  v_sun date;
  v_sat date;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  v_sun := v_today - extract(isodow from v_today)::int;
  v_sat := v_sun - 1;

  return query
  with weekend_logs as (
    select l.*
    from public.dating_map_outing_log l
    where l.target_date between v_sat and v_sun
      and (l.kind <> 'daily' or l.picked_at is not null or l.liked_at is not null or l.saved_at is not null)
  ),
  answered_guides as (
    select distinct wl.person, wl.guide_id
    from weekend_logs wl
    where wl.feedback is not null
  ),
  eligible as (
    select wl.id, wl.person, wl.guide_id, wl.target_date, wl.kind
    from weekend_logs wl
    where wl.feedback is null
      and not exists (
        select 1 from weekend_logs a
        where a.person = wl.person and a.guide_id = wl.guide_id and a.asked_at is not null
      )
      and not exists (
        select 1 from answered_guides ag
        where ag.person = wl.person and ag.guide_id = wl.guide_id
      )
      and not exists (
        select 1 from public.dating_map_outing_log r
        where r.replaced_log_id = wl.id
      )
  ),
  dedup as (
    select distinct on (e.person, e.guide_id)
      e.person,
      e.id as log_id,
      e.guide_id,
      g.title,
      e.target_date,
      e.kind
    from eligible e
    join public.dating_map_guides g on g.id = e.guide_id
    order by
      e.person,
      e.guide_id,
      case when e.kind = 'weekly' then 0 else 1 end,
      e.target_date asc,
      e.id asc
  ),
  ranked as (
    select
      d.*,
      row_number() over (
        partition by d.person
        order by
          case when d.kind = 'weekly' then 0 else 1 end,
          d.target_date asc,
          d.log_id asc
      ) as rn
    from dedup d
  )
  select r.person, r.log_id, r.guide_id, r.title, r.target_date, r.kind
  from ranked r
  where r.rn <= 3
  order by r.person, r.rn;
end;
$function$;

-- 9. 排程（部署 line-webhook、確認 dryRun 正常後才執行）：每天台北 12:15 推，13:15 補推當天還沒推到的人。
--    收件人是 dating_map_settings 的 daily_outing_recipients（名字陣列，沒設只推阿康）；兩人都要收：
--    insert into dating_map_settings (key, value) values ('daily_outing_recipients', '["阿康","小黃"]'::jsonb)
--      on conflict (key) do update set value = excluded.value;
--
-- select cron.schedule('line-daily-outing', '15 4 * * *', $cron$
--   select net.http_post(
--     url := 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/daily-outing',
--     body := '{}'::jsonb,
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-reminder-key', (select decrypted_secret from vault.decrypted_secrets where name = 'line_reminder_key')
--     ),
--     timeout_milliseconds := 55000
--   );
-- $cron$);
-- select cron.schedule('line-daily-outing-retry', '15 5 * * *', $cron$
--   select net.http_post(
--     url := 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/daily-outing',
--     body := '{"retry":true}'::jsonb,
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-reminder-key', (select decrypted_secret from vault.decrypted_secrets where name = 'line_reminder_key')
--     ),
--     timeout_milliseconds := 55000
--   );
-- $cron$);
