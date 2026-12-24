-- 成就心得改成兩人各寫一份：notes = {"阿康": "...", "小黃": "..."}
-- 原本的 done_note 只有一格、只有解鎖的人寫得到；搬進 notes[done_by] 後不再使用（欄位保留，dating_map_set_achievement 不動）
-- 部署順序：先跑這支 SQL，再部署網站（前端讀 notes 欄位、呼叫 dating_map_set_achievement_note）

-- 1. 欄位
alter table public.dating_map_achievements
  add column if not exists notes jsonb not null default '{}'::jsonb;

alter table public.dating_map_achievements drop constraint if exists dating_map_achievements_notes_check;
alter table public.dating_map_achievements
  add constraint dating_map_achievements_notes_check check (
    jsonb_typeof(notes) = 'object'
    and not jsonb_path_exists(notes, '$.* ? (@.type() != "string")')
  );

-- 2. 舊心得搬到解鎖的人名下；沒記是誰解鎖的就留在 done_note（前端仍會顯示）
update public.dating_map_achievements
set notes = notes || jsonb_build_object(trim(done_by), done_note),
    done_note = null
where done_note is not null
  and char_length(trim(coalesce(done_note, ''))) > 0
  and char_length(trim(coalesce(done_by, ''))) between 1 and 40
  and not notes ? trim(done_by);

-- 3. 寫／改自己的心得；空字串＝刪掉自己那份
create or replace function public.dating_map_set_achievement_note(
  p_passphrase text,
  p_id bigint,
  p_identity text,
  p_note text
)
returns public.dating_map_achievements
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_row public.dating_map_achievements;
  v_who text := trim(coalesce(p_identity, ''));
  v_note text := trim(coalesce(p_note, ''));
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if char_length(v_who) not between 1 and 40 then
    raise exception '不知道是誰寫的';
  end if;
  if char_length(v_note) > 2000 then
    raise exception '心得太長（最多 2000 字）';
  end if;

  update public.dating_map_achievements
  set notes = case when v_note = '' then notes - v_who else notes || jsonb_build_object(v_who, v_note) end
  where id = p_id
  returning * into v_row;

  if v_row.id is null then
    raise exception '找不到這個成就';
  end if;
  return v_row;
end;
$$;

revoke all on function public.dating_map_set_achievement_note(text, bigint, text, text) from public;
grant execute on function public.dating_map_set_achievement_note(text, bigint, text, text) to anon, authenticated;
