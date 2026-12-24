-- 每日懶人包收集（雲端排程 trig_01G9V6gvguv8GZYV7STLA4bH）的防呆：
--   1. 下午補跑要不要略過由 dating_map_guide_collect_gate 判斷，不讓排程裡的 Claude 自己解讀時間
--   2. 每月單數日（跟收集排程同一天，2026-12-24 起隔天跑）15:00（台北）dating_map_guide_collect_check 把結果寫進 dating_map_job_runs，
--      接著呼叫既有的 /health-check，異常才推 LINE 給主人（同一個異常 72 小時只通知一次）
-- 停用：select cron.unschedule('guide-collect-check');

-- 今天（台北）每日收集試過幾篇讀得到全文的文章。
-- 週四到週六 08:00–13:00 是「每週去哪玩」在寫同一張來源記憶表，不算進來
create or replace function public.dating_map_guide_collect_tried(p_now timestamptz default now())
returns integer
language sql
stable
set search_path to 'public'
as $$
  select count(*)::int
  from (
    select a.created_at at time zone 'Asia/Taipei' as t
    from public.dating_map_guide_articles a
    where a.created_at <= p_now
      and coalesce(a.reason, '') not like '打不開%'
  ) x
  where x.t >= date_trunc('day', p_now at time zone 'Asia/Taipei')
    and not (extract(dow from x.t) in (4, 5, 6) and extract(hour from x.t) >= 8 and extract(hour from x.t) < 13);
$$;

-- 排程開頭呼叫：action 是「略過」才略過，其他一律照跑。只有 13:10–13:40 的補跑、而且今天已試滿 12 篇才略過（2026-12-17 從 20 降為 12，改求每條寫完整）
create or replace function public.dating_map_guide_collect_gate(p_now timestamptz default now())
returns table(started_at timestamptz, tried integer, action text)
language sql
stable
set search_path to 'public'
as $$
  select
    p_now,
    n.tried,
    case
      when n.tried >= 12
        and (p_now at time zone 'Asia/Taipei')::time between time '13:10' and time '13:40'
      then '略過'
      else '要跑'
    end
  from (select public.dating_map_guide_collect_tried(p_now) as tried) n;
$$;

-- 兩種異常分開記，才不會因為去重互相蓋掉
create or replace function public.dating_map_guide_collect_check(p_now timestamptz default now())
returns table(job text, ok boolean, detail text)
language plpgsql
set search_path to 'public'
as $$
declare
  v_tried integer := public.dating_map_guide_collect_tried(p_now);
  v_accepted integer;
  v_from timestamptz := (date_trunc('day', p_now at time zone 'Asia/Taipei') - interval '4 days') at time zone 'Asia/Taipei';
begin
  select count(*) into v_accepted
  from public.dating_map_guide_articles a
  where a.result = 'accepted' and a.created_at >= v_from and a.created_at <= p_now;

  return query
  insert into public.dating_map_job_runs as r (job, ok, detail)
  values
    ('guide-collect', v_tried >= 12,
      case when v_tried >= 12 then format('今天試了 %s 篇', v_tried)
           else format('今天只試了 %s 篇，不到 12 篇：可能沒跑、提早停，或用量用完', v_tried) end),
    ('guide-collect-empty', v_accepted > 0,
      case when v_accepted > 0 then format('最近 5 天收了 %s 篇', v_accepted)
           else '最近 5 天（約 3 次）收 0 條：規則可能太嚴，或來源不夠' end)
  returning r.job, r.ok, r.detail;
end;
$$;

-- 只給排程（連接器與 pg_cron 的 postgres 身分）用，網頁不能呼叫
revoke all on function public.dating_map_guide_collect_tried(timestamptz) from public, anon, authenticated;
revoke all on function public.dating_map_guide_collect_gate(timestamptz) from public, anon, authenticated;
revoke all on function public.dating_map_guide_collect_check(timestamptz) from public, anon, authenticated;

insert into public.dating_map_job_expectations (job, label, max_age_hours, enabled)
values
  ('guide-collect', '每日收集懶人包', 50, true),
  ('guide-collect-empty', '懶人包連續沒收到', 50, true)
on conflict (job) do nothing;

-- 單數日 15:00（台北）＝ 同一天 07:00 UTC；日期要跟收集排程的 cron 一致，否則沒跑的那天會誤報。
-- net.http_post 在交易提交後才送出，所以 /health-check 讀得到剛寫的結果
select cron.schedule(
  'guide-collect-check',
  '0 7 1-31/2 * *',
  $cron$
  select public.dating_map_guide_collect_check();
  select net.http_post(
    url := 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/health-check',
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-reminder-key', (select decrypted_secret from vault.decrypted_secrets where name = 'line_reminder_key')
    ),
    timeout_milliseconds := 45000
  );
  $cron$
);
