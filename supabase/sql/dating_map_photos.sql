-- 回憶照片紀錄（圖檔在私有 Cloudflare R2，這裡只記掛在哪、說明、大小與誰上傳）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv），規格在 openspec/changes/adventure-map-photo-upload/
-- 只新增、不含 DROP，可重複執行。讀取走 RLS（x-dating-map-pass），寫入一律走驗密碼的 RPC

create table if not exists public.dating_map_photos (
  id bigint generated always as identity primary key,
  object_key uuid not null unique,
  target_kind text not null check (target_kind in ('place', 'achievement')),
  -- 刻意不設外鍵：地點或成就被刪時照片要留著，target_name 記下原本的名稱
  target_id bigint not null,
  target_name text not null,
  caption text not null default '' check (char_length(caption) <= 200),
  -- 大圖＋縮圖的總大小
  bytes integer not null check (bytes between 1 and 2200000),
  width integer not null check (width between 1 and 1600),
  height integer not null check (height between 1 and 1600),
  uploaded_by text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by text,
  -- 從 repo 搬來的舊照片原路徑，例如 ach-18/01.jpg
  legacy_path text unique
);

-- 手機記的拍照時間（當地時間，沒有時區）；照片本身沒寫就留空，不拿上傳時間代替
alter table public.dating_map_photos add column if not exists taken_at timestamp;

alter table public.dating_map_photos enable row level security;
revoke all on public.dating_map_photos from anon, authenticated;
grant select on public.dating_map_photos to anon, authenticated;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'dating_map_photos' and policyname = 'dating_map_photos_select'
  ) then
    create policy dating_map_photos_select on public.dating_map_photos
      for select to anon, authenticated
      using ((select public.dating_map_request_authorized()));
  end if;
end;
$$;

create or replace trigger dating_map_photos_touch_sync
  after insert or update or delete on public.dating_map_photos
  for each statement execute function public.dating_map_touch_sync();

-- 對象目前的名稱；不存在就丟錯（只給下面的 RPC 用，不開放呼叫）
create or replace function public.dating_map_photo_target_name(p_kind text, p_id bigint)
returns text
language plpgsql
stable
set search_path to 'public'
as $$
declare
  v_name text;
begin
  if p_kind = 'place' then
    select name into v_name from public.dating_map_places where id = p_id;
  elsif p_kind = 'achievement' then
    select title into v_name from public.dating_map_achievements where id = p_id;
  else
    raise exception '照片只能掛在地點或成就上';
  end if;
  if v_name is null then
    raise exception '找不到要掛照片的地點或成就';
  end if;
  return v_name;
end;
$$;

