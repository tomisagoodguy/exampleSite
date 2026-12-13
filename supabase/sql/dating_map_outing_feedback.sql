-- 出遊推薦回饋閉環：推薦紀錄、週一回饋詢問、喜好分數、總預算設定與省錢模式（change: outing-feedback-loop）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 讀取走 RLS（x-dating-map-pass），寫入與計算一律走驗密碼的 SECURITY DEFINER RPC

-- 1. 推薦紀錄與回饋（一列＝一次推給一個人的一條懶人包）
create table if not exists public.dating_map_outing_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('weekly', 'suggest')),
  guide_id bigint not null references public.dating_map_guides(id) on delete cascade,
  target_date date not null,
  person text not null check (char_length(trim(person)) between 1 and 40),
  replaced_log_id bigint references public.dating_map_outing_log(id) on delete set null,
  feedback text check (feedback is null or feedback in ('loved', 'ok', 'meh', 'skipped')),
  feedback_by text check (feedback_by is null or char_length(trim(feedback_by)) between 1 and 40),
  feedback_at timestamptz
);

-- 已成功推出回饋詢問的時間；週一推播失敗（例如 LINE 用量用完）就維持 null，週二到週四的補問會再推
alter table public.dating_map_outing_log add column if not exists asked_at timestamptz;

create index if not exists dating_map_outing_log_target_person_idx
  on public.dating_map_outing_log (target_date, person);

create index if not exists dating_map_outing_log_guide_idx
  on public.dating_map_outing_log (guide_id);

create index if not exists dating_map_outing_log_replaced_idx
  on public.dating_map_outing_log (replaced_log_id)
  where replaced_log_id is not null;

alter table public.dating_map_outing_log enable row level security;

drop policy if exists dating_map_outing_log_read on public.dating_map_outing_log;
create policy dating_map_outing_log_read
  on public.dating_map_outing_log
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_outing_log to anon, authenticated;

-- 2. 寫入推薦紀錄（/push 正式送出、去哪玩、換一個）
create or replace function public.dating_map_log_outing(
  p_passphrase text,
  p_kind text,
  p_guide_id bigint,
  p_target_date date,
  p_person text,
  p_replaced_log_id bigint default null
)
returns bigint
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_replaced_id bigint := p_replaced_log_id;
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

  insert into public.dating_map_outing_log (kind, guide_id, target_date, person, replaced_log_id)
  values (p_kind, p_guide_id, p_target_date, v_person, v_replaced_id)
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.dating_map_log_outing(text, text, bigint, date, text, bigint) from public;
grant execute on function public.dating_map_log_outing(text, text, bigint, date, text, bigint) to anon, authenticated;

-- 3. 寫入或覆寫週末回饋（同週末同懶人包的未回饋列與同批次列一起更新，回傳懶人包標題）
create or replace function public.dating_map_outing_feedback(
  p_passphrase text,
  p_log_id bigint,
  p_rating text,
  p_person text
)
returns text
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_log public.dating_map_outing_log;
  v_title text;
  v_wknd_start date;
  v_wknd_end date;
  v_now timestamptz := clock_timestamp();
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_rating is null or p_rating not in ('loved', 'ok', 'meh', 'skipped') then
    raise exception '回饋選項不合法';
  end if;
  if char_length(v_person) not between 1 and 40 then
    raise exception '回饋者不合法';
  end if;

  select * into v_log
  from public.dating_map_outing_log
  where id = p_log_id
  for update;

  if v_log.id is null then
    raise exception '找不到推薦紀錄';
  end if;

  select g.title into v_title
  from public.dating_map_guides g
  where g.id = v_log.guide_id;

  if extract(isodow from v_log.target_date)::int in (6, 7) then
    v_wknd_start := date_trunc('week', v_log.target_date)::date + 5;
    v_wknd_end := v_wknd_start + 1;
  else
    v_wknd_start := v_log.target_date;
    v_wknd_end := v_log.target_date;
  end if;

  update public.dating_map_outing_log
  set feedback = p_rating,
      feedback_by = v_person,
      feedback_at = v_now
  where id = p_log_id
     or (
       guide_id = v_log.guide_id
       and target_date between v_wknd_start and v_wknd_end
       and (
         feedback is null
         or (
           v_log.feedback_at is not null
           and feedback_at = v_log.feedback_at
           and feedback_by is not distinct from v_log.feedback_by
         )
       )
     );

  return coalesce(v_title, '這條懶人包');
