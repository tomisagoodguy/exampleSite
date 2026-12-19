-- 活動說明改存全文：上限 300 → 2000 字
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）。可重複執行；不刪任何資料
-- 跑完後部署新版 line-webhook，下一次 /events-sync（每天 04:00）就會把舊的半截說明補成全文
begin;

alter table public.dating_map_events drop constraint if exists dating_map_events_summary_check;
alter table public.dating_map_events
  add constraint dating_map_events_summary_check
  check (summary is null or char_length(summary) <= 2000);

-- 兩支寫入函式只換 summary 的截斷長度，其他照線上現況
do $$
declare
  v_fn record;
  v_def text;
  v_new text;
begin
  for v_fn in
    select p.oid, p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('dating_map_upsert_events', 'dating_map_save_event')
  loop
    v_def := pg_get_functiondef(v_fn.oid);
    v_new := replace(v_def, $q$'summary', '')), 300)$q$, $q$'summary', '')), 2000)$q$);
    v_new := replace(v_new, $q$p_summary, '')), 300)$q$, $q$p_summary, '')), 2000)$q$);
    if v_new <> v_def then
      execute v_new;
    elsif position('2000)' in v_def) = 0 then
      raise exception '% 找不到 summary 的截斷長度，沒有修改', v_fn.proname;
    end if;
  end loop;
end $$;

commit;
