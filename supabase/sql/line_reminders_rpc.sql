-- LINE 個人提醒的 RPC。專案：adventure-map（ugjqncbaaeghujjpkvnv），整份貼到 SQL Editor 執行一次。
-- 只新增函式，不會動到現有資料。dating_map_reminder_finish 裡的 delete 只在主人按「完成」時刪那一筆提醒。
-- 需要先有 migration line_reminders_tables 建的三張表與 Vault 的 line_reminder_key。
begin;

-- 下一次發生的日期；每年的 due_on 只取月日，2/29 在平年算 2/28
create or replace function public.dating_map_reminder_next(p_due_on date, p_yearly boolean, p_today date)
returns date
language sql
immutable
set search_path to 'public'
as $$
  select case
    when not p_yearly then p_due_on
    when b.this_year >= p_today then b.this_year
    else (p_due_on + make_interval(years => a.y + 1))::date
  end
  from (select extract(year from p_today)::int - extract(year from p_due_on)::int as y) a,
       lateral (select (p_due_on + make_interval(years => a.y))::date as this_year) b;
$$;

create or replace function public.dating_map_reminder_usable(p_last_used_on date, p_today date)
returns boolean
language sql
immutable
set search_path to 'public'
as $$ select p_last_used_on is null or p_last_used_on <= p_today - 30 $$;

revoke execute on function public.dating_map_reminder_next(date, boolean, date) from public, anon, authenticated;
revoke execute on function public.dating_map_reminder_usable(date, date) from public, anon, authenticated;

create or replace function public.dating_map_reminder_add(
  p_key text, p_message_id text, p_due_on date, p_yearly boolean, p_body text, p_phrase text
)
returns bigint
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_id bigint;
begin
  perform public.dating_map_reminder_check_key(p_key);
  insert into public.dating_map_reminders (line_message_id, due_on, yearly, body, phrase)
  values (p_message_id, p_due_on, p_yearly, p_body, p_phrase)
  on conflict (line_message_id) do nothing
  returning id into v_id;
  if v_id is null then
    select r.id into v_id from public.dating_map_reminders r where r.line_message_id = p_message_id;
  end if;
  return v_id;
end;
$$;

create or replace function public.dating_map_reminder_list(p_key text, p_today date)
returns table(id bigint, body text, yearly boolean, next_on date, total bigint)
language plpgsql
stable
security definer
set search_path to 'public', 'extensions'
as $$
begin
  perform public.dating_map_reminder_check_key(p_key);
  return query
    select r.id, r.body, r.yearly, n.next_on, count(*) over ()
    from public.dating_map_reminders r,
         lateral (select public.dating_map_reminder_next(r.due_on, r.yearly, p_today) as next_on) n
    order by n.next_on, r.id
    limit 12;
end;
$$;

-- 回傳刪掉的內容；已經不在就回 null
create or replace function public.dating_map_reminder_finish(p_key text, p_id bigint)
returns text
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_body text;
begin
  perform public.dating_map_reminder_check_key(p_key);
  delete from public.dating_map_reminders where id = p_id returning body into v_body;
  return v_body;
end;
$$;

create or replace function public.dating_map_reminder_phrase_stats(p_key text, p_today date)
returns integer
language plpgsql
stable
security definer
set search_path to 'public', 'extensions'
as $$
begin
  perform public.dating_map_reminder_check_key(p_key);
  return (select count(*)::int from public.dating_map_reminder_phrases p
          where public.dating_map_reminder_usable(p.last_used_on, p_today));
end;
$$;

create or replace function public.dating_map_reminder_add_phrase(p_key text, p_today date, p_body text)
returns table(created boolean, usable integer)
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_created int;
begin
  perform public.dating_map_reminder_check_key(p_key);
  insert into public.dating_map_reminder_phrases (body) values (p_body) on conflict (body) do nothing;
  get diagnostics v_created = row_count;
  return query select v_created = 1, public.dating_map_reminder_phrase_stats(p_key, p_today);
end;
$$;

-- 建立或取回當天的推播：同一天重複呼叫會回同一句與同一個 retry_key，使用日期等 mark_sent 才寫
create or replace function public.dating_map_reminder_prepare(p_key text, p_today date)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_run public.dating_map_reminder_runs;
  v_phrase text;
  v_usable int;
  v_reminders jsonb;
begin
  perform public.dating_map_reminder_check_key(p_key);

  insert into public.dating_map_reminder_runs (run_on) values (p_today) on conflict (run_on) do nothing;
  select * into v_run from public.dating_map_reminder_runs where run_on = p_today for update;
  if v_run.sent_at is not null then
    return jsonb_build_object('sent', true);
  end if;

  select r.phrase into v_phrase
  from public.dating_map_reminders r
  where r.phrase is not null
    and public.dating_map_reminder_next(r.due_on, r.yearly, p_today) = p_today
  order by r.created_at, r.id
  limit 1;

  if v_phrase is not null then
    -- 提醒自帶句子時不佔句庫
    v_run.phrase_id := null;
  else
    if v_run.phrase_id is null then
      select p.id into v_run.phrase_id
      from public.dating_map_reminder_phrases p
      where public.dating_map_reminder_usable(p.last_used_on, p_today)
      order by p.last_used_on is not null, random()
      limit 1;
    end if;
    select p.body into v_phrase from public.dating_map_reminder_phrases p where p.id = v_run.phrase_id;
  end if;
  update public.dating_map_reminder_runs set phrase_id = v_run.phrase_id where run_on = p_today;

  select count(*) into v_usable
  from public.dating_map_reminder_phrases p
  where public.dating_map_reminder_usable(p.last_used_on, p_today)
    and p.id is distinct from v_run.phrase_id;

  select coalesce(jsonb_agg(jsonb_build_object('body', t.body, 'yearly', t.yearly, 'next_on', t.next_on)
                            order by t.next_on, t.id), '[]'::jsonb)
    into v_reminders
  from (
    select r.id, r.body, r.yearly, public.dating_map_reminder_next(r.due_on, r.yearly, p_today) as next_on
    from public.dating_map_reminders r
  ) t
  where t.next_on in (p_today, p_today + 1)
     or (not t.yearly and t.next_on between p_today - 7 and p_today - 1)
     or (t.yearly and t.next_on = p_today + 7);

  return jsonb_build_object(
    'sent', false,
    'retry_key', v_run.retry_key,
    'phrase', v_phrase,
    'usable_left', v_usable,
    'reminders', v_reminders
  );
end;
$$;

create or replace function public.dating_map_reminder_mark_sent(p_key text, p_today date)
returns void
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_phrase_id bigint;
begin
  perform public.dating_map_reminder_check_key(p_key);
  update public.dating_map_reminder_runs set sent_at = now()
  where run_on = p_today and sent_at is null
  returning phrase_id into v_phrase_id;
  update public.dating_map_reminder_phrases set last_used_on = p_today where id = v_phrase_id;
end;
$$;

commit;
