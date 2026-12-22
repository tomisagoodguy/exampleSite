-- ⚡ 進站資料指紋比對：回訪時若資料庫沒有任何變動，只回傳 ~70 bytes 的 { ok: true, unchanged: true, version }，
--    直接跳過 2 MB+ 的全量 JSON 查詢、下載、解析、寫入 IndexedDB 與整頁重畫。
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 前置：dating_map_bootstrap.sql
-- 這個檔可以重複執行。

create or replace function public.dating_map_data_version()
returns text
language sql
stable
security invoker
set search_path to 'public'
as $$
  select case
    when current_user = any (array['anon', 'authenticated']::name[])
         and not (select public.dating_map_request_authorized())
      then null
    else md5(concat_ws('|',
      ((now() at time zone 'Asia/Taipei')::date)::text,
      (select coalesce(max(changed_at)::text, '') || ':' || count(*) from public.dating_map_sync),
      (select coalesce(max(id)::text, '') || ':' || count(*) from public.dating_map_events),
      (select coalesce(max(updated_at)::text, '') || ':' || count(*) from public.dating_map_event_signals),
      (select count(*)::text from public.dating_map_settings),
      (select count(*)::text from public.dating_map_occasions),
      (select coalesce(max(stamped_on)::text, '') || ':' || count(*) from public.dating_map_county_stamps),
      (select count(*)::text from public.dating_map_categories)
    ))
  end;
$$;

revoke all on function public.dating_map_data_version() from public;
grant execute on function public.dating_map_data_version() to anon, authenticated;

create or replace function public.dating_map_bootstrap_if_changed(p_version text default null)
returns json
language plpgsql
stable
security invoker
set search_path to 'public'
as $$
declare
  v_ver text;
begin
  v_ver := public.dating_map_data_version();
  if v_ver is null then
    return json_build_object('ok', false);
  end if;
  if p_version is not null and p_version <> '' and p_version = v_ver then
    return json_build_object('ok', true, 'unchanged', true, 'version', v_ver);
  end if;
  return json_build_object(
    'ok', true,
    'unchanged', false,
    'version', v_ver,
    'data', public.dating_map_bootstrap()
  );
end;
$$;

revoke all on function public.dating_map_bootstrap_if_changed(text) from public;
grant execute on function public.dating_map_bootstrap_if_changed(text) to anon, authenticated;
