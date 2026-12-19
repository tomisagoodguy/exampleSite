-- ⚡ 進站一次讀完：dating_map_bootstrap() 把網頁進站要的 19 個查詢包成一個 RPC，
--    手機只送一個請求，不用十幾個請求擠在一起排隊。
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 讀取權限不變：函式是 security invoker，每張表照原本的 RLS（x-dating-map-pass）判斷，沒帶密碼就全是空陣列。
-- ⚠️ 每一段要跟 src/apps/adventure-map/supabase.ts 對應的 fetch 函式「查哪些欄位、怎麼排序、怎麼篩」一模一樣：
--    改了網頁那邊的查詢，這裡要一起改（鍵名寫在每段開頭）。網頁讀不到這個 RPC 時會自動改回一個一個讀。
-- 這個檔可以重複執行。

create or replace function public.dating_map_bootstrap()
returns json
language sql
stable
security invoker
set search_path to 'public'
as $$
  select json_build_object(
    -- fetchCategories：select * order by created_at
    'categories', (
      select coalesce(json_agg(t order by t.created_at), '[]'::json)
      from public.dating_map_categories t
    ),
    -- fetchPlaces：select * order by id（網頁原本分頁讀，這裡一次給完）
    'places', (
      select coalesce(json_agg(t order by t.id), '[]'::json)
      from public.dating_map_places t
    ),
    -- fetchEvents：指定欄位、end_date >= 今天（台北）、featured desc, end_date asc、最多 200
    'events', (
      select coalesce(json_agg(x), '[]'::json)
      from (
        select id, source, external_id, title, category, start_date, end_date, area, venue, address,
               lat, lng, is_indoor, is_free, cost, summary, url, featured, tags
        from public.dating_map_events
        where end_date >= (now() at time zone 'Asia/Taipei')::date
        order by featured desc, end_date asc
        limit 200
      ) x
    ),
    -- fetchEventTaste（一）：dating_map_event_taste 的 kind, key, weight
    'event_taste', (
      select coalesce(json_agg(json_build_object('kind', t.kind, 'key', t.key, 'weight', t.weight)), '[]'::json)
      from public.dating_map_event_taste t
    ),
    -- fetchEventTaste（二）：event_id 不是 null 的反應，最多 1000
    'event_signals', (
      select coalesce(json_agg(x), '[]'::json)
      from (
        select event_id, person, signal
        from public.dating_map_event_signals
        where event_id is not null
        limit 1000
      ) x
    ),
    -- fetchGuides：select *, stops:dating_map_guide_stops(*) order by sort_order
    'guides', (
      select coalesce(json_agg(g order by g.sort_order), '[]'::json)
      from (
        select gd.*,
               coalesce((select json_agg(s) from public.dating_map_guide_stops s where s.guide_id = gd.id), '[]'::json) as stops
        from public.dating_map_guides gd
      ) g
    ),
    -- fetchOccasions：指定欄位 order by start_date
    'occasions', (
      select coalesce(json_agg(json_build_object(
        'key', t.key, 'label', t.label, 'emoji', t.emoji, 'kind', t.kind,
        'start_date', t.start_date, 'end_date', t.end_date, 'lead_days', t.lead_days
      ) order by t.start_date), '[]'::json)
      from public.dating_map_occasions t
    ),
    -- fetchFeastDates：settings 裡 key = 'feast_dates' 的 value
    'settings_feast', (
      select coalesce(json_agg(json_build_object('value', t.value)), '[]'::json)
      from public.dating_map_settings t
      where t.key = 'feast_dates'
    ),
    -- fetchStories（一）：景點故事
    'place_stories', (
      select coalesce(json_agg(json_build_object(
        'place_id', t.place_id, 'teaser', t.teaser, 'story', t.story, 'fun_fact', t.fun_fact, 'sources', t.sources
      )), '[]'::json)
      from public.dating_map_place_stories t
    ),
    -- fetchStories（二）：懶人包開場
    'guide_stories', (
      select coalesce(json_agg(json_build_object('guide_id', t.guide_id, 'intro', t.intro, 'sources', t.sources)), '[]'::json)
      from public.dating_map_guide_stories t
    ),
    -- fetchAchievements：select *, links:dating_map_achievement_places(place_id) order by sort_order
    'achievements', (
      select coalesce(json_agg(a order by a.sort_order), '[]'::json)
      from (
        select ac.*,
               coalesce((select json_agg(json_build_object('place_id', l.place_id))
                         from public.dating_map_achievement_places l where l.achievement_id = ac.id), '[]'::json) as links
        from public.dating_map_achievements ac
      ) a
    ),
    -- fetchTrips：指定欄位 order by sort_order asc nulls last
    'trips', (
      select coalesce(json_agg(json_build_object(
        'slug', t.slug, 'title', t.title, 'summary', t.summary, 'date_text', t.date_text, 'emoji', t.emoji,
        'tags', t.tags, 'area_prefix', t.area_prefix, 'has_html', t.has_html, 'proposed_by', t.proposed_by
      ) order by t.sort_order asc nulls last), '[]'::json)
      from public.dating_map_docs t
    ),
    -- fetchCountyStamps：指定欄位 order by stamped_on
    'county_stamps', (
      select coalesce(json_agg(json_build_object(
        'county', t.county, 'stamped_on', t.stamped_on, 'note', t.note, 'stamped_by', t.stamped_by
      ) order by t.stamped_on), '[]'::json)
      from public.dating_map_county_stamps t
    ),
    -- fetchLedger：select * order by spent_on desc, id desc
    'ledger', (
      select coalesce(json_agg(t order by t.spent_on desc, t.id desc), '[]'::json)
      from public.dating_map_ledger t
    ),
    -- fetchLedgerBalances：指定欄位 order by checked_on desc, id desc
    'ledger_balances', (
      select coalesce(json_agg(json_build_object(
        'id', t.id, 'checked_on', t.checked_on, 'bank', t.bank, 'card_owed', t.card_owed,
        'own_pending', t.own_pending, 'book_balance', t.book_balance, 'note', t.note, 'created_by', t.created_by
      ) order by t.checked_on desc, t.id desc), '[]'::json)
      from public.dating_map_ledger_balances t
    ),
    -- fetchLedgerCategories：指定欄位 order by sort_order
    'ledger_categories', (
      select coalesce(json_agg(json_build_object(
        'key', t.key, 'label', t.label, 'emoji', t.emoji, 'color', t.color, 'hidden', t.hidden, 'monthly_budget', t.monthly_budget
      ) order by t.sort_order), '[]'::json)
      from public.dating_map_ledger_categories t
    ),
    -- fetchLedgerSettings：settings 全部的 key, value
    'settings', (
      select coalesce(json_agg(json_build_object('key', t.key, 'value', t.value)), '[]'::json)
      from public.dating_map_settings t
    ),
    -- fetchPersonalSpend：指定欄位 order by spent_on desc, id desc
    'personal_spend', (
      select coalesce(json_agg(json_build_object(
        'id', t.id, 'spent_on', t.spent_on, 'auth_time', t.auth_time, 'card', t.card,
        'merchant', t.merchant, 'category', t.category, 'amount', t.amount
      ) order by t.spent_on desc, t.id desc), '[]'::json)
      from public.dating_map_personal_spend t
    ),
    -- fetchBankTx：指定欄位 order by tx_date desc, id desc
    'bank_tx', (
      select coalesce(json_agg(json_build_object(
        'id', t.id, 'institution', t.institution, 'account', t.account, 'tx_date', t.tx_date, 'summary', t.summary,
        'memo', t.memo, 'amount', t.amount, 'flow', t.flow, 'kind', t.kind
      ) order by t.tx_date desc, t.id desc), '[]'::json)
      from public.dating_map_bank_tx t
    ),
    -- fetchBankBalances：指定欄位 order by as_of desc, id desc
    'bank_balances', (
      select coalesce(json_agg(json_build_object(
        'institution', t.institution, 'account', t.account, 'kind', t.kind, 'as_of', t.as_of, 'balance', t.balance
      ) order by t.as_of desc, t.id desc), '[]'::json)
      from public.dating_map_bank_balances t
    )
  );
$$;

revoke all on function public.dating_map_bootstrap() from public;
grant execute on function public.dating_map_bootstrap() to anon, authenticated;

-- 還原：drop function public.dating_map_bootstrap(); 網頁會自動改回一個一個讀。
