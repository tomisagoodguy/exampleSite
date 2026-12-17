-- 📤 懶人包分享給朋友（change: guide-share）
-- 朋友沒有密碼，所以每條懶人包可以開一個隨機連結 /adventure-map/share/?t=<token>，只看得到那一條路線。
-- 公開函式只回路線本身：標題、摘要、各站時間／交通／說明／必點／花費／座標；
-- 不回誰提案、按讚、收藏、去過、帳本，住宿（category = 'stay'）的站不列，避免露出住哪裡。
-- 關掉＝刪掉那一列，舊連結立刻失效；再開會換一個新網址。
-- 部署順序：先跑這支 SQL，再部署 line-webhook 與網站（沒跑 SQL 時兩邊照樣分享文字，只是沒有連結）

-- 1. 每條懶人包最多一個分享連結；RLS 開著且不給任何 policy，只能透過下面的函式讀寫
create table if not exists public.dating_map_guide_shares (
  guide_id bigint primary key references public.dating_map_guides(id) on delete cascade,
  token text not null unique check (token ~ '^[0-9a-f]{32}$'),
  created_by text,
  created_at timestamptz not null default now()
);

alter table public.dating_map_guide_shares enable row level security;
revoke all on table public.dating_map_guide_shares from anon, authenticated;

-- 2. 開連結（已經開過就回原本那個），要密碼
create or replace function public.dating_map_share_guide(
  p_passphrase text,
  p_guide_id bigint,
  p_by text default null
)
returns text
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_token text;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if not exists (select 1 from public.dating_map_guides where id = p_guide_id) then
    raise exception '找不到這條懶人包';
  end if;

  insert into public.dating_map_guide_shares (guide_id, token, created_by)
  values (p_guide_id, replace(gen_random_uuid()::text, '-', ''), nullif(left(trim(coalesce(p_by, '')), 40), ''))
  on conflict (guide_id) do nothing;

  select token into v_token from public.dating_map_guide_shares where guide_id = p_guide_id;
  return v_token;
end;
$$;

-- 3. 關掉連結，要密碼；回傳原本有沒有開
create or replace function public.dating_map_unshare_guide(
  p_passphrase text,
  p_guide_id bigint
)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $$
declare
  v_count int;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  delete from public.dating_map_guide_shares where guide_id = p_guide_id;
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;

-- 4. 朋友看的頁面：只憑 token 讀一條路線，不用密碼；token 不對或已關掉回 null
create or replace function public.dating_map_shared_guide(p_token text)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'extensions'
as $$
  select jsonb_build_object(
    'title', g.title,
    'summary', g.summary,
    'duration', g.duration,
    'seasons', coalesce(to_jsonb(g.seasons), '[]'::jsonb),
    'scenes', coalesce(to_jsonb(g.scenes), '[]'::jsonb),
    'source', g.source,
    -- 旅行介紹頁（/adventure-map/<slug>/）要密碼，朋友打不開，不給
    'source_url', case when g.source_url ~ '^https?://' then g.source_url end,
    'stops', coalesce((
      select jsonb_agg(jsonb_build_object(
        'seq', s.seq,
        'label', s.label,
        'time_text', s.time_text,
        'transit', s.transit,
        'tip', s.tip,
        'must_try', s.must_try,
        'cost', s.cost,
        'place', case when p.id is null then null else jsonb_build_object(
          'name', p.name,
          'category', p.category,
          'lat', p.lat,
          'lng', p.lng,
          'area', p.area
        ) end
      ) order by s.seq)
      from public.dating_map_guide_stops s
      left join public.dating_map_places p on p.id = s.place_id
      where s.guide_id = g.id
        and (p.category is null or p.category <> 'stay')
    ), '[]'::jsonb)
  )
  from public.dating_map_guide_shares sh
  join public.dating_map_guides g on g.id = sh.guide_id
  where p_token ~ '^[0-9a-f]{32}$'
    and sh.token = p_token;
$$;

revoke all on function public.dating_map_share_guide(text, bigint, text) from public;
revoke all on function public.dating_map_unshare_guide(text, bigint) from public;
revoke all on function public.dating_map_shared_guide(text) from public;
grant execute on function public.dating_map_share_guide(text, bigint, text) to anon, authenticated, service_role;
grant execute on function public.dating_map_unshare_guide(text, bigint) to anon, authenticated, service_role;
grant execute on function public.dating_map_shared_guide(text) to anon, authenticated, service_role;