end;
$$;

revoke all on function public.dating_map_outing_feedback(text, bigint, text, text) from public;
grant execute on function public.dating_map_outing_feedback(text, bigint, text, text) to anon, authenticated;

-- 4. 查詢週一要問哪些推薦（上週六日、未回饋、未問過、排除被換掉的、同懶人包只問一次、每人最多 3 條、weekly 優先）
--    週二到週四補問時 p_today 仍落在同一週，「上週六日」不變；已推出過的（asked_at 有值）不再問
create or replace function public.dating_map_outing_feedback_due(
  p_passphrase text,
  p_today date default (now() at time zone 'Asia/Taipei')::date
)
returns table(
  person text,
  log_id bigint,
  guide_id bigint,
  title text,
  target_date date,
  kind text
)
language plpgsql
stable
security definer
set search_path to 'public', 'extensions'
as $$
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
$$;

revoke all on function public.dating_map_outing_feedback_due(text, date) from public;
grant execute on function public.dating_map_outing_feedback_due(text, date) to anon, authenticated;

-- 4b. 回饋詢問推出成功後標記已問，補問時跳過；回傳這次標記的列數
create or replace function public.dating_map_outing_feedback_asked(
  p_passphrase text,
  p_log_ids bigint[]
)
returns integer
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

  update public.dating_map_outing_log l
  set asked_at = now()
  where l.id = any(coalesce(p_log_ids, array[]::bigint[]))
    and l.asked_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.dating_map_outing_feedback_asked(text, bigint[]) from public;
grant execute on function public.dating_map_outing_feedback_asked(text, bigint[]) to anon, authenticated;

-- 5. 喜好分數 view（security_invoker，即時從回饋、換一個、小黃按讚、去過地點算 12 個 key 的 raw 與 weight）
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
guide_keys as (
  select distinct s.guide_id, p.category as key, 'category'::text as kind
  from public.dating_map_guide_stops s
  join public.dating_map_places p on p.id = s.place_id
  where p.category is not null
  union all
  select distinct g.id as guide_id, sc as key, 'scene'::text as kind
  from public.dating_map_guides g
  cross join lateral unnest(coalesce(g.scenes, '{}')) as sc
  where sc is not null and sc <> ''
),
feedback_events as (
  select distinct on (
    l.guide_id,
    case when l.feedback_at is not null then l.feedback_at::text else l.id::text end,
    coalesce(l.feedback_by, '')
  )
    l.guide_id,
    case l.feedback
      when 'loved' then 2::numeric
      when 'ok' then 1::numeric
      when 'meh' then -1::numeric
      else 0::numeric
    end as delta
  from public.dating_map_outing_log l
  where l.feedback in ('loved', 'ok', 'meh')
  order by
    l.guide_id,
    case when l.feedback_at is not null then l.feedback_at::text else l.id::text end,
    coalesce(l.feedback_by, ''),
    l.id
),
swapped_events as (
  select l.guide_id, -0.5::numeric as delta
  from public.dating_map_outing_log l
  where exists (
    select 1 from public.dating_map_outing_log r
    where r.replaced_log_id = l.id
  )
),
signals as (
  select gk.key, gk.kind, fe.delta
  from feedback_events fe
  join guide_keys gk on gk.guide_id = fe.guide_id
  union all
  select gk.key, gk.kind, se.delta
  from swapped_events se
  join guide_keys gk on gk.guide_id = se.guide_id
  union all
  select p.category as key, 'category'::text as kind, 0.5::numeric as delta
  from public.dating_map_places p
  where '小黃' = any(coalesce(p.liked_by, '{}'))
  union all
  select p.category as key, 'category'::text as kind, 0.5::numeric as delta
  from public.dating_map_places p
  where p.status = 'done'
),
agg as (
  select key, kind, sum(delta) as raw
  from signals
  group by key, kind
)
select
  k.key,
  k.kind,
  coalesce(a.raw, 0::numeric) as raw,
  (coalesce(a.raw, 0::numeric) / (abs(coalesce(a.raw, 0::numeric)) + 5::numeric))::numeric as weight
