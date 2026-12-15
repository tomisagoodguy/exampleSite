-- 兩人群組模式：記住阿康和寶寶一起的 LINE 群組，「💞 你們都想去」等兩人共用的通知改推到群組（change: line-five）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 前置：先跑過 dating_map_outing_feedback.sql（建 dating_map_settings）
-- 順序：整份執行本檔 → 部署 line-webhook → 在群組裡打「綁定群組」。
--       反過來時 bot 寫不進設定，回「綁定失敗」，通知照舊私訊各推一則

-- 設定存在 dating_map_settings 的 line_group：{"id":"C…","by":"阿康","at":"2026-12-15T…"}
-- p_group_id 傳 null 就是解除綁定（刪掉這列），通知回到私訊
create or replace function public.dating_map_set_line_group(
  p_passphrase text,
  p_group_id text,
  p_actor text
)
returns void
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_actor text := trim(coalesce(p_actor, ''));
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if char_length(v_actor) not between 1 and 40 then
    raise exception '參數不合法';
  end if;
  if p_group_id is null then
    delete from public.dating_map_settings where key = 'line_group';
    return;
  end if;
  if p_group_id !~ '^C[0-9a-f]{32}$' then
    raise exception '群組 ID 格式不對';
  end if;
  insert into public.dating_map_settings (key, value)
  values ('line_group', jsonb_build_object('id', p_group_id, 'by', v_actor, 'at', now()))
  on conflict (key) do update set value = excluded.value, updated_at = now();
end;
$$;
revoke all on function public.dating_map_set_line_group(text, text, text) from public;
grant execute on function public.dating_map_set_line_group(text, text, text) to anon, authenticated;