-- 用量（含垃圾桶）與可永久清除的照片。到期由資料庫時鐘判斷，
-- 已列出的一定救不回來，Worker 才能放心先刪檔案再刪紀錄
create or replace function public.dating_map_photo_usage(p_passphrase text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  return jsonb_build_object(
    'bytes', (select coalesce(sum(bytes), 0) from public.dating_map_photos),
    'limit', 9000000000,
    'expired', (
      select coalesce(jsonb_agg(e.object_key), '[]'::jsonb)
      from (
        select object_key from public.dating_map_photos
        where deleted_at <= now() - interval '30 days'
        order by deleted_at, id
        limit 20
      ) e
    )
  );
end;
$$;

-- 新增紀錄；同一個 uuid 重送時回傳原紀錄（在垃圾桶裡的也一樣），不會變兩張
create or replace function public.dating_map_photo_add(
  p_passphrase text,
  p_object_key uuid,
  p_target_kind text,
  p_target_id bigint,
  p_caption text,
  p_bytes integer,
  p_width integer,
  p_height integer,
  p_legacy_path text,
  p_taken_at timestamp
)
returns public.dating_map_photos
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_row public.dating_map_photos;
  v_caption text := trim(coalesce(p_caption, ''));
  v_legacy text := nullif(trim(coalesce(p_legacy_path, '')), '');
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  -- 同時上傳時排隊，加總才不會兩邊都以為還有空間
  perform pg_advisory_xact_lock(hashtext('dating_map_photos'));

  select * into v_row from public.dating_map_photos where object_key = p_object_key;
  if found then
    return v_row;
  end if;
  if char_length(v_caption) > 200 then
    raise exception '說明太長（最多 200 字）';
  end if;
  if v_legacy is not null and exists (select 1 from public.dating_map_photos where legacy_path = v_legacy) then
    raise exception '這張舊照片已經搬過了';
  end if;
  if (select coalesce(sum(bytes), 0) from public.dating_map_photos) + p_bytes > 9000000000 then
    -- PT507：PostgREST 會回 HTTP 507
    raise exception '照片空間已滿，先清掉一些照片再上傳' using errcode = 'PT507';
  end if;

  insert into public.dating_map_photos
    (object_key, target_kind, target_id, target_name, caption, bytes, width, height, uploaded_by, legacy_path, taken_at)
  values (
    p_object_key, p_target_kind, p_target_id,
    public.dating_map_photo_target_name(p_target_kind, p_target_id),
    v_caption, p_bytes, p_width, p_height, public.dating_map_request_actor(), v_legacy, p_taken_at
  )
  returning * into v_row;
  return v_row;
end;
$$;

-- 沒帶拍照時間的舊呼叫方式，轉給上面那支
create or replace function public.dating_map_photo_add(
  p_passphrase text,
  p_object_key uuid,
  p_target_kind text,
  p_target_id bigint,
  p_caption text,
  p_bytes integer,
  p_width integer,
  p_height integer,
  p_legacy_path text default null
)
returns public.dating_map_photos
language sql
security definer
set search_path to 'public', 'extensions'
as $$
  select public.dating_map_photo_add(
    p_passphrase, p_object_key, p_target_kind, p_target_id, p_caption, p_bytes, p_width, p_height, p_legacy_path, null::timestamp
  );
$$;

create or replace function public.dating_map_photo_caption(p_passphrase text, p_id bigint, p_caption text)
returns public.dating_map_photos
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_row public.dating_map_photos;
  v_caption text := trim(coalesce(p_caption, ''));
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if char_length(v_caption) > 200 then
    raise exception '說明太長（最多 200 字）';
  end if;
  update public.dating_map_photos set caption = v_caption
  where id = p_id and deleted_at is null
  returning * into v_row;
  if v_row.id is null then
    raise exception '找不到這張照片';
  end if;
  return v_row;
end;
$$;

create or replace function public.dating_map_photo_move(
  p_passphrase text,
  p_id bigint,
  p_target_kind text,
  p_target_id bigint
)
returns public.dating_map_photos
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_row public.dating_map_photos;
  v_name text;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  v_name := public.dating_map_photo_target_name(p_target_kind, p_target_id);
  update public.dating_map_photos
  set target_kind = p_target_kind, target_id = p_target_id, target_name = v_name
  where id = p_id and deleted_at is null
  returning * into v_row;
  if v_row.id is null then
    raise exception '找不到這張照片';
  end if;
  return v_row;
end;
$$;

-- 丟進垃圾桶；已經在裡面的保留原本的刪除時間，不會重新起算 30 天
create or replace function public.dating_map_photo_trash(p_passphrase text, p_id bigint)
returns public.dating_map_photos
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_row public.dating_map_photos;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  update public.dating_map_photos
  set deleted_by = case when deleted_at is null then public.dating_map_request_actor() else deleted_by end,
      deleted_at = coalesce(deleted_at, now())
  where id = p_id
  returning * into v_row;
  if v_row.id is null then
    raise exception '找不到這張照片';
  end if;
  return v_row;
end;
$$;

create or replace function public.dating_map_photo_restore(p_passphrase text, p_id bigint)
returns public.dating_map_photos
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_row public.dating_map_photos;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  update public.dating_map_photos set deleted_at = null, deleted_by = null
  where id = p_id and (deleted_at is null or deleted_at > now() - interval '30 days')
  returning * into v_row;
  if v_row.id is null then
    raise exception '這張照片刪除超過 30 天，不能救回了';
  end if;
  return v_row;
end;
$$;

-- 永久刪除紀錄；只刪滿 30 天的，回傳刪了幾筆
create or replace function public.dating_map_photo_purge(p_passphrase text, p_object_keys uuid[])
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
  delete from public.dating_map_photos
  where object_key = any (p_object_keys) and deleted_at <= now() - interval '30 days';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.dating_map_photo_target_name(text, bigint) from public, anon, authenticated;
revoke all on function public.dating_map_photo_usage(text) from public;
revoke all on function public.dating_map_photo_add(text, uuid, text, bigint, text, integer, integer, integer, text) from public;
revoke all on function public.dating_map_photo_add(text, uuid, text, bigint, text, integer, integer, integer, text, timestamp) from public;
revoke all on function public.dating_map_photo_caption(text, bigint, text) from public;
revoke all on function public.dating_map_photo_move(text, bigint, text, bigint) from public;
revoke all on function public.dating_map_photo_trash(text, bigint) from public;
revoke all on function public.dating_map_photo_restore(text, bigint) from public;
revoke all on function public.dating_map_photo_purge(text, uuid[]) from public;
grant execute on function public.dating_map_photo_usage(text) to anon, authenticated;
grant execute on function public.dating_map_photo_add(text, uuid, text, bigint, text, integer, integer, integer, text) to anon, authenticated;
grant execute on function public.dating_map_photo_add(text, uuid, text, bigint, text, integer, integer, integer, text, timestamp) to anon, authenticated;
grant execute on function public.dating_map_photo_caption(text, bigint, text) to anon, authenticated;
grant execute on function public.dating_map_photo_move(text, bigint, text, bigint) to anon, authenticated;
grant execute on function public.dating_map_photo_trash(text, bigint) to anon, authenticated;
grant execute on function public.dating_map_photo_restore(text, bigint) to anon, authenticated;
grant execute on function public.dating_map_photo_purge(text, uuid[]) to anon, authenticated;
