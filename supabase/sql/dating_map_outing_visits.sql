-- 出遊回饋自動標「去過」（change: db-outing-visits）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 問題：出遊回饋只記在 dating_map_outing_log，地點本身的 status 從來沒變成 'done'，
--      所以點亮台灣、回憶、再訪、喜好分數裡「去過的地點」一直是 0。
-- 做法：回饋選「超喜歡／還可以／普通」＝有去，就把那條懶人包的停留點標成去過（只動還沒去過的），
--      並記下改了哪些；之後改成「沒去」或清掉回饋，就把這次標的還原。
--      網頁和 LINE 都走同一支 dating_map_outing_feedback RPC，所以兩邊一起生效，不必改程式。

-- 1. 記錄哪次回饋把哪些地點標成去過（還原用）
create table if not exists public.dating_map_outing_visits (
  log_id bigint not null references public.dating_map_outing_log(id) on delete cascade,
  place_id bigint not null references public.dating_map_places(id) on delete cascade,
  prev_status text not null,
  prev_visit_date date,
  marked_visit_date date,
  created_at timestamptz not null default now(),
  primary key (log_id, place_id)
);

create index if not exists dating_map_outing_visits_place_idx
  on public.dating_map_outing_visits (place_id);

alter table public.dating_map_outing_visits enable row level security;

drop policy if exists dating_map_outing_visits_read on public.dating_map_outing_visits;
create policy dating_map_outing_visits_read
  on public.dating_map_outing_visits
  for select
  to anon, authenticated
  using ((select public.dating_map_request_authorized()));

grant select on public.dating_map_outing_visits to anon, authenticated;

-- 2. 標去過／還原（內部函式，不開放 anon 直接呼叫）
create or replace function public.dating_map_outing_apply_visit(p_log_id bigint)
returns integer
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_log public.dating_map_outing_log;
  v_went boolean;
  v_date date;
  v_count integer := 0;
  v_other bigint;
  r record;
begin
  select * into v_log from public.dating_map_outing_log where id = p_log_id;
  if v_log.id is null then
    return 0;
  end if;

  v_went := v_log.feedback in ('loved', 'ok', 'meh');

  if v_went then
    -- 去過日期用推薦的目標日，但不晚於今天（台北）
    v_date := least(v_log.target_date, (now() at time zone 'Asia/Taipei')::date);

    with stops as (
      select distinct s.place_id
      from public.dating_map_guide_stops s
      where s.guide_id = v_log.guide_id
        and s.place_id is not null
    ),
    todo as (
      select p.id, p.status, p.visit_date
      from public.dating_map_places p
      join stops st on st.place_id = p.id
      where p.status <> 'done'
      for update of p
    ),
    rec as (
      insert into public.dating_map_outing_visits (log_id, place_id, prev_status, prev_visit_date, marked_visit_date)
      select p_log_id, t.id, t.status, t.visit_date, coalesce(t.visit_date, v_date)
      from todo t
      on conflict (log_id, place_id) do nothing
      returning place_id, marked_visit_date
    )
    update public.dating_map_places p
    set status = 'done',
        visit_date = rc.marked_visit_date
    from rec rc
    where p.id = rc.place_id;
    get diagnostics v_count = row_count;
  else
    -- 改成沒去或清掉回饋：只還原「還是這次標的樣子」的地點，手動改過的不動；
    -- 同一個地點若還在別次「有去」的出遊裡，就留著去過，並把還原資料轉給那次
    for r in
      delete from public.dating_map_outing_visits v
      where v.log_id = p_log_id
      returning v.place_id, v.prev_status, v.prev_visit_date, v.marked_visit_date
    loop
      select l2.id into v_other
      from public.dating_map_outing_log l2
      join public.dating_map_guide_stops s2 on s2.guide_id = l2.guide_id
      where s2.place_id = r.place_id
        and l2.id <> p_log_id
        and l2.feedback in ('loved', 'ok', 'meh')
      order by l2.target_date, l2.id
      limit 1;

      if v_other is not null then
        insert into public.dating_map_outing_visits (log_id, place_id, prev_status, prev_visit_date, marked_visit_date)
        values (v_other, r.place_id, r.prev_status, r.prev_visit_date, r.marked_visit_date)
        on conflict (log_id, place_id) do nothing;
      else
        update public.dating_map_places p
        set status = r.prev_status,
            visit_date = r.prev_visit_date
        where p.id = r.place_id
          and p.status = 'done'
          and p.visit_date is not distinct from r.marked_visit_date;
        if found then
          v_count := v_count + 1;
        end if;
      end if;
    end loop;
  end if;

  return v_count;
end;
$$;

revoke all on function public.dating_map_outing_apply_visit(bigint) from public, anon, authenticated;

-- 3. 回饋欄位一變就套用（dating_map_outing_feedback 一次更新同週末同懶人包的多列，每列各跑一次，
--    第二列遇到已經是去過的地點會略過，所以不會重複記）
create or replace function public.dating_map_outing_log_visit_trigger()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
begin
  if (old.feedback in ('loved', 'ok', 'meh')) is distinct from (new.feedback in ('loved', 'ok', 'meh')) then
    perform public.dating_map_outing_apply_visit(new.id);
  end if;
  return null;
end;
$$;

revoke all on function public.dating_map_outing_log_visit_trigger() from public, anon, authenticated;

drop trigger if exists dating_map_outing_log_visit on public.dating_map_outing_log;
create trigger dating_map_outing_log_visit
  after update of feedback on public.dating_map_outing_log
  for each row
  execute function public.dating_map_outing_log_visit_trigger();

-- 4. 補上線前已經回饋過「有去」的紀錄（目前 2 筆）
do $$
declare
  r record;
begin
  for r in
    select id from public.dating_map_outing_log
    where feedback in ('loved', 'ok', 'meh')
    order by id
  loop
    perform public.dating_map_outing_apply_visit(r.id);
  end loop;
end $$;

-- 還原（不要這個功能時）：
--   drop trigger if exists dating_map_outing_log_visit on public.dating_map_outing_log;
--   update public.dating_map_places p set status = v.prev_status, visit_date = v.prev_visit_date
--     from public.dating_map_outing_visits v where p.id = v.place_id;
--   drop table public.dating_map_outing_visits;
