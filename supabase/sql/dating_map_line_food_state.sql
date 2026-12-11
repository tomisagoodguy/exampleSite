-- LINE「找吃的」定位暫存：記住每人最近定位（30 分鐘有效）與待找類型（5 分鐘有效）
-- 開啟 RLS 不建 policy，只透過驗密碼（x-dating-map-pass）的 SECURITY DEFINER RPC 存取
create table public.dating_map_line_food_state (
  actor text primary key check (char_length(actor) between 1 and 20),
  lat double precision check (lat is null or (lat >= -90 and lat <= 90)),
  lng double precision check (lng is null or (lng >= -180 and lng <= 180)),
  label text check (label is null or char_length(label) <= 40),
  loc_at timestamptz,
  pending_kind text check (pending_kind is null or char_length(pending_kind) between 1 and 20),
  pending_at timestamptz
);
alter table public.dating_map_line_food_state enable row level security;

create function public.dating_map_line_set_location(
  p_actor text,
  p_lat double precision,
  p_lng double precision,
  p_label text default null
)
returns table(pending_kind text)
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_pending text;
  v_label text;
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  if p_actor is null or char_length(trim(p_actor)) not between 1 and 20 then
    raise exception '操作者不合法';
  end if;
  if p_lat is null or p_lat = 'NaN'::double precision or p_lat < -90 or p_lat > 90
     or p_lng is null or p_lng = 'NaN'::double precision or p_lng < -180 or p_lng > 180 then
    raise exception '座標不合法';
  end if;

  v_label := coalesce(nullif(left(trim(coalesce(p_label, '')), 40), ''), '目前位置');

  select s.pending_kind into v_pending
  from public.dating_map_line_food_state s
  where s.actor = trim(p_actor)
    and s.pending_kind is not null
    and s.pending_at >= now() - interval '5 minutes'
  for update;

  insert into public.dating_map_line_food_state (actor, lat, lng, label, loc_at, pending_kind, pending_at)
  values (trim(p_actor), p_lat, p_lng, v_label, now(), null, null)
  on conflict (actor) do update set
    lat = excluded.lat,
    lng = excluded.lng,
    label = excluded.label,
    loc_at = excluded.loc_at,
    pending_kind = null,
    pending_at = null;

  return query select v_pending;
end;
$$;

create function public.dating_map_line_get_location(p_actor text)
returns table(lat double precision, lng double precision, label text)
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  if p_actor is null or char_length(trim(p_actor)) not between 1 and 20 then
    raise exception '操作者不合法';
  end if;

  return query
  select s.lat, s.lng, coalesce(s.label, '目前位置')
  from public.dating_map_line_food_state s
  where s.actor = trim(p_actor)
    and s.lat is not null
    and s.lng is not null
    and s.loc_at >= now() - interval '30 minutes';
end;
$$;

create function public.dating_map_line_set_pending_food(p_actor text, p_kind text)
returns void
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  if p_actor is null or char_length(trim(p_actor)) not between 1 and 20 then
    raise exception '操作者不合法';
  end if;

  if p_kind is null then
    update public.dating_map_line_food_state
    set pending_kind = null, pending_at = null
    where actor = trim(p_actor);
    return;
  end if;

  if char_length(trim(p_kind)) not between 1 and 20 then
    raise exception '食物類型不合法';
  end if;

  insert into public.dating_map_line_food_state (actor, pending_kind, pending_at)
  values (trim(p_actor), trim(p_kind), now())
  on conflict (actor) do update set
    pending_kind = excluded.pending_kind,
    pending_at = excluded.pending_at;
end;
$$;

create or replace function public.dating_map_line_get_all_locations(p_window_minutes integer default 60)
returns table(actor text, lat double precision, lng double precision, label text, loc_at timestamptz)
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_minutes integer;
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;

  v_minutes := greatest(1, least(coalesce(p_window_minutes, 60), 180));

  return query
  select s.actor, s.lat, s.lng, coalesce(s.label, '目前位置'), s.loc_at
  from public.dating_map_line_food_state s
  where s.lat is not null
    and s.lng is not null
    and s.loc_at >= now() - make_interval(mins => v_minutes)
  order by s.loc_at desc;
end;
$$;