from keys k
left join agg a on a.key = k.key and a.kind = k.kind
where current_user not in ('anon', 'authenticated')
   or (select public.dating_map_request_authorized());

grant select on public.dating_map_taste to anon, authenticated;

-- 6. 系統設定表（先放公帳每月總預算 ledger_monthly_budget）
create table if not exists public.dating_map_settings (
  key text primary key check (char_length(trim(key)) between 1 and 80),
  value jsonb,
  updated_at timestamptz not null default now()
);

alter table public.dating_map_settings enable row level security;

drop policy if exists dating_map_settings_read on public.dating_map_settings;
create policy dating_map_settings_read
  on public.dating_map_settings
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_settings to anon, authenticated;

insert into public.dating_map_settings (key, value)
values ('ledger_monthly_budget', '20000'::jsonb)
on conflict (key) do nothing;

-- 7. 本月預算進度與省錢模式判斷
create or replace function public.dating_map_budget_status(
  p_passphrase text,
  p_today date default (now() at time zone 'Asia/Taipei')::date
)
returns table(
  budget numeric,
  spent numeric,
  pace_limit numeric,
  thrifty boolean
)
language plpgsql
stable
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_today date := coalesce(p_today, (now() at time zone 'Asia/Taipei')::date);
  v_val jsonb;
  v_budget numeric := null;
  v_month_start date;
  v_next_month date;
  v_days_in_month integer;
  v_day_of_month integer;
  v_spent numeric := 0;
  v_pace_exact numeric := null;
  v_pace_limit numeric := null;
  v_thrifty boolean := false;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  select s.value into v_val
  from public.dating_map_settings s
  where s.key = 'ledger_monthly_budget';

  if v_val is not null and jsonb_typeof(v_val) = 'number' then
    v_budget := (v_val::text)::numeric;
    if v_budget <= 0 then
      v_budget := null;
    end if;
  end if;

  v_month_start := date_trunc('month', v_today)::date;
  v_next_month := (v_month_start + interval '1 month')::date;
  v_days_in_month := v_next_month - v_month_start;
  v_day_of_month := extract(day from v_today)::int;

  select coalesce(sum(l.amount), 0)::numeric
  into v_spent
  from public.dating_map_ledger l
  where l.kind = 'expense'
    and l.spent_on >= v_month_start
    and l.spent_on < v_next_month;

  if v_budget is not null then
    v_pace_exact := v_budget * v_day_of_month / v_days_in_month * 1.1;
    v_pace_limit := round(v_pace_exact, 2);
    v_thrifty := (v_spent >= v_budget * 0.9) or (v_spent > v_pace_exact);
  end if;

  return query select v_budget, v_spent, v_pace_limit, v_thrifty;
end;
$$;

revoke all on function public.dating_map_budget_status(text, date) from public;
grant execute on function public.dating_map_budget_status(text, date) to anon, authenticated;

-- 8. 週一 10:00（台北時間 ＝ UTC 週一 02:00）自動詢問上週末推薦回饋
--    週二到週四同一時間補問：週一推播失敗（LINE 用量用完、暫時故障）的，有用量時自動補上；
--    已推出過的有 asked_at，不會重複問，沒有待問的人不送
-- 取消排程：select cron.unschedule('line-outing-feedback');
do $$
begin
  if exists (select 1 from cron.job where jobname = 'line-outing-feedback') then
    perform cron.unschedule('line-outing-feedback');
  end if;
end $$;

select cron.schedule(
  'line-outing-feedback',
  '0 2 * * 1-4',
  $$
  select net.http_post(
    url := 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/feedback-ask',
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-reminder-key', (select decrypted_secret from vault.decrypted_secrets where name = 'line_reminder_key')
    ),
    timeout_milliseconds := 30000
  );
  $$
);
