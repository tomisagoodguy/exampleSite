-- 破關地圖資料庫的完整結構（資料表、限制、函式、view、trigger、RLS、權限），2026-12-26 從正式資料庫匯出。
-- 用途：配合 scripts/restore-backup.py 從零重建。平常的改動仍寫在各自的 .sql；結構改過後要重新匯出這份。
-- 不含：資料、密碼、vault 密鑰、cron 定時工作。

create extension if not exists "pg_stat_statements" with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists "pgcrypto" with schema extensions;
create extension if not exists "supabase_vault" with schema vault;
create extension if not exists "pg_net" with schema public;
create extension if not exists "pg_cron" with schema pg_catalog;

set check_function_bodies = off;
set search_path = public, extensions;

create table public.dating_map_achievement_places (
  achievement_id bigint not null,
  place_id bigint not null
);

create table public.dating_map_achievements (
  id bigint generated always as identity not null,
  category text not null,
  title text not null,
  emoji text,
  description text,
  difficulty smallint default 2 not null,
  when_text text,
  sort_order integer default 0 not null,
  done_date date,
  done_by text,
  done_note text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  notes jsonb default '{}'::jsonb not null
);

create table public.dating_map_bank_balances (
  id bigint generated always as identity not null,
  institution text not null,
  account text not null,
  kind text not null,
  as_of date not null,
  balance bigint not null,
  created_at timestamp with time zone default now() not null
);

create table public.dating_map_bank_tx (
  id bigint generated always as identity not null,
  institution text not null,
  account text not null,
  statement_month date not null,
  seq integer not null,
  tx_date date not null,
  tx_time text,
  summary text not null,
  memo text default ''::text not null,
  amount bigint not null,
  balance_after bigint,
  flow text not null,
  kind text not null,
  created_at timestamp with time zone default now() not null
);

create table public.dating_map_categories (
  key text not null,
  label text not null,
  color text not null,
  created_by text,
  created_at timestamp with time zone default now() not null
);

create table public.dating_map_county_stamps (
  county text not null,
  stamped_on date not null,
  note text,
  stamped_by text,
  created_at timestamp with time zone default now() not null
);

create table public.dating_map_docs (
  slug text not null,
  title text not null,
  html text default ''::text not null,
  updated_at timestamp with time zone default now() not null,
  summary text,
  date_text text,
  emoji text,
  tags text[] default '{}'::text[] not null,
  sort_order integer,
  area_prefix text,
  proposed_by text,
  has_html boolean generated always as ((html <> ''::text)) stored
);

create table public.dating_map_event_signals (
  id bigint generated always as identity not null,
  event_id bigint,
  event_key text not null,
  person text not null,
  signal text not null,
  title text not null,
  category text not null,
  tags text[] default '{}'::text[] not null,
  area text,
  venue text,
  is_free boolean default false not null,
  is_indoor boolean default true not null,
  place_id bigint,
  via text default 'line'::text not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.dating_map_event_taste_cache (
  kind text not null,
  key text not null,
  raw numeric not null,
  weight numeric not null,
  n bigint not null
);

create table public.dating_map_events (
  id bigserial not null,
  source text not null,
  external_id text not null,
  title text not null,
  category text not null,
  start_date date not null,
  end_date date not null,
  area text,
  venue text,
  address text,
  lat double precision,
  lng double precision,
  is_indoor boolean default true not null,
  is_free boolean default false not null,
  cost text,
  summary text,
  url text,
  featured boolean default false not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  tags text[] default '{}'::text[] not null,
  dedup_key text
);

create table public.dating_map_feast_reactions (
  shop_key text not null,
  person text not null,
  name text not null,
  kinds text[] not null,
  reaction text not null,
  updated_at timestamp with time zone default now() not null
);

create table public.dating_map_feast_shops (
  id bigint generated always as identity not null,
  name text not null,
  google_place_id text not null,
  address text not null,
  area text not null,
  lat double precision not null,
  lng double precision not null,
  kinds text[] not null,
  price_min integer,
  price_max integer,
  price_note text,
  phone text,
  closed_weekdays integer[],
  reason text not null,
  buzz text,
  sources jsonb not null,
  checked_at date not null,
  hidden boolean default false not null,
  sort_order integer default 100 not null,
  created_at timestamp with time zone default now() not null
);

create table public.dating_map_food_awards (
  id bigint generated always as identity not null,
  shop_id bigint not null,
  list_key text not null,
  edition text default ''::text not null,
  award text,
  dishes text,
  source text not null,
  source_url text,
  last_seen timestamp with time zone default now() not null
);

create table public.dating_map_food_dirty (
  k integer default 1 not null,
  marked_at timestamp with time zone default now() not null
);

create table public.dating_map_food_list_cache (
  id bigint not null,
  name text not null,
  address text,
  city text,
  area text,
  lat double precision,
  lng double precision,
  cuisine text,
  food_kinds text[] default '{}'::text[] not null,
  place_id bigint,
  badges text[] default '{}'::text[] not null,
  list_keys text[] default '{}'::text[] not null,
  editions jsonb default '{}'::jsonb not null,
  dishes text,
  rank bigint default 0 not null,
  google_lists text[] default '{}'::text[] not null
);

create table public.dating_map_food_shop_google (
  shop_id bigint not null,
  google_id text,
  place jsonb,
  checked_at timestamp with time zone default now() not null
);

create table public.dating_map_food_shops (
  id bigint generated always as identity not null,
  shop_key text not null,
  name text not null,
  address text,
  city text,
  area text,
  lat double precision,
  lng double precision,
  geocode_by text,
  cuisine text,
  food_kinds text[] default '{}'::text[] not null,
  place_id bigint,
  first_seen timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.dating_map_google_saved (
  id bigint generated always as identity not null,
  source_key text not null,
  name text not null,
  lat double precision not null,
  lng double precision not null,
  list_names text[] default '{}'::text[] not null,
  food_kinds text[] default '{}'::text[] not null,
  note text,
  maps_url text,
  updated_at timestamp with time zone default now() not null,
  shop_id bigint,
  place_id bigint
);

create table public.dating_map_guide_articles (
  id bigint generated always as identity not null,
  url text not null,
  domain text not null,
  author text default ''::text not null,
  title text,
  tried_on date default CURRENT_DATE not null,
  result text not null,
  reason text,
  guide_id bigint,
  created_at timestamp with time zone default now() not null
);

create table public.dating_map_guide_shares (
  guide_id bigint not null,
  token text not null,
  created_by text,
  created_at timestamp with time zone default now() not null
);

create table public.dating_map_guide_stops (
  id bigint generated always as identity not null,
  guide_id bigint not null,
  seq integer not null,
  place_id bigint,
  label text not null,
  time_text text,
  transit text,
  tip text,
  must_try text,
  cost text
);

create table public.dating_map_guide_stories (
  guide_id bigint not null,
  intro text not null,
  sources jsonb not null,
  written_by text not null,
  checked_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.dating_map_guides (
  id bigint generated always as identity not null,
  title text not null,
  summary text,
  region text,
  source text,
  source_url text,
  tags text[] default '{}'::text[] not null,
  sort_order integer,
  created_at timestamp with time zone default now() not null,
  seasons text[] default '{}'::text[] not null,
  scenes text[] default '{}'::text[] not null,
  duration text,
  trip_key text,
  proposed_by text,
  occasions text[] default '{}'::text[] not null
);

create table public.dating_map_job_alerts (
  id bigserial not null,
  job text not null,
  status text not null,
  alerted_at timestamp with time zone default now() not null
);

create table public.dating_map_job_expectations (
  job text not null,
  label text not null,
  max_age_hours integer not null,
  enabled boolean default true not null,
  since timestamp with time zone default now() not null
);

create table public.dating_map_job_runs (
  id bigserial not null,
  job text not null,
  ran_at timestamp with time zone default now() not null,
  ok boolean not null,
  detail text
);

create table public.dating_map_ledger (
  id bigint generated always as identity not null,
  spent_on date default ((now() AT TIME ZONE 'Asia/Taipei'::text))::date not null,
  kind text default 'expense'::text not null,
  amount integer not null,
  category text,
  method text default 'card'::text not null,
  paid_by text,
  note text,
  place_id bigint,
  trip_slug text,
  is_special boolean default false not null,
  checked boolean default false not null,
  created_by text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  orig_amount numeric(14,2),
  orig_currency text,
  is_drink boolean default false not null
);

create table public.dating_map_ledger_balances (
  id bigint generated always as identity not null,
  checked_on date not null,
  bank integer not null,
  card_owed integer default 0 not null,
  own_pending integer default 0 not null,
  book_balance integer not null,
  note text,
  created_by text,
  created_at timestamp with time zone default now() not null
);

create table public.dating_map_ledger_categories (
  key text not null,
  label text not null,
  emoji text not null,
  color text not null,
  sort_order integer default 0 not null,
  hidden boolean default false not null,
  created_at timestamp with time zone default now() not null,
  monthly_budget integer
);

create table public.dating_map_ledger_history (
  id bigint generated always as identity not null,
  entry_id bigint not null,
  op text not null,
  old_row jsonb,
  new_row jsonb,
  changed_by text,
  changed_at timestamp with time zone default now() not null
);

create table public.dating_map_line_food_state (
  actor text not null,
  lat double precision,
  lng double precision,
  label text,
  loc_at timestamp with time zone,
  pending_kind text,
  pending_at timestamp with time zone
);

create table public.dating_map_line_saves (
  message_id text not null,
  entry_id bigint,
  actor text not null,
  created_at timestamp with time zone default now() not null
);

create table public.dating_map_maps_usage (
  month date not null,
  calls integer default 0 not null
);

create table public.dating_map_night_checks (
  target_date date not null,
  plan_key text not null,
  title text not null,
  result jsonb not null,
  checked_at timestamp with time zone default now() not null,
  checked_by text,
  pushed_to text[] default '{}'::text[] not null
);

create table public.dating_map_occasions (
  id bigint generated always as identity not null,
  key text not null,
  label text not null,
  emoji text not null,
  kind text not null,
  start_date date not null,
  end_date date not null,
  lead_days integer default 0 not null
);

create table public.dating_map_outing_log (
  id bigint generated always as identity not null,
  created_at timestamp with time zone default now() not null,
  kind text not null,
  guide_id bigint not null,
  target_date date not null,
  person text not null,
  replaced_log_id bigint,
  feedback text,
  feedback_by text,
  feedback_at timestamp with time zone,
  asked_at timestamp with time zone,
  picked_at timestamp with time zone,
  picked_by text,
  weather text,
  liked_at timestamp with time zone,
  liked_by text,
  saved_at timestamp with time zone,
  saved_by text
);

create table public.dating_map_outing_matches (
  guide_id bigint not null,
  people text not null,
  matched_at timestamp with time zone default now() not null
);

create table public.dating_map_outing_visits (
  log_id bigint not null,
  place_id bigint not null,
  prev_status text not null,
  prev_visit_date date,
  marked_visit_date date,
  created_at timestamp with time zone default now() not null
);

create table public.dating_map_personal_spend (
  id bigint generated always as identity not null,
  spent_on date not null,
  auth_time text not null,
  card text not null,
  merchant text not null,
  category text not null,
  amount integer not null,
  created_at timestamp with time zone default now() not null
);

create table public.dating_map_photos (
  id bigint generated always as identity not null,
  object_key uuid not null,
  target_kind text not null,
  target_id bigint not null,
  target_name text not null,
  caption text default ''::text not null,
  bytes integer not null,
  width integer not null,
  height integer not null,
  uploaded_by text,
  created_at timestamp with time zone default now() not null,
  deleted_at timestamp with time zone,
  deleted_by text,
  legacy_path text,
  taken_at timestamp without time zone
);

create table public.dating_map_place_stories (
  place_id bigint not null,
  teaser text not null,
  story text not null,
  fun_fact text,
  sources jsonb not null,
  written_by text not null,
  checked_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table public.dating_map_places (
  id bigint generated by default as identity not null,
  name text not null,
  category text not null,
  mrt_station text,
  note text,
  proposed_by text,
  status text default 'idea'::text not null,
  lat double precision,
  lng double precision,
  address text,
  visit_date date,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  liked_by text[] default '{}'::text[] not null,
  sort_order integer,
  region text,
  is_indoor boolean,
  area text,
  stale_reason text,
  stale_checked_at timestamp with time zone,
  reactions jsonb default '{}'::jsonb not null
);

create table public.dating_map_rain_checks (
  id bigint generated always as identity not null,
  created_at timestamp with time zone default now() not null,
  target_date date not null,
  plan_key text not null,
  person text not null,
  rain_chance integer,
  b_guide_id bigint
);

create table public.dating_map_rain_keeps (
  target_date date not null,
  plan_key text not null,
  kept_by text not null,
  kept_at timestamp with time zone default now() not null
);

create table public.dating_map_rain_swaps (
  id bigint generated always as identity not null,
  target_date date not null,
  plan_key text not null,
  plan_title text,
  b_guide_id bigint,
  b_title text,
  added jsonb default '[]'::jsonb not null,
  reset jsonb default '[]'::jsonb not null,
  how text not null,
  rain_chance integer,
  swapped_by text,
  swapped_at timestamp with time zone default now() not null,
  undone_at timestamp with time zone,
  undone_by text
);

create table public.dating_map_reminder_phrases (
  id bigint generated always as identity not null,
  body text not null,
  last_used_on date,
  created_at timestamp with time zone default now() not null
);

create table public.dating_map_reminder_runs (
  run_on date not null,
  phrase_id bigint,
  retry_key uuid default gen_random_uuid() not null,
  sent_at timestamp with time zone
);

create table public.dating_map_reminders (
  id bigint generated always as identity not null,
  due_on date not null,
  yearly boolean default false not null,
  body text not null,
  phrase text,
  line_message_id text not null,
  created_at timestamp with time zone default now() not null
);

create table public.dating_map_secret (
  id integer default 1 not null,
  passphrase_hash text not null
);

create table public.dating_map_settings (
  key text not null,
  value jsonb,
  updated_at timestamp with time zone default now() not null
);

create table public.dating_map_sync (
  tbl text not null,
  changed_at timestamp with time zone default now() not null
);

create table public.dating_map_taste_votes (
  id bigint generated always as identity not null,
  created_at timestamp with time zone default now() not null,
  person text not null,
  game_id text not null,
  round smallint not null,
  axis text not null,
  winner_guide_id bigint not null,
  loser_guide_id bigint not null,
  source text default 'line'::text not null
);

create table public.dating_map_threads_posts (
  id bigint generated always as identity not null,
  post_id text not null,
  code text not null,
  url text not null,
  username text not null,
  text text not null,
  thread_text text default ''::text not null,
  like_count integer default 0 not null,
  reply_count integer default 0 not null,
  image_count integer default 0 not null,
  published_at timestamp with time zone,
  found_by text not null,
  query text not null,
  first_seen timestamp with time zone default now() not null,
  last_seen timestamp with time zone default now() not null
);

create table public.dating_map_vitals (
  id bigint generated always as identity not null,
  created_at timestamp with time zone default now() not null,
  page_id uuid not null,
  metric text not null,
  value double precision not null,
  rating text,
  device text not null,
  conn text,
  version text,
  note text,
  who text
);

create table public.dating_map_votes (
  id bigint generated always as identity not null,
  target_date date not null,
  option_a bigint not null,
  option_b bigint not null,
  a_by text,
  b_by text,
  votes jsonb default '{}'::jsonb not null,
  status text default 'open'::text not null,
  winner bigint,
  decided_how text,
  turn_person text,
  created_by text,
  created_at timestamp with time zone default now() not null,
  decided_at timestamp with time zone
);

alter table public.dating_map_achievement_places add constraint dating_map_achievement_places_pkey PRIMARY KEY (achievement_id, place_id);

alter table public.dating_map_achievements add constraint dating_map_achievements_pkey PRIMARY KEY (id);

alter table public.dating_map_categories add constraint dating_map_categories_pkey PRIMARY KEY (key);

alter table public.dating_map_docs add constraint dating_map_docs_pkey PRIMARY KEY (slug);

alter table public.dating_map_guide_stops add constraint dating_map_guide_stops_pkey PRIMARY KEY (id);

alter table public.dating_map_guides add constraint dating_map_guides_pkey PRIMARY KEY (id);

alter table public.dating_map_ledger_balances add constraint dating_map_ledger_balances_pkey PRIMARY KEY (id);

alter table public.dating_map_ledger_categories add constraint dating_map_ledger_categories_pkey PRIMARY KEY (key);

alter table public.dating_map_ledger_history add constraint dating_map_ledger_history_pkey PRIMARY KEY (id);

alter table public.dating_map_ledger add constraint dating_map_ledger_pkey PRIMARY KEY (id);

alter table public.dating_map_line_saves add constraint dating_map_line_saves_pkey PRIMARY KEY (message_id);

alter table public.dating_map_places add constraint dating_map_places_pkey PRIMARY KEY (id);

alter table public.dating_map_secret add constraint dating_map_secret_pkey PRIMARY KEY (id);

alter table public.dating_map_sync add constraint dating_map_sync_pkey PRIMARY KEY (tbl);

alter table public.dating_map_personal_spend add constraint dating_map_personal_spend_pkey PRIMARY KEY (id);

alter table public.dating_map_bank_tx add constraint dating_map_bank_tx_pkey PRIMARY KEY (id);

alter table public.dating_map_reminders add constraint dating_map_reminders_pkey PRIMARY KEY (id);

alter table public.dating_map_bank_balances add constraint dating_map_bank_balances_pkey PRIMARY KEY (id);

alter table public.dating_map_maps_usage add constraint dating_map_maps_usage_pkey PRIMARY KEY (month);

alter table public.dating_map_reminder_phrases add constraint dating_map_reminder_phrases_pkey PRIMARY KEY (id);

alter table public.dating_map_reminder_runs add constraint dating_map_reminder_runs_pkey PRIMARY KEY (run_on);

alter table public.dating_map_occasions add constraint dating_map_occasions_pkey PRIMARY KEY (id);

alter table public.dating_map_job_expectations add constraint dating_map_job_expectations_pkey PRIMARY KEY (job);

alter table public.dating_map_line_food_state add constraint dating_map_line_food_state_pkey PRIMARY KEY (actor);

alter table public.dating_map_rain_checks add constraint dating_map_rain_checks_pkey PRIMARY KEY (id);

alter table public.dating_map_google_saved add constraint dating_map_google_saved_pkey PRIMARY KEY (id);

alter table public.dating_map_events add constraint dating_map_events_pkey PRIMARY KEY (id);

alter table public.dating_map_guide_articles add constraint dating_map_guide_articles_pkey PRIMARY KEY (id);

alter table public.dating_map_outing_log add constraint dating_map_outing_log_pkey PRIMARY KEY (id);

alter table public.dating_map_settings add constraint dating_map_settings_pkey PRIMARY KEY (key);

alter table public.dating_map_job_runs add constraint dating_map_job_runs_pkey PRIMARY KEY (id);

alter table public.dating_map_job_alerts add constraint dating_map_job_alerts_pkey PRIMARY KEY (id);

alter table public.dating_map_event_signals add constraint dating_map_event_signals_pkey PRIMARY KEY (id);

alter table public.dating_map_taste_votes add constraint dating_map_taste_votes_pkey PRIMARY KEY (id);

alter table public.dating_map_county_stamps add constraint dating_map_county_stamps_pkey PRIMARY KEY (county);

alter table public.dating_map_place_stories add constraint dating_map_place_stories_pkey PRIMARY KEY (place_id);

alter table public.dating_map_guide_stories add constraint dating_map_guide_stories_pkey PRIMARY KEY (guide_id);

alter table public.dating_map_threads_posts add constraint dating_map_threads_posts_pkey PRIMARY KEY (id);

alter table public.dating_map_guide_shares add constraint dating_map_guide_shares_pkey PRIMARY KEY (guide_id);

alter table public.dating_map_food_shops add constraint dating_map_food_shops_pkey PRIMARY KEY (id);

alter table public.dating_map_food_awards add constraint dating_map_food_awards_pkey PRIMARY KEY (id);

alter table public.dating_map_outing_matches add constraint dating_map_outing_matches_pkey PRIMARY KEY (guide_id, people);

alter table public.dating_map_night_checks add constraint dating_map_night_checks_pkey PRIMARY KEY (target_date, plan_key);

alter table public.dating_map_votes add constraint dating_map_votes_pkey PRIMARY KEY (id);

alter table public.dating_map_rain_swaps add constraint dating_map_rain_swaps_pkey PRIMARY KEY (id);

alter table public.dating_map_rain_keeps add constraint dating_map_rain_keeps_pkey PRIMARY KEY (target_date, plan_key);

alter table public.dating_map_food_shop_google add constraint dating_map_food_shop_google_pkey PRIMARY KEY (shop_id);

alter table public.dating_map_outing_visits add constraint dating_map_outing_visits_pkey PRIMARY KEY (log_id, place_id);

alter table public.dating_map_food_list_cache add constraint dating_map_food_list_cache_pkey PRIMARY KEY (id);

alter table public.dating_map_food_dirty add constraint dating_map_food_dirty_pkey PRIMARY KEY (k);

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_pkey PRIMARY KEY (id);

alter table public.dating_map_feast_reactions add constraint dating_map_feast_reactions_pkey PRIMARY KEY (shop_key, person);

alter table public.dating_map_event_taste_cache add constraint dating_map_event_taste_cache_pkey PRIMARY KEY (kind, key);

alter table public.dating_map_vitals add constraint dating_map_vitals_pkey PRIMARY KEY (id);

alter table public.dating_map_photos add constraint dating_map_photos_pkey PRIMARY KEY (id);

alter table public.dating_map_guide_stops add constraint dating_map_guide_stops_guide_id_seq_key UNIQUE (guide_id, seq);

alter table public.dating_map_personal_spend add constraint dating_map_personal_spend_card_spent_on_auth_time_amount_key UNIQUE (card, spent_on, auth_time, amount);

alter table public.dating_map_bank_tx add constraint dating_map_bank_tx_institution_account_statement_month_seq_key UNIQUE (institution, account, statement_month, seq);

alter table public.dating_map_bank_balances add constraint dating_map_bank_balances_institution_account_as_of_key UNIQUE (institution, account, as_of);

alter table public.dating_map_reminders add constraint dating_map_reminders_line_message_id_key UNIQUE (line_message_id);

alter table public.dating_map_reminder_phrases add constraint dating_map_reminder_phrases_body_key UNIQUE (body);

alter table public.dating_map_occasions add constraint dating_map_occasions_key_start UNIQUE (key, start_date);

alter table public.dating_map_rain_checks add constraint dating_map_rain_checks_target_date_plan_key_person_key UNIQUE (target_date, plan_key, person);

alter table public.dating_map_google_saved add constraint dating_map_google_saved_source_key_key UNIQUE (source_key);

alter table public.dating_map_events add constraint dating_map_events_source_external_id_key UNIQUE (source, external_id);

alter table public.dating_map_guide_articles add constraint dating_map_guide_articles_url_key UNIQUE (url);

alter table public.dating_map_event_signals add constraint dating_map_event_signals_event_key_person_key UNIQUE (event_key, person);

alter table public.dating_map_taste_votes add constraint dating_map_taste_votes_person_game_id_round_key UNIQUE (person, game_id, round);

alter table public.dating_map_threads_posts add constraint dating_map_threads_posts_post_id_key UNIQUE (post_id);

alter table public.dating_map_threads_posts add constraint dating_map_threads_posts_url_key UNIQUE (url);

alter table public.dating_map_guide_shares add constraint dating_map_guide_shares_token_key UNIQUE (token);

alter table public.dating_map_food_shops add constraint dating_map_food_shops_shop_key_key UNIQUE (shop_key);

alter table public.dating_map_food_awards add constraint dating_map_food_awards_shop_id_list_key_edition_key UNIQUE (shop_id, list_key, edition);

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_google_place_id_key UNIQUE (google_place_id);

alter table public.dating_map_photos add constraint dating_map_photos_object_key_key UNIQUE (object_key);

alter table public.dating_map_photos add constraint dating_map_photos_legacy_path_key UNIQUE (legacy_path);

alter table public.dating_map_achievements add constraint dating_map_achievements_category_check CHECK ((category = ANY (ARRAY['nature'::text, 'photo'::text, 'festival'::text, 'island'::text, 'outing'::text, 'eat'::text, 'words'::text, 'music'::text, 'play'::text, 'talk'::text, 'quirky'::text])));

alter table public.dating_map_achievements add constraint dating_map_achievements_difficulty_check CHECK (((difficulty >= 1) AND (difficulty <= 5)));

alter table public.dating_map_guides add constraint dating_map_guides_duration_check CHECK ((duration = ANY (ARRAY['half'::text, 'day'::text, 'multi'::text])));

alter table public.dating_map_guides add constraint dating_map_guides_scenes_check CHECK ((scenes <@ ARRAY['mountain'::text, 'sea'::text, 'city'::text]));

alter table public.dating_map_guides add constraint dating_map_guides_seasons_check CHECK ((seasons <@ ARRAY['spring'::text, 'summer'::text, 'autumn'::text, 'winter'::text]));

alter table public.dating_map_ledger add constraint dating_map_ledger_amount_check CHECK ((amount <> 0));

alter table public.dating_map_ledger_balances add constraint dating_map_ledger_balances_card_owed_check CHECK ((card_owed >= 0));

alter table public.dating_map_ledger_categories add constraint dating_map_ledger_categories_monthly_budget_check CHECK (((monthly_budget IS NULL) OR (monthly_budget > 0)));

alter table public.dating_map_ledger add constraint dating_map_ledger_category_for_expense CHECK (((kind = 'expense'::text) = (category IS NOT NULL)));

alter table public.dating_map_ledger add constraint dating_map_ledger_deposit_has_payer CHECK (((kind <> 'deposit'::text) OR (paid_by IS NOT NULL)));

alter table public.dating_map_ledger_history add constraint dating_map_ledger_history_op_check CHECK ((op = ANY (ARRAY['update'::text, 'delete'::text, 'restore'::text])));

alter table public.dating_map_ledger add constraint dating_map_ledger_kind_check CHECK ((kind = ANY (ARRAY['expense'::text, 'deposit'::text, 'adjust'::text])));

alter table public.dating_map_ledger add constraint dating_map_ledger_method_check CHECK ((method = ANY (ARRAY['card'::text, 'account'::text, 'own'::text])));

alter table public.dating_map_ledger add constraint dating_map_ledger_orig_currency_check CHECK ((orig_currency ~ '^[A-Z]{3}$'::text));

alter table public.dating_map_ledger add constraint dating_map_ledger_orig_pair CHECK (((orig_amount IS NULL) = (orig_currency IS NULL)));

alter table public.dating_map_ledger add constraint dating_map_ledger_paid_by_check CHECK ((paid_by = ANY (ARRAY['阿康'::text, '小黃'::text])));

alter table public.dating_map_places add constraint dating_map_places_region_check CHECK ((region = ANY (ARRAY['north'::text, 'tzm'::text, 'taichung'::text, 'central_south'::text, 'east'::text, 'islands'::text])));

alter table public.dating_map_places add constraint dating_map_places_status_check CHECK ((status = ANY (ARRAY['idea'::text, 'proposed'::text, 'confirmed'::text, 'done'::text])));

alter table public.dating_map_secret add constraint dating_map_secret_singleton CHECK ((id = 1));

alter table public.dating_map_personal_spend add constraint dating_map_personal_spend_auth_time_check CHECK ((auth_time ~ '^\d{2}:\d{2}$'::text));

alter table public.dating_map_personal_spend add constraint dating_map_personal_spend_card_check CHECK ((card = ANY (ARRAY['cathay'::text, 'fubon'::text])));

alter table public.dating_map_personal_spend add constraint dating_map_personal_spend_merchant_check CHECK ((btrim(merchant) <> ''::text));

alter table public.dating_map_personal_spend add constraint dating_map_personal_spend_category_check CHECK ((category = ANY (ARRAY['food'::text, 'transport'::text, 'daily'::text, 'clothes'::text, 'sport'::text, 'bills'::text, 'subscription'::text, 'other'::text])));

alter table public.dating_map_bank_tx add constraint dating_map_bank_tx_institution_check CHECK ((institution = ANY (ARRAY['mega'::text, 'fubon'::text, 'rakuten'::text, 'nextbank'::text, 'esun'::text, 'ctbc'::text])));

alter table public.dating_map_bank_tx add constraint dating_map_bank_tx_account_check CHECK ((account <> ''::text));

alter table public.dating_map_bank_tx add constraint dating_map_bank_tx_statement_month_check CHECK ((EXTRACT(day FROM statement_month) = (1)::numeric));

alter table public.dating_map_bank_tx add constraint dating_map_bank_tx_seq_check CHECK ((seq >= 1));

alter table public.dating_map_bank_tx add constraint dating_map_bank_tx_tx_time_check CHECK ((tx_time ~ '^[0-2][0-9]:[0-5][0-9]$'::text));

alter table public.dating_map_bank_tx add constraint dating_map_bank_tx_flow_check CHECK ((flow = ANY (ARRAY['income'::text, 'expense'::text, 'transfer'::text, 'unknown'::text])));

alter table public.dating_map_bank_tx add constraint dating_map_bank_tx_kind_check CHECK ((kind = ANY (ARRAY['salary'::text, 'interest'::text, 'cashback'::text, 'bills'::text, 'fee'::text, 'own'::text, 'card_payment'::text, 'loan'::text, 'unknown'::text, 'other_income'::text, 'other_expense'::text])));

alter table public.dating_map_reminders add constraint dating_map_reminders_phrase_check CHECK (((char_length(phrase) >= 1) AND (char_length(phrase) <= 200)));

alter table public.dating_map_bank_balances add constraint dating_map_bank_balances_institution_check CHECK ((institution = ANY (ARRAY['mega'::text, 'fubon'::text, 'rakuten'::text, 'nextbank'::text, 'esun'::text, 'ctbc'::text, 'fubon_sec'::text])));

alter table public.dating_map_bank_balances add constraint dating_map_bank_balances_account_check CHECK ((account <> ''::text));

alter table public.dating_map_bank_balances add constraint dating_map_bank_balances_kind_check CHECK ((kind = ANY (ARRAY['deposit'::text, 'securities'::text, 'loan'::text])));

alter table public.dating_map_maps_usage add constraint dating_map_maps_usage_calls_check CHECK ((calls >= 0));

alter table public.dating_map_reminders add constraint dating_map_reminders_body_check CHECK (((char_length(body) >= 1) AND (char_length(body) <= 100)));

alter table public.dating_map_job_expectations add constraint dating_map_job_expectations_max_age_hours_check CHECK ((max_age_hours >= 0));

alter table public.dating_map_reminder_phrases add constraint dating_map_reminder_phrases_body_check CHECK (((char_length(body) >= 1) AND (char_length(body) <= 200)));

alter table public.dating_map_line_food_state add constraint dating_map_line_food_state_actor_check CHECK (((char_length(actor) >= 1) AND (char_length(actor) <= 20)));

alter table public.dating_map_line_food_state add constraint dating_map_line_food_state_lat_check CHECK (((lat IS NULL) OR ((lat >= ('-90'::integer)::double precision) AND (lat <= (90)::double precision))));

alter table public.dating_map_occasions add constraint dating_map_occasions_range CHECK ((end_date >= start_date));

alter table public.dating_map_line_food_state add constraint dating_map_line_food_state_lng_check CHECK (((lng IS NULL) OR ((lng >= ('-180'::integer)::double precision) AND (lng <= (180)::double precision))));

alter table public.dating_map_line_food_state add constraint dating_map_line_food_state_label_check CHECK (((label IS NULL) OR (char_length(label) <= 40)));

alter table public.dating_map_line_food_state add constraint dating_map_line_food_state_pending_kind_check CHECK (((pending_kind IS NULL) OR ((char_length(pending_kind) >= 1) AND (char_length(pending_kind) <= 20))));

alter table public.dating_map_google_saved add constraint dating_map_google_saved_source_key_check CHECK (((char_length(TRIM(BOTH FROM source_key)) >= 1) AND (char_length(TRIM(BOTH FROM source_key)) <= 160)));

alter table public.dating_map_google_saved add constraint dating_map_google_saved_name_check CHECK (((char_length(TRIM(BOTH FROM name)) >= 1) AND (char_length(TRIM(BOTH FROM name)) <= 200)));

alter table public.dating_map_google_saved add constraint dating_map_google_saved_lat_check CHECK (((lat >= ('-90'::integer)::double precision) AND (lat <= (90)::double precision)));

alter table public.dating_map_google_saved add constraint dating_map_google_saved_lng_check CHECK (((lng >= ('-180'::integer)::double precision) AND (lng <= (180)::double precision)));

alter table public.dating_map_google_saved add constraint dating_map_google_saved_note_check CHECK (((note IS NULL) OR (char_length(note) <= 300)));

alter table public.dating_map_google_saved add constraint dating_map_google_saved_maps_url_check CHECK (((maps_url IS NULL) OR (char_length(maps_url) <= 500)));

alter table public.dating_map_events add constraint dating_map_events_external_id_check CHECK (((char_length(external_id) >= 1) AND (char_length(external_id) <= 120)));

alter table public.dating_map_events add constraint dating_map_events_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 160)));

alter table public.dating_map_events add constraint dating_map_events_category_check CHECK ((category = ANY (ARRAY['exhibition'::text, 'market'::text, 'season'::text, 'music'::text])));

alter table public.dating_map_events add constraint dating_map_events_check CHECK ((end_date >= start_date));

alter table public.dating_map_events add constraint dating_map_events_area_check CHECK (((area IS NULL) OR (char_length(area) <= 40)));

alter table public.dating_map_events add constraint dating_map_events_venue_check CHECK (((venue IS NULL) OR (char_length(venue) <= 80)));

alter table public.dating_map_events add constraint dating_map_events_address_check CHECK (((address IS NULL) OR (char_length(address) <= 160)));

alter table public.dating_map_events add constraint dating_map_events_lat_check CHECK (((lat IS NULL) OR ((lat >= ('-90'::integer)::double precision) AND (lat <= (90)::double precision))));

alter table public.dating_map_events add constraint dating_map_events_lng_check CHECK (((lng IS NULL) OR ((lng >= ('-180'::integer)::double precision) AND (lng <= (180)::double precision))));

alter table public.dating_map_events add constraint dating_map_events_cost_check CHECK (((cost IS NULL) OR (char_length(cost) <= 80)));

alter table public.dating_map_events add constraint dating_map_events_url_check CHECK (((url IS NULL) OR (char_length(url) <= 500)));

alter table public.dating_map_occasions add constraint dating_map_occasions_kind_check CHECK ((kind = ANY (ARRAY['festival'::text, 'bloom'::text])));

alter table public.dating_map_occasions add constraint dating_map_occasions_lead_days_check CHECK ((lead_days >= 0));

alter table public.dating_map_guide_articles add constraint dating_map_guide_articles_result_check CHECK ((result = ANY (ARRAY['accepted'::text, 'rejected'::text])));

alter table public.dating_map_places add constraint dating_map_places_stale_reason_check CHECK (((stale_reason IS NULL) OR (stale_reason = ANY (ARRAY['closed'::text, 'paused'::text, 'ended'::text]))));

alter table public.dating_map_outing_log add constraint dating_map_outing_log_person_check CHECK (((char_length(TRIM(BOTH FROM person)) >= 1) AND (char_length(TRIM(BOTH FROM person)) <= 40)));

alter table public.dating_map_outing_log add constraint dating_map_outing_log_feedback_check CHECK (((feedback IS NULL) OR (feedback = ANY (ARRAY['loved'::text, 'ok'::text, 'meh'::text, 'skipped'::text]))));

alter table public.dating_map_job_expectations add constraint dating_map_job_expectations_label_check CHECK (((char_length(label) >= 1) AND (char_length(label) <= 60)));

alter table public.dating_map_outing_log add constraint dating_map_outing_log_feedback_by_check CHECK (((feedback_by IS NULL) OR ((char_length(TRIM(BOTH FROM feedback_by)) >= 1) AND (char_length(TRIM(BOTH FROM feedback_by)) <= 40))));

alter table public.dating_map_settings add constraint dating_map_settings_key_check CHECK (((char_length(TRIM(BOTH FROM key)) >= 1) AND (char_length(TRIM(BOTH FROM key)) <= 80)));

alter table public.dating_map_job_runs add constraint dating_map_job_runs_job_check CHECK (((char_length(job) >= 1) AND (char_length(job) <= 60)));

alter table public.dating_map_job_runs add constraint dating_map_job_runs_detail_check CHECK (((detail IS NULL) OR (char_length(detail) <= 500)));

alter table public.dating_map_job_expectations add constraint dating_map_job_expectations_job_check CHECK (((char_length(job) >= 1) AND (char_length(job) <= 60)));

alter table public.dating_map_job_alerts add constraint dating_map_job_alerts_job_check CHECK (((char_length(job) >= 1) AND (char_length(job) <= 60)));

alter table public.dating_map_job_alerts add constraint dating_map_job_alerts_status_check CHECK ((status = ANY (ARRAY['failed'::text, 'missing'::text])));

alter table public.dating_map_events add constraint dating_map_events_source_check CHECK ((source = ANY (ARRAY['iculture'::text, 'tourism'::text, 'ntpc'::text, 'curated'::text, 'manual'::text])));

alter table public.dating_map_event_signals add constraint dating_map_event_signals_event_key_check CHECK (((char_length(event_key) >= 1) AND (char_length(event_key) <= 200)));

alter table public.dating_map_event_signals add constraint dating_map_event_signals_person_check CHECK (((char_length(TRIM(BOTH FROM person)) >= 1) AND (char_length(TRIM(BOTH FROM person)) <= 40)));

alter table public.dating_map_event_signals add constraint dating_map_event_signals_signal_check CHECK ((signal = ANY (ARRAY['want'::text, 'skip'::text])));

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_price_min_check CHECK ((price_min > 0));

alter table public.dating_map_event_signals add constraint dating_map_event_signals_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 160)));

alter table public.dating_map_event_signals add constraint dating_map_event_signals_category_check CHECK ((category = ANY (ARRAY['exhibition'::text, 'market'::text, 'season'::text, 'music'::text])));

alter table public.dating_map_event_signals add constraint dating_map_event_signals_via_check CHECK ((via = ANY (ARRAY['line'::text, 'web'::text])));

alter table public.dating_map_taste_votes add constraint dating_map_taste_votes_person_check CHECK (((char_length(TRIM(BOTH FROM person)) >= 1) AND (char_length(TRIM(BOTH FROM person)) <= 40)));

alter table public.dating_map_taste_votes add constraint dating_map_taste_votes_game_id_check CHECK ((game_id ~ '^[a-z0-9]{6}$'::text));

alter table public.dating_map_taste_votes add constraint dating_map_taste_votes_round_check CHECK (((round >= 1) AND (round <= 9)));

alter table public.dating_map_guide_shares add constraint dating_map_guide_shares_token_check CHECK ((token ~ '^[0-9a-f]{32}$'::text));

alter table public.dating_map_taste_votes add constraint dating_map_taste_votes_axis_check CHECK ((axis = ANY (ARRAY['mountain_city'::text, 'indoor_outdoor'::text, 'quiet_lively'::text, 'eat_stroll'::text, 'near_far'::text, 'free_paid'::text])));

alter table public.dating_map_taste_votes add constraint dating_map_taste_votes_source_check CHECK ((source = ANY (ARRAY['line'::text, 'web'::text])));

alter table public.dating_map_taste_votes add constraint dating_map_taste_votes_check CHECK ((winner_guide_id <> loser_guide_id));

alter table public.dating_map_rain_checks add constraint dating_map_rain_checks_plan_key_check CHECK (((char_length(plan_key) >= 1) AND (char_length(plan_key) <= 40)));

alter table public.dating_map_rain_checks add constraint dating_map_rain_checks_person_check CHECK (((char_length(TRIM(BOTH FROM person)) >= 1) AND (char_length(TRIM(BOTH FROM person)) <= 40)));

alter table public.dating_map_rain_checks add constraint dating_map_rain_checks_rain_chance_check CHECK (((rain_chance IS NULL) OR ((rain_chance >= 0) AND (rain_chance <= 100))));

alter table public.dating_map_county_stamps add constraint dating_map_county_stamps_county_check CHECK ((county = ANY (ARRAY['台北市'::text, '新北市'::text, '基隆市'::text, '桃園市'::text, '新竹市'::text, '新竹縣'::text, '苗栗縣'::text, '台中市'::text, '彰化縣'::text, '南投縣'::text, '雲林縣'::text, '嘉義市'::text, '嘉義縣'::text, '台南市'::text, '高雄市'::text, '屏東縣'::text, '宜蘭縣'::text, '花蓮縣'::text, '台東縣'::text, '澎湖縣'::text, '金門縣'::text, '連江縣'::text, '小琉球'::text, '綠島'::text, '蘭嶼'::text])));

alter table public.dating_map_county_stamps add constraint dating_map_county_stamps_note_check CHECK (((note IS NULL) OR (char_length(note) <= 200)));

alter table public.dating_map_county_stamps add constraint dating_map_county_stamps_stamped_by_check CHECK (((stamped_by IS NULL) OR (char_length(stamped_by) <= 40)));

alter table public.dating_map_place_stories add constraint dating_map_place_stories_teaser_check CHECK (((char_length(TRIM(BOTH FROM teaser)) >= 1) AND (char_length(TRIM(BOTH FROM teaser)) <= 60)));

alter table public.dating_map_place_stories add constraint dating_map_place_stories_story_check CHECK (((char_length(TRIM(BOTH FROM story)) >= 1) AND (char_length(TRIM(BOTH FROM story)) <= 350)));

alter table public.dating_map_place_stories add constraint dating_map_place_stories_fun_fact_check CHECK (((fun_fact IS NULL) OR ((char_length(TRIM(BOTH FROM fun_fact)) >= 1) AND (char_length(TRIM(BOTH FROM fun_fact)) <= 120))));

alter table public.dating_map_place_stories add constraint dating_map_place_stories_written_by_check CHECK (((char_length(TRIM(BOTH FROM written_by)) >= 1) AND (char_length(TRIM(BOTH FROM written_by)) <= 40)));

alter table public.dating_map_guide_stories add constraint dating_map_guide_stories_intro_check CHECK (((char_length(TRIM(BOTH FROM intro)) >= 1) AND (char_length(TRIM(BOTH FROM intro)) <= 200)));

alter table public.dating_map_guide_stories add constraint dating_map_guide_stories_written_by_check CHECK (((char_length(TRIM(BOTH FROM written_by)) >= 1) AND (char_length(TRIM(BOTH FROM written_by)) <= 40)));

alter table public.dating_map_threads_posts add constraint dating_map_threads_posts_found_by_check CHECK ((found_by = ANY (ARRAY['search'::text, 'account'::text])));

alter table public.dating_map_outing_log add constraint dating_map_outing_log_picked_by_check CHECK (((picked_by IS NULL) OR ((char_length(TRIM(BOTH FROM picked_by)) >= 1) AND (char_length(TRIM(BOTH FROM picked_by)) <= 40))));

alter table public.dating_map_outing_log add constraint dating_map_outing_log_weather_check CHECK (((weather IS NULL) OR (weather = ANY (ARRAY['wet'::text, 'dry'::text]))));

alter table public.dating_map_outing_log add constraint dating_map_outing_log_kind_check CHECK ((kind = ANY (ARRAY['weekly'::text, 'suggest'::text, 'daily'::text])));

alter table public.dating_map_outing_log add constraint dating_map_outing_log_liked_by_check CHECK (((liked_by IS NULL) OR ((char_length(TRIM(BOTH FROM liked_by)) >= 1) AND (char_length(TRIM(BOTH FROM liked_by)) <= 40))));

alter table public.dating_map_outing_log add constraint dating_map_outing_log_saved_by_check CHECK (((saved_by IS NULL) OR ((char_length(TRIM(BOTH FROM saved_by)) >= 1) AND (char_length(TRIM(BOTH FROM saved_by)) <= 40))));

alter table public.dating_map_food_shops add constraint dating_map_food_shops_shop_key_check CHECK (((char_length(shop_key) >= 3) AND (char_length(shop_key) <= 200)));

alter table public.dating_map_food_shops add constraint dating_map_food_shops_name_check CHECK (((char_length(TRIM(BOTH FROM name)) >= 1) AND (char_length(TRIM(BOTH FROM name)) <= 200)));

alter table public.dating_map_food_shops add constraint dating_map_food_shops_address_check CHECK (((address IS NULL) OR (char_length(address) <= 300)));

alter table public.dating_map_food_shops add constraint dating_map_food_shops_city_check CHECK (((city IS NULL) OR (char_length(city) <= 10)));

alter table public.dating_map_food_shops add constraint dating_map_food_shops_area_check CHECK (((area IS NULL) OR (char_length(area) <= 20)));

alter table public.dating_map_food_shops add constraint dating_map_food_shops_lat_check CHECK (((lat IS NULL) OR ((lat >= (21.5)::double precision) AND (lat <= (26.6)::double precision))));

alter table public.dating_map_food_shops add constraint dating_map_food_shops_lng_check CHECK (((lng IS NULL) OR ((lng >= (117.8)::double precision) AND (lng <= (122.2)::double precision))));

alter table public.dating_map_food_shops add constraint dating_map_food_shops_geocode_by_check CHECK (((geocode_by IS NULL) OR (char_length(geocode_by) <= 40)));

alter table public.dating_map_food_shops add constraint dating_map_food_shops_cuisine_check CHECK (((cuisine IS NULL) OR (char_length(cuisine) <= 60)));

alter table public.dating_map_food_shops add constraint dating_map_food_shops_check CHECK (((lat IS NULL) = (lng IS NULL)));

alter table public.dating_map_food_awards add constraint dating_map_food_awards_list_key_check CHECK ((list_key = ANY (ARRAY['michelin'::text, 'bib'::text, 'jensen'::text, 'bowl500'::text, 'plate500'::text, 'sweet500'::text])));

alter table public.dating_map_food_awards add constraint dating_map_food_awards_edition_check CHECK ((char_length(edition) <= 20));

alter table public.dating_map_food_awards add constraint dating_map_food_awards_award_check CHECK (((award IS NULL) OR (char_length(award) <= 30)));

alter table public.dating_map_food_awards add constraint dating_map_food_awards_dishes_check CHECK (((dishes IS NULL) OR (char_length(dishes) <= 300)));

alter table public.dating_map_food_awards add constraint dating_map_food_awards_source_check CHECK (((char_length(source) >= 1) AND (char_length(source) <= 80)));

alter table public.dating_map_food_awards add constraint dating_map_food_awards_source_url_check CHECK (((source_url IS NULL) OR (source_url ~ '^https://'::text)));

alter table public.dating_map_outing_matches add constraint dating_map_outing_matches_people_check CHECK (((char_length(people) >= 3) AND (char_length(people) <= 81)));

alter table public.dating_map_night_checks add constraint dating_map_night_checks_plan_key_check CHECK (((char_length(plan_key) >= 1) AND (char_length(plan_key) <= 40)));

alter table public.dating_map_night_checks add constraint dating_map_night_checks_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 200)));

alter table public.dating_map_night_checks add constraint dating_map_night_checks_checked_by_check CHECK (((checked_by IS NULL) OR ((char_length(TRIM(BOTH FROM checked_by)) >= 1) AND (char_length(TRIM(BOTH FROM checked_by)) <= 40))));

alter table public.dating_map_votes add constraint dating_map_votes_a_by_check CHECK (((a_by IS NULL) OR ((char_length(TRIM(BOTH FROM a_by)) >= 1) AND (char_length(TRIM(BOTH FROM a_by)) <= 40))));

alter table public.dating_map_votes add constraint dating_map_votes_b_by_check CHECK (((b_by IS NULL) OR ((char_length(TRIM(BOTH FROM b_by)) >= 1) AND (char_length(TRIM(BOTH FROM b_by)) <= 40))));

alter table public.dating_map_votes add constraint dating_map_votes_status_check CHECK ((status = ANY (ARRAY['open'::text, 'decided'::text, 'cancelled'::text])));

alter table public.dating_map_votes add constraint dating_map_votes_decided_how_check CHECK (((decided_how IS NULL) OR (decided_how = ANY (ARRAY['agree'::text, 'turn'::text]))));

alter table public.dating_map_votes add constraint dating_map_votes_turn_person_check CHECK (((turn_person IS NULL) OR ((char_length(TRIM(BOTH FROM turn_person)) >= 1) AND (char_length(TRIM(BOTH FROM turn_person)) <= 40))));

alter table public.dating_map_votes add constraint dating_map_votes_created_by_check CHECK (((created_by IS NULL) OR ((char_length(TRIM(BOTH FROM created_by)) >= 1) AND (char_length(TRIM(BOTH FROM created_by)) <= 40))));

alter table public.dating_map_votes add constraint dating_map_votes_check CHECK ((option_a <> option_b));

alter table public.dating_map_rain_swaps add constraint dating_map_rain_swaps_plan_key_check CHECK (((char_length(plan_key) >= 1) AND (char_length(plan_key) <= 40)));

alter table public.dating_map_rain_swaps add constraint dating_map_rain_swaps_plan_title_check CHECK (((plan_title IS NULL) OR ((char_length(plan_title) >= 1) AND (char_length(plan_title) <= 200))));

alter table public.dating_map_rain_swaps add constraint dating_map_rain_swaps_b_title_check CHECK (((b_title IS NULL) OR ((char_length(b_title) >= 1) AND (char_length(b_title) <= 200))));

alter table public.dating_map_rain_swaps add constraint dating_map_rain_swaps_added_check CHECK ((jsonb_typeof(added) = 'array'::text));

alter table public.dating_map_rain_swaps add constraint dating_map_rain_swaps_reset_check CHECK ((jsonb_typeof(reset) = 'array'::text));

alter table public.dating_map_rain_swaps add constraint dating_map_rain_swaps_how_check CHECK ((how = ANY (ARRAY['auto'::text, 'line'::text, 'web'::text])));

alter table public.dating_map_rain_swaps add constraint dating_map_rain_swaps_rain_chance_check CHECK (((rain_chance IS NULL) OR ((rain_chance >= 0) AND (rain_chance <= 100))));

alter table public.dating_map_rain_swaps add constraint dating_map_rain_swaps_swapped_by_check CHECK (((swapped_by IS NULL) OR ((char_length(TRIM(BOTH FROM swapped_by)) >= 1) AND (char_length(TRIM(BOTH FROM swapped_by)) <= 40))));

alter table public.dating_map_rain_swaps add constraint dating_map_rain_swaps_undone_by_check CHECK (((undone_by IS NULL) OR ((char_length(TRIM(BOTH FROM undone_by)) >= 1) AND (char_length(TRIM(BOTH FROM undone_by)) <= 40))));

alter table public.dating_map_rain_keeps add constraint dating_map_rain_keeps_plan_key_check CHECK (((char_length(plan_key) >= 1) AND (char_length(plan_key) <= 40)));

alter table public.dating_map_rain_keeps add constraint dating_map_rain_keeps_kept_by_check CHECK (((char_length(TRIM(BOTH FROM kept_by)) >= 1) AND (char_length(TRIM(BOTH FROM kept_by)) <= 40)));

alter table public.dating_map_food_shop_google add constraint dating_map_food_shop_google_google_id_check CHECK (((google_id IS NULL) OR ((char_length(google_id) >= 1) AND (char_length(google_id) <= 300))));

alter table public.dating_map_food_shop_google add constraint dating_map_food_shop_google_place_check CHECK (((place IS NULL) OR ((jsonb_typeof(place) = 'object'::text) AND (pg_column_size(place) < 16000))));

alter table public.dating_map_places add constraint dating_map_places_reactions_check CHECK (((jsonb_typeof(reactions) = 'object'::text) AND (NOT jsonb_path_exists(reactions, '$.*?((@ != "fire" && @ != "pricey") && @ != "nope")'::jsonpath))));

alter table public.dating_map_food_dirty add constraint dating_map_food_dirty_k_check CHECK ((k = 1));

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_name_check CHECK (((char_length(TRIM(BOTH FROM name)) >= 1) AND (char_length(TRIM(BOTH FROM name)) <= 80)));

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_google_place_id_check CHECK (((char_length(google_place_id) >= 10) AND (char_length(google_place_id) <= 300)));

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_address_check CHECK (((char_length(address) >= 5) AND (char_length(address) <= 200)));

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_area_check CHECK ((area ~ '^(台北市|新北市|基隆市).+區$'::text));

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_lat_check CHECK (((lat >= (24.5)::double precision) AND (lat <= (25.5)::double precision)));

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_lng_check CHECK (((lng >= (121.2)::double precision) AND (lng <= (122.1)::double precision)));

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_price_note_check CHECK (((price_note IS NULL) OR (char_length(price_note) <= 60)));

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_phone_check CHECK (((phone IS NULL) OR (phone ~ '^0[0-9-]{7,14}$'::text)));

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_closed_weekdays_check CHECK (((closed_weekdays IS NULL) OR (closed_weekdays <@ ARRAY[0, 1, 2, 3, 4, 5, 6])));

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_reason_check CHECK (((char_length(reason) >= 5) AND (char_length(reason) <= 80)));

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_buzz_check CHECK (((buzz IS NULL) OR (char_length(buzz) <= 40)));

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_check CHECK ((((price_min IS NULL) = (price_max IS NULL)) AND ((price_max IS NULL) OR (price_max >= price_min))));

alter table public.dating_map_events add constraint dating_map_events_summary_check CHECK (((summary IS NULL) OR (char_length(summary) <= 2000)));

alter table public.dating_map_feast_reactions add constraint dating_map_feast_reactions_shop_key_check CHECK ((shop_key ~ '^(g:[A-Za-z0-9_-]{10,200}|m:[0-9]{1,18})$'::text));

alter table public.dating_map_feast_reactions add constraint dating_map_feast_reactions_person_check CHECK ((person = ANY (ARRAY['阿康'::text, '小黃'::text])));

alter table public.dating_map_feast_reactions add constraint dating_map_feast_reactions_name_check CHECK (((char_length(TRIM(BOTH FROM name)) >= 1) AND (char_length(TRIM(BOTH FROM name)) <= 80)));

alter table public.dating_map_feast_reactions add constraint dating_map_feast_reactions_reaction_check CHECK ((reaction = ANY (ARRAY['want'::text, 'good'::text, 'ok'::text, 'nope'::text])));

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_kinds_check CHECK (((cardinality(kinds) > 0) AND (kinds <@ ARRAY['teppanyaki'::text, 'steak'::text, 'hotpot'::text, 'italian'::text, 'japanese'::text, 'french'::text, 'omakase'::text, 'bistro'::text, 'chinese'::text, 'taiwanese'::text])));

alter table public.dating_map_feast_reactions add constraint dating_map_feast_reactions_kinds_check CHECK ((((cardinality(kinds) >= 0) AND (cardinality(kinds) <= 10)) AND (kinds <@ ARRAY['teppanyaki'::text, 'steak'::text, 'hotpot'::text, 'italian'::text, 'japanese'::text, 'french'::text, 'omakase'::text, 'bistro'::text, 'chinese'::text, 'taiwanese'::text])));

alter table public.dating_map_achievements add constraint dating_map_achievements_notes_check CHECK (((jsonb_typeof(notes) = 'object'::text) AND (NOT jsonb_path_exists(notes, '$.*?(@.type() != "string")'::jsonpath))));

alter table public.dating_map_vitals add constraint dating_map_vitals_metric_check CHECK ((metric = ANY (ARRAY['LCP'::text, 'INP'::text, 'CLS'::text, 'FCP'::text, 'TTFB'::text, 'adv_cached_render'::text, 'adv_fresh_render'::text])));

alter table public.dating_map_vitals add constraint dating_map_vitals_check CHECK (((value >= (0)::double precision) AND (value <= (
CASE
    WHEN (metric = 'CLS'::text) THEN 10
    ELSE 120000
END)::double precision)));

alter table public.dating_map_vitals add constraint dating_map_vitals_rating_check CHECK (((rating IS NULL) OR (rating = ANY (ARRAY['good'::text, 'needs-improvement'::text, 'poor'::text]))));

alter table public.dating_map_vitals add constraint dating_map_vitals_device_check CHECK ((device = ANY (ARRAY['mobile'::text, 'desktop'::text])));

alter table public.dating_map_vitals add constraint dating_map_vitals_conn_check CHECK (((conn IS NULL) OR (char_length(conn) <= 16)));

alter table public.dating_map_vitals add constraint dating_map_vitals_version_check CHECK (((version IS NULL) OR (char_length(version) <= 40)));

alter table public.dating_map_vitals add constraint dating_map_vitals_note_check CHECK (((note IS NULL) OR (char_length(note) <= 20)));

alter table public.dating_map_vitals add constraint dating_map_vitals_who_check CHECK (((who IS NULL) OR (char_length(who) <= 40)));

alter table public.dating_map_photos add constraint dating_map_photos_target_kind_check CHECK ((target_kind = ANY (ARRAY['place'::text, 'achievement'::text])));

alter table public.dating_map_photos add constraint dating_map_photos_caption_check CHECK ((char_length(caption) <= 200));

alter table public.dating_map_photos add constraint dating_map_photos_bytes_check CHECK (((bytes >= 1) AND (bytes <= 2200000)));

alter table public.dating_map_photos add constraint dating_map_photos_width_check CHECK (((width >= 1) AND (width <= 1600)));

alter table public.dating_map_photos add constraint dating_map_photos_height_check CHECK (((height >= 1) AND (height <= 1600)));

alter table public.dating_map_ledger add constraint dating_map_ledger_trip_slug_fkey FOREIGN KEY (trip_slug) REFERENCES dating_map_docs(slug) ON DELETE SET NULL;

alter table public.dating_map_achievement_places add constraint dating_map_achievement_places_achievement_id_fkey FOREIGN KEY (achievement_id) REFERENCES dating_map_achievements(id) ON DELETE CASCADE;

alter table public.dating_map_achievement_places add constraint dating_map_achievement_places_place_id_fkey FOREIGN KEY (place_id) REFERENCES dating_map_places(id) ON DELETE CASCADE;

alter table public.dating_map_guide_stops add constraint dating_map_guide_stops_guide_id_fkey FOREIGN KEY (guide_id) REFERENCES dating_map_guides(id) ON DELETE CASCADE;

alter table public.dating_map_guide_stops add constraint dating_map_guide_stops_place_id_fkey FOREIGN KEY (place_id) REFERENCES dating_map_places(id) ON DELETE SET NULL;

alter table public.dating_map_ledger add constraint dating_map_ledger_category_fkey FOREIGN KEY (category) REFERENCES dating_map_ledger_categories(key);

alter table public.dating_map_ledger add constraint dating_map_ledger_place_id_fkey FOREIGN KEY (place_id) REFERENCES dating_map_places(id) ON DELETE SET NULL;

alter table public.dating_map_line_saves add constraint dating_map_line_saves_entry_id_fkey FOREIGN KEY (entry_id) REFERENCES dating_map_ledger(id) ON DELETE SET NULL;

alter table public.dating_map_reminder_runs add constraint dating_map_reminder_runs_phrase_id_fkey FOREIGN KEY (phrase_id) REFERENCES dating_map_reminder_phrases(id) ON DELETE SET NULL;

alter table public.dating_map_rain_checks add constraint dating_map_rain_checks_b_guide_id_fkey FOREIGN KEY (b_guide_id) REFERENCES dating_map_guides(id) ON DELETE SET NULL;

alter table public.dating_map_guide_articles add constraint dating_map_guide_articles_guide_id_fkey FOREIGN KEY (guide_id) REFERENCES dating_map_guides(id) ON DELETE SET NULL;

alter table public.dating_map_outing_log add constraint dating_map_outing_log_guide_id_fkey FOREIGN KEY (guide_id) REFERENCES dating_map_guides(id) ON DELETE CASCADE;

alter table public.dating_map_outing_log add constraint dating_map_outing_log_replaced_log_id_fkey FOREIGN KEY (replaced_log_id) REFERENCES dating_map_outing_log(id) ON DELETE SET NULL;

alter table public.dating_map_event_signals add constraint dating_map_event_signals_event_id_fkey FOREIGN KEY (event_id) REFERENCES dating_map_events(id) ON DELETE SET NULL;

alter table public.dating_map_event_signals add constraint dating_map_event_signals_place_id_fkey FOREIGN KEY (place_id) REFERENCES dating_map_places(id) ON DELETE SET NULL;

alter table public.dating_map_taste_votes add constraint dating_map_taste_votes_winner_guide_id_fkey FOREIGN KEY (winner_guide_id) REFERENCES dating_map_guides(id) ON DELETE CASCADE;

alter table public.dating_map_taste_votes add constraint dating_map_taste_votes_loser_guide_id_fkey FOREIGN KEY (loser_guide_id) REFERENCES dating_map_guides(id) ON DELETE CASCADE;

alter table public.dating_map_place_stories add constraint dating_map_place_stories_place_id_fkey FOREIGN KEY (place_id) REFERENCES dating_map_places(id) ON DELETE CASCADE;

alter table public.dating_map_guide_stories add constraint dating_map_guide_stories_guide_id_fkey FOREIGN KEY (guide_id) REFERENCES dating_map_guides(id) ON DELETE CASCADE;

alter table public.dating_map_guide_shares add constraint dating_map_guide_shares_guide_id_fkey FOREIGN KEY (guide_id) REFERENCES dating_map_guides(id) ON DELETE CASCADE;

alter table public.dating_map_food_shops add constraint dating_map_food_shops_place_id_fkey FOREIGN KEY (place_id) REFERENCES dating_map_places(id) ON DELETE SET NULL;

alter table public.dating_map_food_awards add constraint dating_map_food_awards_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES dating_map_food_shops(id) ON DELETE CASCADE;

alter table public.dating_map_outing_matches add constraint dating_map_outing_matches_guide_id_fkey FOREIGN KEY (guide_id) REFERENCES dating_map_guides(id) ON DELETE CASCADE;

alter table public.dating_map_votes add constraint dating_map_votes_option_a_fkey FOREIGN KEY (option_a) REFERENCES dating_map_guides(id) ON DELETE CASCADE;

alter table public.dating_map_votes add constraint dating_map_votes_option_b_fkey FOREIGN KEY (option_b) REFERENCES dating_map_guides(id) ON DELETE CASCADE;

alter table public.dating_map_votes add constraint dating_map_votes_winner_fkey FOREIGN KEY (winner) REFERENCES dating_map_guides(id) ON DELETE SET NULL;

alter table public.dating_map_rain_swaps add constraint dating_map_rain_swaps_b_guide_id_fkey FOREIGN KEY (b_guide_id) REFERENCES dating_map_guides(id) ON DELETE SET NULL;

alter table public.dating_map_food_shop_google add constraint dating_map_food_shop_google_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES dating_map_food_shops(id) ON DELETE CASCADE;

alter table public.dating_map_outing_visits add constraint dating_map_outing_visits_log_id_fkey FOREIGN KEY (log_id) REFERENCES dating_map_outing_log(id) ON DELETE CASCADE;

alter table public.dating_map_outing_visits add constraint dating_map_outing_visits_place_id_fkey FOREIGN KEY (place_id) REFERENCES dating_map_places(id) ON DELETE CASCADE;

alter table public.dating_map_google_saved add constraint dating_map_google_saved_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES dating_map_food_shops(id) ON DELETE SET NULL;

alter table public.dating_map_google_saved add constraint dating_map_google_saved_place_id_fkey FOREIGN KEY (place_id) REFERENCES dating_map_places(id) ON DELETE SET NULL;

alter table public.dating_map_food_list_cache add constraint dating_map_food_list_cache_id_fkey FOREIGN KEY (id) REFERENCES dating_map_food_shops(id) ON DELETE CASCADE;

CREATE INDEX dating_map_vitals_created_at_idx ON public.dating_map_vitals USING btree (created_at);

CREATE UNIQUE INDEX dating_map_vitals_page_metric_idx ON public.dating_map_vitals USING btree (page_id, metric);

CREATE INDEX dating_map_achievement_places_place_id_idx ON public.dating_map_achievement_places USING btree (place_id);

CREATE INDEX dating_map_guide_stops_place_idx ON public.dating_map_guide_stops USING btree (place_id);

CREATE INDEX dating_map_ledger_spent_on ON public.dating_map_ledger USING btree (spent_on);

CREATE INDEX dating_map_ledger_history_entry_idx ON public.dating_map_ledger_history USING btree (entry_id, changed_at DESC);

CREATE INDEX dating_map_ledger_history_time_idx ON public.dating_map_ledger_history USING btree (changed_at DESC);

CREATE INDEX dating_map_line_saves_entry_id_idx ON public.dating_map_line_saves USING btree (entry_id);

CREATE INDEX dating_map_line_saves_actor_idx ON public.dating_map_line_saves USING btree (actor, created_at DESC);

CREATE INDEX dating_map_places_stale_check_idx ON public.dating_map_places USING btree (stale_checked_at NULLS FIRST, id) WHERE (status = ANY (ARRAY['idea'::text, 'proposed'::text, 'confirmed'::text]));

CREATE INDEX dating_map_places_lat_lng ON public.dating_map_places USING btree (lat, lng) WHERE (lat IS NOT NULL);

CREATE INDEX dating_map_food_shops_lat_lng ON public.dating_map_food_shops USING btree (lat, lng);

CREATE INDEX dating_map_food_shops_kinds ON public.dating_map_food_shops USING gin (food_kinds);

CREATE INDEX dating_map_food_shops_place_idx ON public.dating_map_food_shops USING btree (place_id) WHERE (place_id IS NOT NULL);

CREATE INDEX dating_map_food_awards_shop ON public.dating_map_food_awards USING btree (shop_id);

CREATE INDEX dating_map_personal_spend_spent_on_idx ON public.dating_map_personal_spend USING btree (spent_on);

CREATE INDEX dating_map_google_saved_lat_lng_idx ON public.dating_map_google_saved USING btree (lat, lng);

CREATE INDEX dating_map_google_saved_food_kinds_idx ON public.dating_map_google_saved USING gin (food_kinds);

CREATE INDEX dating_map_google_saved_shop_idx ON public.dating_map_google_saved USING btree (shop_id) WHERE (shop_id IS NOT NULL);

CREATE INDEX dating_map_google_saved_place_idx ON public.dating_map_google_saved USING btree (place_id) WHERE (place_id IS NOT NULL);

CREATE INDEX dating_map_events_active_idx ON public.dating_map_events USING btree (end_date, start_date);

CREATE INDEX dating_map_events_cat_end_idx ON public.dating_map_events USING btree (category, end_date);

CREATE INDEX dating_map_events_dedup_idx ON public.dating_map_events USING btree (dedup_key) WHERE (dedup_key IS NOT NULL);

CREATE INDEX dating_map_guide_articles_source ON public.dating_map_guide_articles USING btree (domain, author);

CREATE INDEX dating_map_taste_votes_person_idx ON public.dating_map_taste_votes USING btree (person, created_at DESC);

CREATE INDEX dating_map_taste_votes_winner_idx ON public.dating_map_taste_votes USING btree (winner_guide_id);

CREATE INDEX dating_map_taste_votes_loser_idx ON public.dating_map_taste_votes USING btree (loser_guide_id);

CREATE INDEX dating_map_job_runs_job_ran_idx ON public.dating_map_job_runs USING btree (job, ran_at DESC, id DESC);

CREATE INDEX dating_map_job_alerts_job_status_idx ON public.dating_map_job_alerts USING btree (job, status, alerted_at DESC);

CREATE INDEX dating_map_event_signals_event_idx ON public.dating_map_event_signals USING btree (event_id) WHERE (event_id IS NOT NULL);

CREATE INDEX dating_map_event_signals_place_idx ON public.dating_map_event_signals USING btree (place_id) WHERE (place_id IS NOT NULL);

CREATE INDEX dating_map_threads_posts_recent ON public.dating_map_threads_posts USING btree (published_at DESC);

CREATE INDEX dating_map_outing_log_target_person_idx ON public.dating_map_outing_log USING btree (target_date, person);

CREATE INDEX dating_map_outing_log_guide_idx ON public.dating_map_outing_log USING btree (guide_id);

CREATE INDEX dating_map_outing_log_replaced_idx ON public.dating_map_outing_log USING btree (replaced_log_id) WHERE (replaced_log_id IS NOT NULL);

CREATE INDEX dating_map_outing_log_person_guide_date_idx ON public.dating_map_outing_log USING btree (person, guide_id, target_date);

CREATE INDEX dating_map_outing_log_daily_idx ON public.dating_map_outing_log USING btree (person, created_at) WHERE (kind = 'daily'::text);

CREATE INDEX dating_map_rain_swaps_date ON public.dating_map_rain_swaps USING btree (target_date);

CREATE UNIQUE INDEX dating_map_votes_one_open ON public.dating_map_votes USING btree (target_date) WHERE (status = 'open'::text);

CREATE INDEX dating_map_food_list_cache_lat_lng ON public.dating_map_food_list_cache USING btree (lat, lng);

CREATE INDEX dating_map_food_list_cache_rank ON public.dating_map_food_list_cache USING btree (rank DESC);

CREATE INDEX dating_map_food_list_cache_lists ON public.dating_map_food_list_cache USING gin (list_keys);

CREATE INDEX dating_map_food_list_cache_kinds ON public.dating_map_food_list_cache USING gin (food_kinds);

CREATE INDEX dating_map_outing_visits_place_idx ON public.dating_map_outing_visits USING btree (place_id);

CREATE OR REPLACE FUNCTION public.dating_map_bootstrap()
 RETURNS json
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_bootstrap_if_changed(p_version text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_budget_status(p_passphrase text, p_today date DEFAULT ((now() AT TIME ZONE 'Asia/Taipei'::text))::date)
 RETURNS TABLE(budget numeric, spent numeric, pace_limit numeric, thrifty boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_today date := coalesce(p_today, (now() at time zone 'Asia/Taipei')::date);
  v_val jsonb;
  v_budget numeric := null;
  v_month_start date;
  v_next_month date;
  v_days_in_month integer;
  v_day_of_month integer;
  v_spent numeric := 0;
  v_pace_exact numeric := null;
  v_pace_limit numeric := null;
  v_thrifty boolean := false;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  select s.value into v_val
  from public.dating_map_settings s
  where s.key = 'ledger_monthly_budget';

  if v_val is not null and jsonb_typeof(v_val) = 'number' then
    v_budget := (v_val::text)::numeric;
    if v_budget <= 0 then
      v_budget := null;
    end if;
  end if;

  v_month_start := date_trunc('month', v_today)::date;
  v_next_month := (v_month_start + interval '1 month')::date;
  v_days_in_month := v_next_month - v_month_start;
  v_day_of_month := extract(day from v_today)::int;

  select coalesce(sum(l.amount), 0)::numeric
  into v_spent
  from public.dating_map_ledger l
  where l.kind = 'expense'
    and l.spent_on >= v_month_start
    and l.spent_on < v_next_month;

  if v_budget is not null then
    v_pace_exact := v_budget * v_day_of_month / v_days_in_month * 1.1;
    v_pace_limit := round(v_pace_exact, 2);
    v_thrifty := (v_spent >= v_budget * 0.9) or (v_spent > v_pace_exact);
  end if;

  return query select v_budget, v_spent, v_pace_limit, v_thrifty;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_check_passphrase(p_passphrase text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_hash text;
begin
  select passphrase_hash into v_hash from public.dating_map_secret where id = 1;
  if v_hash is null then
    return false;
  end if;
  return v_hash = crypt(p_passphrase, v_hash);
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_data_version()
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_delete(p_passphrase text, p_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  delete from public.dating_map_places where id = p_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_delete_achievement(p_passphrase text, p_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  delete from public.dating_map_achievements where id = p_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_delete_balance(p_passphrase text, p_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  delete from public.dating_map_ledger_balances where id = p_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_delete_category(p_passphrase text, p_key text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  delete from public.dating_map_categories where key = p_key;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_delete_doc(p_passphrase text, p_slug text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if exists (select 1 from public.dating_map_docs where slug = p_slug and html <> '') then
    raise exception '這趟已經有介紹頁，不能從網頁刪除';
  end if;
  delete from public.dating_map_docs where slug = p_slug;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_delete_event(p_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  delete from public.dating_map_events where id = p_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_delete_expense(p_passphrase text, p_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  delete from public.dating_map_ledger where id = p_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_delete_guide(p_passphrase text, p_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  delete from public.dating_map_guides where id = p_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_delete_ledger_category(p_passphrase text, p_key text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if exists (select 1 from public.dating_map_ledger where category = p_key) then
    raise exception '這個分類已經有帳，只能隱藏';
  end if;
  delete from public.dating_map_ledger_categories where key = p_key;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_delete_place_story(p_passphrase text, p_place_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  delete from public.dating_map_place_stories where place_id = p_place_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_event_signal(p_event_id bigint, p_signal text, p_place_id bigint DEFAULT NULL::bigint, p_via text DEFAULT 'line'::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_ev public.dating_map_events%rowtype;
  v_person text := left(trim(coalesce(public.dating_map_request_actor(), '')), 40);
  v_key text;
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  if p_signal not in ('want', 'skip') then
    raise exception '反應不合法';
  end if;
  if p_via not in ('line', 'web') then
    raise exception '來源不合法';
  end if;
  if v_person = '' then
    v_person := '未知';
  end if;

  select * into v_ev from public.dating_map_events where id = p_event_id;
  if not found then
    raise exception '找不到這個活動，可能已經結束';
  end if;

  v_key := v_ev.source || ':' || v_ev.external_id;

  insert into public.dating_map_event_signals (
    event_id, event_key, person, signal, title, category, tags, area, venue,
    is_free, is_indoor, place_id, via
  )
  values (
    v_ev.id, v_key, v_person, p_signal, v_ev.title, v_ev.category, v_ev.tags, v_ev.area, v_ev.venue,
    v_ev.is_free, v_ev.is_indoor, p_place_id, p_via
  )
  on conflict (event_key, person) do update set
    event_id = excluded.event_id,
    signal = excluded.signal,
    place_id = coalesce(excluded.place_id, public.dating_map_event_signals.place_id),
    via = excluded.via,
    updated_at = now();

  return v_ev.title;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_event_taste_refresh()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_n integer;
begin
  -- 從 REST 寫入時 safeupdate 會擋沒有條件的 delete，所以寫 where true
  delete from public.dating_map_event_taste_cache where true;
  insert into public.dating_map_event_taste_cache (kind, key, raw, weight, n)
  select kind, key, raw, weight, n from public.dating_map_event_taste_live;
  get diagnostics v_n = row_count;
  return v_n;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_event_taste_touch()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  perform public.dating_map_event_taste_refresh();
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_feast_react(p_passphrase text, p_person text, p_shop_keys text[], p_name text, p_kinds text[], p_reaction text)
 RETURNS SETOF dating_map_feast_reactions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_current text;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if coalesce(cardinality(p_shop_keys), 0) not between 1 and 5 or array_position(p_shop_keys, null) is not null then
    raise exception '不知道是哪一家店';
  end if;
  if p_reaction is null or p_reaction not in ('want', 'good', 'ok', 'nope') then
    raise exception '不認得的狀態';
  end if;

  select r.reaction into v_current
  from public.dating_map_feast_reactions r
  where r.shop_key = any(p_shop_keys) and r.person = p_person
  order by r.updated_at desc
  limit 1;

  delete from public.dating_map_feast_reactions r
  where r.shop_key = any(p_shop_keys) and r.person = p_person;

  if v_current is distinct from p_reaction then
    insert into public.dating_map_feast_reactions (shop_key, person, name, kinds, reaction)
    values (p_shop_keys[1], p_person, trim(p_name), p_kinds, p_reaction);
  end if;

  return query
    select * from public.dating_map_feast_reactions r where r.shop_key = any(p_shop_keys);
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_feast_sources_ok(p jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case when jsonb_typeof(p) <> 'array' then false
    else jsonb_array_length(p) between 1 and 5
      and not exists (
        select 1 from jsonb_array_elements(p) s
        where coalesce(s->>'title', '') = '' or coalesce(s->>'url', '') not like 'https://%'
      )
  end
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_food_award_badge(p_list text, p_edition text, p_award text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case p_list
    when 'michelin' then '🌟 米其林' || coalesce(nullif(p_award, ''), '入選')
    when 'bib' then '🍽️ 必比登'
    when 'jensen' then '🧑‍🍳 黃仁勳吃過'
    when 'bowl500' then '🥣 500碗' || coalesce(' ' || nullif(p_award, ''), '')
    when 'plate500' then '🍛 500盤' || coalesce(' ' || nullif(p_award, ''), '')
    when 'sweet500' then '🍰 500甜' || coalesce(' ' || nullif(p_award, ''), '')
    else p_list
  end
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_food_award_rank(p_list text, p_award text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case
    when p_list = 'michelin' and p_award like '%三星%' then 100
    when p_list = 'michelin' and p_award like '%二星%' then 92
    when p_list = 'michelin' and p_award like '%一星%' then 85
    when p_list = 'michelin' and p_award like '%綠星%' then 72
    when p_list = 'bib' then 70
    when p_list = 'jensen' then 68
    when p_list = 'michelin' then 60
    when p_list in ('bowl500', 'plate500', 'sweet500') then
      50 + least(15, 5 * coalesce(nullif(regexp_replace(coalesce(p_award, ''), '\D', '', 'g'), '')::integer, 1))
    else 40
  end
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_food_dirty_run()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  perform public.dating_map_food_relink();
  perform public.dating_map_food_list_refresh();
  delete from public.dating_map_food_dirty where true;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_food_kinds_more(p_kinds text[], p_cuisine text, p_name text, p_dishes text, p_lists text[])
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
  select coalesce(array(
    select distinct k from unnest(
      coalesce(p_kinds, '{}')
      || case when coalesce(p_cuisine, '') ~ '西餐|地中海|德式|德國|阿根廷|美墨|墨西哥|牛排|漢堡' then array['western'] else '{}' end
      || case when coalesce(p_cuisine, '') ~ '台菜|熱炒|肉燥|羊肉|燉湯' then array['chinese'] else '{}' end
      || case when coalesce(p_cuisine, '') ~ '烘培|烘焙|麵包' then array['dessert'] else '{}' end
      || case when coalesce(p_cuisine, '') || ' ' || coalesce(p_name, '') ~* '早午餐|早餐|brunch|蛋餅|豆漿|飯糰' then array['breakfast'] else '{}' end
      || case when coalesce(p_cuisine, '') || ' ' || coalesce(p_name, '') ~ '酒吧|居酒屋|熱炒|快炒|宵夜|深夜|夜食' then array['night'] else '{}' end
      || case when coalesce(p_name, '') || ' ' || coalesce(p_dishes, '') ~ '小吃|麵|米粉|粿|粥|餃|包子|湯包|肉圓|蚵仔|魯肉|滷肉|肉燥|豬腳|擔仔|鍋貼|水煎包|切仔|飯湯|米糕|筒仔'
            or 'bowl500' = any(coalesce(p_lists, '{}')) then array['snack'] else '{}' end
    ) k
    order by k
  ), '{}')
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_food_link_places(p_passphrase text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_n integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  with m as (
    select distinct on (s.id) s.id as shop_id, p.id as place_id
    from public.dating_map_food_shops s
    join public.dating_map_places p
      on p.category in ('food', 'cafe')
     and p.lat between s.lat - 0.0015 and s.lat + 0.0015
     and p.lng between s.lng - 0.0016 and s.lng + 0.0016
     and (position(regexp_replace(p.name, '[\s（）()・．.-]', '', 'g') in regexp_replace(s.name, '[\s（）()・．.-]', '', 'g')) > 0
       or position(regexp_replace(s.name, '[\s（）()・．.-]', '', 'g') in regexp_replace(p.name, '[\s（）()・．.-]', '', 'g')) > 0)
    where s.lat is not null and s.place_id is null
    order by s.id, abs(p.lat - s.lat) + abs(p.lng - s.lng)
  ), up as (
    update public.dating_map_food_shops s set place_id = m.place_id from m where s.id = m.shop_id returning 1
  )
  select count(*) into v_n from up;
  return v_n;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_food_list_near(p_lat double precision, p_lng double precision, p_radius_m integer DEFAULT 1000, p_limit integer DEFAULT 10)
 RETURNS TABLE(id bigint, name text, address text, area text, badges text[], dishes text, rank integer, meters integer, lat double precision, lng double precision)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select d.id, d.name, d.address, d.area, d.badges, d.dishes, d.rank, d.meters, d.lat, d.lng
  from (
    select v.id, v.name, v.address, v.area, v.badges, v.dishes, v.rank::integer as rank,
      round(6371000 * 2 * asin(sqrt(
        power(sin(radians(v.lat - p_lat) / 2), 2) +
        cos(radians(p_lat)) * cos(radians(v.lat)) * power(sin(radians(v.lng - p_lng) / 2), 2)
      )))::integer as meters,
      v.lat, v.lng
    from public.dating_map_food_list_spots v
    where v.lat between p_lat - least(p_radius_m, 50000) / 111000.0 and p_lat + least(p_radius_m, 50000) / 111000.0
      and v.lng between p_lng - least(p_radius_m, 50000) / (111000.0 * cos(radians(p_lat)))
                    and p_lng + least(p_radius_m, 50000) / (111000.0 * cos(radians(p_lat)))
  ) d
  where d.meters <= p_radius_m
  order by d.rank desc, d.meters
  limit greatest(1, least(p_limit, 50))
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_food_list_refresh()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_n integer;
begin
  delete from public.dating_map_food_list_cache where true;

  with latest as (
    select distinct on (a.shop_id, a.list_key)
      a.shop_id, a.list_key, a.edition, a.award, a.dishes,
      public.dating_map_food_award_rank(a.list_key, a.award) as award_rank
    from public.dating_map_food_awards a
    order by a.shop_id, a.list_key, a.edition desc
  ),
  editions as (
    select shop_id, list_key, array_agg(edition order by edition) filter (where edition <> '') as editions
    from public.dating_map_food_awards
    group by shop_id, list_key
  ),
  saved as (
    select g.shop_id, array_agg(distinct ln order by ln) as lists
    from public.dating_map_google_saved g
    cross join lateral unnest(coalesce(g.list_names, '{}')) ln
    where g.shop_id is not null and trim(ln) <> ''
    group by g.shop_id
  ),
  shop as (
    select
      s.id, s.name, s.address, s.city, s.area, s.lat, s.lng, s.cuisine, s.food_kinds, s.place_id,
      array_agg(public.dating_map_food_award_badge(l.list_key, l.edition, l.award) order by l.award_rank desc) as badges,
      array_agg(l.list_key order by l.award_rank desc) as list_keys,
      jsonb_object_agg(l.list_key, coalesce(e.editions, '{}'::text[])) as editions,
      (array_agg(l.dishes order by l.award_rank desc) filter (where l.dishes is not null))[1] as dishes,
      max(l.award_rank) + 5 * (count(*) - 1) as rank
    from public.dating_map_food_shops s
    join latest l on l.shop_id = s.id
    left join editions e on e.shop_id = s.id and e.list_key = l.list_key
    group by s.id
  )
  insert into public.dating_map_food_list_cache
    (id, name, address, city, area, lat, lng, cuisine, food_kinds, place_id, badges, list_keys, editions, dishes, rank, google_lists)
  select
    sh.id, sh.name, sh.address, sh.city, sh.area, sh.lat, sh.lng, sh.cuisine,
    public.dating_map_food_kinds_more(sh.food_kinds, sh.cuisine, sh.name, sh.dishes, sh.list_keys),
    sh.place_id, sh.badges, sh.list_keys, sh.editions, sh.dishes, sh.rank,
    coalesce(sv.lists, '{}')
  from shop sh
  left join saved sv on sv.shop_id = sh.id;

  get diagnostics v_n = row_count;
  return v_n;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_food_mark_dirty()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if pg_trigger_depth() > 1 then
    return null;
  end if;
  insert into public.dating_map_food_dirty (k) values (1) on conflict (k) do nothing;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_food_relink()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_saved_shop integer;
  v_saved_place integer;
  v_shop_place integer;
begin
  with best as (
    select g.id, (
      select s.id
      from public.dating_map_food_shops s
      where s.lat between g.lat - 0.0015 and g.lat + 0.0015
        and s.lng between g.lng - 0.0017 and g.lng + 0.0017
        and public.dating_map_same_shop(g.name, g.lat, g.lng, s.name, s.lat, s.lng)
      order by public.dating_map_km(g.lat, g.lng, s.lat, s.lng), s.id
      limit 1
    ) as shop_id
    from public.dating_map_google_saved g
  ), up as (
    update public.dating_map_google_saved g
    set shop_id = b.shop_id
    from best b
    where g.id = b.id and g.shop_id is distinct from b.shop_id
    returning 1
  )
  select count(*) into v_saved_shop from up;

  with best as (
    select g.id, (
      select p.id
      from public.dating_map_places p
      where p.category in ('food', 'cafe')
        and p.lat between g.lat - 0.0015 and g.lat + 0.0015
        and p.lng between g.lng - 0.0017 and g.lng + 0.0017
        and public.dating_map_same_shop(g.name, g.lat, g.lng, p.name, p.lat, p.lng)
      order by public.dating_map_km(g.lat, g.lng, p.lat, p.lng), p.id
      limit 1
    ) as place_id
    from public.dating_map_google_saved g
  ), up as (
    update public.dating_map_google_saved g
    set place_id = b.place_id
    from best b
    where g.id = b.id and g.place_id is distinct from b.place_id
    returning 1
  )
  select count(*) into v_saved_place from up;

  with best as (
    select s.id, (
      select p.id
      from public.dating_map_places p
      where p.category in ('food', 'cafe')
        and p.lat between s.lat - 0.0015 and s.lat + 0.0015
        and p.lng between s.lng - 0.0017 and s.lng + 0.0017
        and public.dating_map_same_shop(s.name, s.lat, s.lng, p.name, p.lat, p.lng)
      order by public.dating_map_km(s.lat, s.lng, p.lat, p.lng), p.id
      limit 1
    ) as place_id
    from public.dating_map_food_shops s
    where s.place_id is null and s.lat is not null
  ), up as (
    update public.dating_map_food_shops s
    set place_id = b.place_id
    from best b
    where s.id = b.id and b.place_id is not null
    returning 1
  )
  select count(*) into v_shop_place from up;

  return jsonb_build_object('saved_to_shop', v_saved_shop, 'saved_to_place', v_saved_place, 'shop_to_place', v_shop_place);
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_guess_region(p_lat double precision, p_lng double precision)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case
    when p_lat is null or p_lng is null then null
    when p_lng < 120.0 or p_lat > 25.4
      or (p_lat between 22.30 and 22.38 and p_lng between 120.34 and 120.42)
      or (p_lat < 22.8 and p_lng > 121.4) then 'islands'
    when p_lat >= 24.67 and p_lng >= 121.28 and not (p_lat < 24.98 and p_lng > 121.70) then 'north'
    when p_lng >= 121.45 then 'east'
    when p_lat >= 24.45 then 'tzm'
    when p_lat >= 24.0 and p_lng >= 120.46 then 'taichung'
    else 'central_south'
  end
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_guide_collect_check(p_now timestamp with time zone DEFAULT now())
 RETURNS TABLE(job text, ok boolean, detail text)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_tried integer := public.dating_map_guide_collect_tried(p_now);
  v_accepted integer;
  v_from timestamptz := (date_trunc('day', p_now at time zone 'Asia/Taipei') - interval '4 days') at time zone 'Asia/Taipei';
begin
  select count(*) into v_accepted
  from public.dating_map_guide_articles a
  where a.result = 'accepted' and a.created_at >= v_from and a.created_at <= p_now;

  return query
  insert into public.dating_map_job_runs as r (job, ok, detail)
  values
    ('guide-collect', v_tried >= 12,
      case when v_tried >= 12 then format('今天試了 %s 篇', v_tried)
           else format('今天只試了 %s 篇，不到 12 篇：可能沒跑、提早停，或用量用完', v_tried) end),
    ('guide-collect-empty', v_accepted > 0,
      case when v_accepted > 0 then format('最近 5 天收了 %s 篇', v_accepted)
           else '最近 5 天（約 3 次）收 0 條：規則可能太嚴，或來源不夠' end)
  returning r.job, r.ok, r.detail;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_guide_collect_gate(p_now timestamp with time zone DEFAULT now())
 RETURNS TABLE(started_at timestamp with time zone, tried integer, action text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select
    p_now,
    n.tried,
    case
      when n.tried >= 12
        and (p_now at time zone 'Asia/Taipei')::time between time '13:10' and time '13:40'
      then '略過'
      else '要跑'
    end
  from (select public.dating_map_guide_collect_tried(p_now) as tried) n;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_guide_collect_tried(p_now timestamp with time zone DEFAULT now())
 RETURNS integer
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select count(*)::int
  from (
    select a.created_at at time zone 'Asia/Taipei' as t
    from public.dating_map_guide_articles a
    where a.created_at <= p_now
      and coalesce(a.reason, '') not like '打不開%'
  ) x
  where x.t >= date_trunc('day', p_now at time zone 'Asia/Taipei')
    and not (extract(dow from x.t) in (4, 5, 6) and extract(hour from x.t) >= 8 and extract(hour from x.t) < 13);
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_job_health(p_passphrase text, p_now timestamp with time zone DEFAULT now())
 RETURNS TABLE(job text, label text, status text, detail text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  return query
    select
      e.job,
      e.label,
      case
        when r.id is not null and not r.ok then 'failed'
        when (r.id is null or r.ran_at < p_now - make_interval(hours => e.max_age_hours))
             and (p_now - e.since) > make_interval(hours => e.max_age_hours)
          then 'missing'
        else 'ok'
      end as status,
      r.detail
    from public.dating_map_job_expectations e
    left join lateral (
      select jr.id, jr.ran_at, jr.ok, jr.detail
      from public.dating_map_job_runs jr
      where jr.job = e.job
      order by jr.ran_at desc, jr.id desc
      limit 1
    ) r on true
    where e.enabled
    order by e.job;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_job_record_alerts(p_passphrase text, p_items jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_item jsonb;
  v_job text;
  v_status text;
  v_count integer := 0;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception '通知清單必須是陣列';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_job := left(trim(coalesce(v_item->>'job', '')), 60);
    v_status := trim(coalesce(v_item->>'status', ''));
    if v_job = '' or v_status not in ('failed', 'missing') then
      raise exception '通知項目不合法';
    end if;

    insert into public.dating_map_job_alerts (job, status)
    values (v_job, v_status);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_job_report(p_passphrase text, p_job text, p_ok boolean, p_detail text DEFAULT NULL::text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_job text := left(trim(coalesce(p_job, '')), 60);
  v_detail text := nullif(left(trim(coalesce(p_detail, '')), 500), '');
  v_id bigint;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  if v_job = '' then
    raise exception '排程名稱不可為空';
  end if;

  if p_ok is null then
    raise exception '執行結果不可為空';
  end if;

  insert into public.dating_map_job_runs (job, ok, detail)
  values (v_job, p_ok, v_detail)
  returning id into v_id;

  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_km(p_lat1 double precision, p_lng1 double precision, p_lat2 double precision, p_lng2 double precision)
 RETURNS double precision
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
  select 6371 * 2 * asin(sqrt(
    power(sin(radians(p_lat2 - p_lat1) / 2), 2) +
    cos(radians(p_lat1)) * cos(radians(p_lat2)) * power(sin(radians(p_lng2 - p_lng1) / 2), 2)
  ))
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_ledger_log()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if tg_op = 'UPDATE' then
    -- 只動到 updated_at 的不記
    if (to_jsonb(old) - 'updated_at') = (to_jsonb(new) - 'updated_at') then
      return null;
    end if;
    insert into public.dating_map_ledger_history (entry_id, op, old_row, new_row, changed_by)
    values (old.id, 'update', to_jsonb(old), to_jsonb(new), public.dating_map_request_actor());
  elsif tg_op = 'DELETE' then
    insert into public.dating_map_ledger_history (entry_id, op, old_row, changed_by)
    values (old.id, 'delete', to_jsonb(old), public.dating_map_request_actor());
  end if;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_line_get_all_locations(p_window_minutes integer DEFAULT 60)
 RETURNS TABLE(actor text, lat double precision, lng double precision, label text, loc_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_line_get_location(p_actor text)
 RETURNS TABLE(lat double precision, lng double precision, label text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_line_save_deposit(p_passphrase text, p_message_id text, p_spent_on date, p_amount integer, p_actor text, p_note text)
 RETURNS TABLE(entry_id bigint, created boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_claimed int;
  v_id bigint;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  insert into public.dating_map_line_saves as s (message_id, actor)
  values (p_message_id, p_actor)
  on conflict (message_id) do nothing;
  get diagnostics v_claimed = row_count;

  if v_claimed = 0 then
    select s.entry_id into v_id from public.dating_map_line_saves s where s.message_id = p_message_id;
    return query select v_id, false;
    return;
  end if;

  v_id := public.dating_map_save_expense(
    p_passphrase, null::bigint, p_spent_on, 'deposit', p_amount, null::text, 'account', p_actor,
    p_note, null::bigint, null::text, false, p_actor, null::numeric, null::text, false
  );

  update public.dating_map_line_saves s set entry_id = v_id where s.message_id = p_message_id;
  return query select v_id, true;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_line_save_expense(p_passphrase text, p_message_id text, p_spent_on date, p_amount integer, p_category text, p_method text, p_actor text, p_note text, p_is_drink boolean)
 RETURNS TABLE(entry_id bigint, created boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_claimed int;
  v_id bigint;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  insert into public.dating_map_line_saves as s (message_id, actor)
  values (p_message_id, p_actor)
  on conflict (message_id) do nothing;
  get diagnostics v_claimed = row_count;

  if v_claimed = 0 then
    select s.entry_id into v_id from public.dating_map_line_saves s where s.message_id = p_message_id;
    return query select v_id, false;
    return;
  end if;

  v_id := public.dating_map_save_expense(
    p_passphrase, null::bigint, p_spent_on, 'expense', p_amount, p_category, p_method, p_actor,
    p_note, null::bigint, null::text, false, p_actor, null::numeric, null::text, p_is_drink
  );

  update public.dating_map_line_saves s set entry_id = v_id where s.message_id = p_message_id;
  return query select v_id, true;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_line_save_expense(p_passphrase text, p_message_id text, p_spent_on date, p_amount integer, p_category text, p_method text, p_actor text, p_note text)
 RETURNS TABLE(entry_id bigint, created boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_claimed int;
  v_id bigint;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  insert into public.dating_map_line_saves as s (message_id, actor)
  values (p_message_id, p_actor)
  on conflict (message_id) do nothing;
  get diagnostics v_claimed = row_count;

  if v_claimed = 0 then
    select s.entry_id into v_id from public.dating_map_line_saves s where s.message_id = p_message_id;
    return query select v_id, false;
    return;
  end if;

  v_id := public.dating_map_save_expense(
    p_passphrase, null::bigint, p_spent_on, 'expense', p_amount, p_category, p_method, p_actor,
    p_note, null::bigint, null::text, false, p_actor, null::numeric, null::text, p_category = 'cafe'
  );

  update public.dating_map_line_saves s set entry_id = v_id where s.message_id = p_message_id;
  return query select v_id, true;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_line_set_location(p_actor text, p_lat double precision, p_lng double precision, p_label text DEFAULT NULL::text)
 RETURNS TABLE(pending_kind text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_line_set_pending_food(p_actor text, p_kind text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_line_undo(p_passphrase text, p_actor text, p_message_id text)
 RETURNS TABLE(status text, note text, amount integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_id bigint;
  v_note text;
  v_amount integer;
  v_checked boolean;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  select l.id, l.note, l.amount, l.checked into v_id, v_note, v_amount, v_checked
  from public.dating_map_line_saves s
  join public.dating_map_ledger l on l.id = s.entry_id
  where s.actor = p_actor and s.message_id = p_message_id;

  if v_id is null then
    return query select 'none'::text, null::text, null::integer;
  elsif v_checked then
    return query select 'checked'::text, v_note, v_amount;
  else
    perform public.dating_map_delete_expense(p_passphrase, v_id);
    return query select 'deleted'::text, v_note, v_amount;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_line_undo(p_passphrase text, p_actor text)
 RETURNS TABLE(status text, note text, amount integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_id bigint;
  v_note text;
  v_amount integer;
  v_checked boolean;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  select l.id, l.note, l.amount, l.checked into v_id, v_note, v_amount, v_checked
  from public.dating_map_line_saves s
  join public.dating_map_ledger l on l.id = s.entry_id
  where s.actor = p_actor
  order by s.created_at desc
  limit 1;

  if v_id is null then
    return query select 'none'::text, null::text, null::integer;
  elsif v_checked then
    return query select 'checked'::text, v_note, v_amount;
  else
    perform public.dating_map_delete_expense(p_passphrase, v_id);
    return query select 'deleted'::text, v_note, v_amount;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_log_outing(p_passphrase text, p_kind text, p_guide_id bigint, p_target_date date, p_person text, p_replaced_log_id bigint DEFAULT NULL::bigint, p_weather text DEFAULT NULL::text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_replaced_id bigint := p_replaced_log_id;
  v_weather text := case when p_weather in ('wet', 'dry') then p_weather end;
  v_id bigint;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_kind is null or p_kind not in ('weekly', 'suggest', 'daily') then
    raise exception '推薦種類不合法';
  end if;
  if p_guide_id is null then
    raise exception '缺少懶人包編號';
  end if;
  if p_target_date is null then
    raise exception '缺少目標日期';
  end if;
  if char_length(v_person) not between 1 and 40 then
    raise exception '收件人不合法';
  end if;
  if v_replaced_id is not null
     and not exists (select 1 from public.dating_map_outing_log where id = v_replaced_id) then
    v_replaced_id := null;
  end if;
  insert into public.dating_map_outing_log (kind, guide_id, target_date, person, replaced_log_id, weather)
  values (p_kind, p_guide_id, p_target_date, v_person, v_replaced_id, v_weather)
  returning id into v_id;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_log_vitals(p_passphrase text, p_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_row jsonb;
  v_metric text;
  v_value double precision;
  v_device text;
  v_rating text;
  v_who text := public.dating_map_request_actor();
  v_count integer := 0;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'p_rows 要是陣列';
  end if;
  if jsonb_array_length(p_rows) > 20 then
    raise exception '一次最多 20 筆';
  end if;

  for v_row in select value from jsonb_array_elements(p_rows) loop
    v_metric := v_row ->> 'metric';
    v_device := v_row ->> 'device';
    v_rating := nullif(v_row ->> 'rating', '');
    if v_metric is null or v_metric not in ('LCP', 'INP', 'CLS', 'FCP', 'TTFB', 'adv_cached_render', 'adv_fresh_render') then
      raise exception '不認得的指標：%', coalesce(v_metric, '(空)');
    end if;
    if jsonb_typeof(v_row -> 'value') <> 'number' then
      raise exception '% 的值要是數字', v_metric;
    end if;
    v_value := (v_row ->> 'value')::double precision;
    if v_value < 0 or v_value > (case when v_metric = 'CLS' then 10 else 120000 end) then
      raise exception '% 的值超出範圍：%', v_metric, v_value;
    end if;
    if v_device is null or v_device not in ('mobile', 'desktop') then
      raise exception '裝置只能是 mobile 或 desktop';
    end if;

    -- page_id 不是 uuid、字串太長時，cast 與資料表的 CHECK 會讓整次失敗
    insert into public.dating_map_vitals (page_id, metric, value, rating, device, conn, version, note, who)
    values (
      (v_row ->> 'page_id')::uuid,
      v_metric,
      v_value,
      v_rating,
      v_device,
      nullif(v_row ->> 'conn', ''),
      nullif(v_row ->> 'version', ''),
      nullif(v_row ->> 'note', ''),
      v_who
    )
    on conflict (page_id, metric) do update
      set value = excluded.value,
          rating = excluded.rating,
          note = excluded.note;
    v_count := v_count + 1;
  end loop;

  delete from public.dating_map_vitals where created_at < now() - interval '180 days';

  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_name_match(p_a text, p_b text)
 RETURNS numeric
 LANGUAGE plpgsql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
declare
  a text := public.dating_map_name_norm(p_a);
  b text := public.dating_map_name_norm(p_b);
  s text;
  l text;
  hit integer := 0;
  i integer;
begin
  if char_length(a) <= char_length(b) then s := a; l := b; else s := b; l := a; end if;
  if char_length(s) < 2 then
    return 0;
  end if;
  for i in 1 .. char_length(s) - 1 loop
    if strpos(l, substr(s, i, 2)) > 0 then
      hit := hit + 1;
    end if;
  end loop;
  return hit::numeric / (char_length(s) - 1);
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_name_norm(p_name text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
  select regexp_replace(
    regexp_replace(
      replace(lower(normalize(coalesce(p_name, ''), nfkc)), '臺', '台'),
      '[（(].*?[)）]', '', 'g'
    ),
    '[^0-9a-zÀ-ɏ぀-ヿ㐀-鿿가-힯豈-﫿]', '', 'g'
  )
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_night_check_pushed(p_passphrase text, p_target_date date, p_plan_key text, p_person text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_count integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if char_length(v_person) not between 1 and 40 then
    raise exception '收件人不合法';
  end if;
  update public.dating_map_night_checks
  set pushed_to = array_append(pushed_to, v_person)
  where target_date = p_target_date and plan_key = p_plan_key and not (v_person = any (pushed_to));
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_night_check_save(p_passphrase text, p_target_date date, p_plans jsonb, p_by text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_by text := nullif(trim(coalesce(p_by, '')), '');
  v_keys text[];
  v_count integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_target_date is null then
    raise exception '缺少日期';
  end if;
  if p_plans is null or jsonb_typeof(p_plans) <> 'array' or jsonb_array_length(p_plans) > 20 then
    raise exception '檢查結果格式不對';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_plans) e
    where jsonb_typeof(e -> 'result') <> 'object'
      or char_length(coalesce(e ->> 'key', '')) not between 1 and 40
      or char_length(coalesce(e ->> 'title', '')) not between 1 and 200
  ) then
    raise exception '檢查結果格式不對';
  end if;
  if v_by is not null and char_length(v_by) > 40 then
    raise exception '檢查的人不合法';
  end if;

  select coalesce(array_agg(e ->> 'key'), '{}') into v_keys from jsonb_array_elements(p_plans) e;

  delete from public.dating_map_night_checks
  where (target_date = p_target_date and not (plan_key = any (v_keys)))
     or target_date < current_date - 30;

  insert into public.dating_map_night_checks (target_date, plan_key, title, result, checked_at, checked_by)
  select p_target_date, e ->> 'key', e ->> 'title', e -> 'result', now(), v_by
  from jsonb_array_elements(p_plans) e
  on conflict (target_date, plan_key) do update
    set title = excluded.title,
        result = excluded.result,
        checked_at = excluded.checked_at,
        checked_by = excluded.checked_by;

  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_outing_apply_visit(p_log_id bigint)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_outing_feedback(p_passphrase text, p_log_id bigint, p_rating text, p_person text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_log public.dating_map_outing_log;
  v_title text;
  v_wknd_start date;
  v_wknd_end date;
  v_now timestamptz := clock_timestamp();
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_rating is null or p_rating not in ('loved', 'ok', 'meh', 'skipped') then
    raise exception '回饋選項不合法';
  end if;
  if char_length(v_person) not between 1 and 40 then
    raise exception '回饋者不合法';
  end if;

  select * into v_log
  from public.dating_map_outing_log
  where id = p_log_id
  for update;

  if v_log.id is null then
    raise exception '找不到推薦紀錄';
  end if;

  select g.title into v_title
  from public.dating_map_guides g
  where g.id = v_log.guide_id;

  if extract(isodow from v_log.target_date)::int in (6, 7) then
    v_wknd_start := date_trunc('week', v_log.target_date)::date + 5;
    v_wknd_end := v_wknd_start + 1;
  else
    v_wknd_start := v_log.target_date;
    v_wknd_end := v_log.target_date;
  end if;

  update public.dating_map_outing_log
  set feedback = p_rating,
      feedback_by = v_person,
      feedback_at = v_now
  where id = p_log_id
     or (
       guide_id = v_log.guide_id
       and target_date between v_wknd_start and v_wknd_end
       and (
         feedback is null
         or (
           v_log.feedback_at is not null
           and feedback_at = v_log.feedback_at
           and feedback_by is not distinct from v_log.feedback_by
         )
       )
     );

  return coalesce(v_title, '這條懶人包');
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_outing_feedback_asked(p_passphrase text, p_log_ids bigint[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_count integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  update public.dating_map_outing_log l
  set asked_at = now()
  where l.id = any(coalesce(p_log_ids, array[]::bigint[]))
    and l.asked_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_outing_feedback_due(p_passphrase text, p_today date DEFAULT ((now() AT TIME ZONE 'Asia/Taipei'::text))::date)
 RETURNS TABLE(person text, log_id bigint, guide_id bigint, title text, target_date date, kind text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_today date := coalesce(p_today, (now() at time zone 'Asia/Taipei')::date);
  v_sun date;
  v_sat date;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  v_sun := v_today - extract(isodow from v_today)::int;
  v_sat := v_sun - 1;
  return query
  with weekend_logs as (
    select l.*
    from public.dating_map_outing_log l
    where l.target_date between v_sat and v_sun
      and (l.kind <> 'daily' or l.picked_at is not null or l.liked_at is not null or l.saved_at is not null)
  ),
  answered_guides as (
    select distinct wl.person, wl.guide_id
    from weekend_logs wl
    where wl.feedback is not null
  ),
  eligible as (
    select wl.id, wl.person, wl.guide_id, wl.target_date, wl.kind
    from weekend_logs wl
    where wl.feedback is null
      and not exists (
        select 1 from weekend_logs a
        where a.person = wl.person and a.guide_id = wl.guide_id and a.asked_at is not null
      )
      and not exists (
        select 1 from answered_guides ag
        where ag.person = wl.person and ag.guide_id = wl.guide_id
      )
      and not exists (
        select 1 from public.dating_map_outing_log r
        where r.replaced_log_id = wl.id
      )
  ),
  dedup as (
    select distinct on (e.person, e.guide_id)
      e.person,
      e.id as log_id,
      e.guide_id,
      g.title,
      e.target_date,
      e.kind
    from eligible e
    join public.dating_map_guides g on g.id = e.guide_id
    order by
      e.person,
      e.guide_id,
      case when e.kind = 'weekly' then 0 else 1 end,
      e.target_date asc,
      e.id asc
  ),
  ranked as (
    select
      d.*,
      row_number() over (
        partition by d.person
        order by
          case when d.kind = 'weekly' then 0 else 1 end,
          d.target_date asc,
          d.log_id asc
      ) as rn
    from dedup d
  )
  select r.person, r.log_id, r.guide_id, r.title, r.target_date, r.kind
  from ranked r
  where r.rn <= 3
  order by r.person, r.rn;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_outing_log_discard(p_passphrase text, p_log_id bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_n integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  delete from public.dating_map_outing_log l
  where l.id = p_log_id
    and l.kind = 'daily'
    and l.created_at > now() - interval '30 minutes'
    and l.picked_at is null and l.liked_at is null and l.saved_at is null and l.feedback is null
    and not exists (select 1 from public.dating_map_outing_log r where r.replaced_log_id = l.id);
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_outing_log_visit_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if (old.feedback in ('loved', 'ok', 'meh')) is distinct from (new.feedback in ('loved', 'ok', 'meh')) then
    perform public.dating_map_outing_apply_visit(new.id);
  end if;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_outing_match(p_passphrase text, p_person text, p_guide_id bigint, p_days integer DEFAULT 30)
 RETURNS TABLE(partner text, title text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
  v_title text;
  r record;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if char_length(v_person) not between 1 and 40 or p_guide_id is null then
    raise exception '參數不合法';
  end if;
  if not exists (
    select 1 from public.dating_map_outing_log l
    where l.person = v_person and l.guide_id = p_guide_id
      and greatest(coalesce(l.liked_at, '-infinity'), coalesce(l.saved_at, '-infinity')) >= v_since
  ) then
    return;
  end if;
  select g.title into v_title from public.dating_map_guides g where g.id = p_guide_id;
  for r in
    select distinct trim(l.person) as other
    from public.dating_map_outing_log l
    where l.guide_id = p_guide_id
      and trim(l.person) <> v_person
      and greatest(coalesce(l.liked_at, '-infinity'), coalesce(l.saved_at, '-infinity')) >= v_since
  loop
    insert into public.dating_map_outing_matches (guide_id, people)
    values (p_guide_id, least(v_person, r.other) || '|' || greatest(v_person, r.other))
    on conflict do nothing;
    if found then
      partner := r.other;
      title := v_title;
      return next;
    end if;
  end loop;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_outing_pick(p_passphrase text, p_person text, p_guide_id bigint, p_target_date date, p_log_id bigint DEFAULT NULL::bigint)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_id bigint;
  v_title text;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if char_length(v_person) not between 1 and 40 then
    raise exception '選擇者不合法';
  end if;
  if p_guide_id is null or p_target_date is null then
    raise exception '缺少懶人包或日期';
  end if;

  select g.title into v_title from public.dating_map_guides g where g.id = p_guide_id;
  if v_title is null then
    raise exception '找不到懶人包';
  end if;

  if p_log_id is not null then
    select l.id into v_id
    from public.dating_map_outing_log l
    where l.id = p_log_id and l.person = v_person and l.guide_id = p_guide_id
    for update;
  end if;
  if v_id is null then
    select l.id into v_id
    from public.dating_map_outing_log l
    where l.person = v_person and l.guide_id = p_guide_id and l.target_date = p_target_date
    order by l.created_at desc, l.id desc
    limit 1
    for update;
  end if;
  if v_id is null then
    insert into public.dating_map_outing_log (kind, guide_id, target_date, person)
    values ('suggest', p_guide_id, p_target_date, v_person)
    returning id into v_id;
  end if;

  update public.dating_map_outing_log
  set picked_at = coalesce(picked_at, clock_timestamp()),
      picked_by = coalesce(picked_by, v_person)
  where id = v_id;

  return v_title;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_outing_react(p_passphrase text, p_person text, p_guide_id bigint, p_target_date date, p_reaction text, p_log_id bigint DEFAULT NULL::bigint)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_id bigint;
  v_title text;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if char_length(v_person) not between 1 and 40 then
    raise exception '按的人不合法';
  end if;
  if p_reaction is null or p_reaction not in ('like', 'save') then
    raise exception '反應不合法';
  end if;
  if p_guide_id is null or p_target_date is null then
    raise exception '缺少懶人包或日期';
  end if;
  select g.title into v_title from public.dating_map_guides g where g.id = p_guide_id;
  if v_title is null then
    raise exception '找不到懶人包';
  end if;
  if p_log_id is not null then
    select l.id into v_id
    from public.dating_map_outing_log l
    where l.id = p_log_id and l.person = v_person and l.guide_id = p_guide_id
    for update;
  end if;
  if v_id is null then
    select l.id into v_id
    from public.dating_map_outing_log l
    where l.person = v_person and l.guide_id = p_guide_id and l.target_date = p_target_date
    order by l.created_at desc, l.id desc
    limit 1
    for update;
  end if;
  if v_id is null then
    insert into public.dating_map_outing_log (kind, guide_id, target_date, person)
    values ('suggest', p_guide_id, p_target_date, v_person)
    returning id into v_id;
  end if;
  if p_reaction = 'like' then
    update public.dating_map_outing_log
    set liked_at = coalesce(liked_at, clock_timestamp()), liked_by = coalesce(liked_by, v_person)
    where id = v_id;
  else
    update public.dating_map_outing_log
    set saved_at = coalesce(saved_at, clock_timestamp()), saved_by = coalesce(saved_by, v_person)
    where id = v_id;
  end if;
  return v_title;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_photo_add(p_passphrase text, p_object_key uuid, p_target_kind text, p_target_id bigint, p_caption text, p_bytes integer, p_width integer, p_height integer, p_legacy_path text, p_taken_at timestamp without time zone)
 RETURNS dating_map_photos
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_photo_add(p_passphrase text, p_object_key uuid, p_target_kind text, p_target_id bigint, p_caption text, p_bytes integer, p_width integer, p_height integer, p_legacy_path text DEFAULT NULL::text)
 RETURNS dating_map_photos
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  select public.dating_map_photo_add(
    p_passphrase, p_object_key, p_target_kind, p_target_id, p_caption, p_bytes, p_width, p_height, p_legacy_path, null::timestamp
  );
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_photo_caption(p_passphrase text, p_id bigint, p_caption text)
 RETURNS dating_map_photos
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_photo_move(p_passphrase text, p_id bigint, p_target_kind text, p_target_id bigint)
 RETURNS dating_map_photos
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_photo_purge(p_passphrase text, p_object_keys uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_photo_restore(p_passphrase text, p_id bigint)
 RETURNS dating_map_photos
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_photo_target_name(p_kind text, p_id bigint)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_photo_trash(p_passphrase text, p_id bigint)
 RETURNS dating_map_photos
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_photo_usage(p_passphrase text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_places_clear_area()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if (new.lat is distinct from old.lat or new.lng is distinct from old.lng)
     and new.area is not distinct from old.area then
    new.area := null;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_places_fill_attrs()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if new.is_indoor is null then
    new.is_indoor := new.category in ('food','cafe','museum','diy','stay');
  end if;
  -- 沒座標的不補（region 為 null 代表「活動點子」）
  -- 同一次更新有明確改 region 的，以寫入的值為準
  if new.lat is not null and (
    new.region is null
    or (tg_op = 'UPDATE'
        and new.region is not distinct from old.region
        and (new.lat is distinct from old.lat
             or new.lng is distinct from old.lng
             or (new.area is not null and new.area is distinct from old.area)))
  ) then
    new.region := public.dating_map_resolve_region(new.area, new.address, new.lat, new.lng);
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_propose(p_passphrase text, p_name text, p_category text, p_note text DEFAULT NULL::text, p_proposed_by text DEFAULT NULL::text, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision, p_address text DEFAULT NULL::text, p_mrt_station text DEFAULT NULL::text, p_status text DEFAULT 'proposed'::text)
 RETURNS dating_map_places
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_row public.dating_map_places;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  insert into public.dating_map_places
    (name, category, note, proposed_by, lat, lng, address, mrt_station, status)
  values
    (p_name, p_category, p_note, p_proposed_by, p_lat, p_lng, p_address, p_mrt_station, p_status)
  returning * into v_row;

  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_rain_check_record(p_passphrase text, p_target_date date, p_plan_key text, p_person text, p_rain_chance integer DEFAULT NULL::integer, p_b_guide_id bigint DEFAULT NULL::bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_key text := trim(coalesce(p_plan_key, ''));
  v_count integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_target_date is null then
    raise exception '缺少日期';
  end if;
  if char_length(v_key) not between 1 and 40 then
    raise exception '計畫代號不合法';
  end if;
  if char_length(v_person) not between 1 and 40 then
    raise exception '收件人不合法';
  end if;

  insert into public.dating_map_rain_checks (target_date, plan_key, person, rain_chance, b_guide_id)
  values (
    p_target_date,
    v_key,
    v_person,
    case when p_rain_chance between 0 and 100 then p_rain_chance end,
    case when exists (select 1 from public.dating_map_guides where id = p_b_guide_id) then p_b_guide_id end
  )
  on conflict (target_date, plan_key, person) do nothing;

  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_rain_keep(p_passphrase text, p_target_date date, p_plan_key text, p_by text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_target_date is null or char_length(trim(coalesce(p_plan_key, ''))) not between 1 and 40
     or char_length(trim(coalesce(p_by, ''))) not between 1 and 40 then
    raise exception '資料不合法';
  end if;
  insert into dating_map_rain_keeps (target_date, plan_key, kept_by)
  values (p_target_date, trim(p_plan_key), trim(p_by))
  on conflict (target_date, plan_key) do update set kept_by = excluded.kept_by, kept_at = now();
  delete from dating_map_rain_keeps where target_date < current_date - 30;
  return true;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_rain_swap_record(p_passphrase text, p_target_date date, p_plan_key text, p_plan_title text, p_b_guide_id bigint, p_b_title text, p_added jsonb, p_reset jsonb, p_how text, p_rain_chance integer DEFAULT NULL::integer, p_by text DEFAULT NULL::text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_id bigint;
  v_item jsonb;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_target_date is null or char_length(trim(coalesce(p_plan_key, ''))) not between 1 and 40 then
    raise exception '日期或計畫代號不合法';
  end if;
  if jsonb_typeof(coalesce(p_added, '[]')) <> 'array' or jsonb_typeof(coalesce(p_reset, '[]')) <> 'array'
     or jsonb_array_length(coalesce(p_added, '[]')) > 30 or jsonb_array_length(coalesce(p_reset, '[]')) > 30 then
    raise exception '換了哪些地點的格式不對';
  end if;
  for v_item in select * from jsonb_array_elements(coalesce(p_added, '[]')) loop
    if jsonb_typeof(v_item -> 'id') <> 'number' or coalesce(v_item ->> 'status', '') not in ('idea', 'proposed') then
      raise exception '換了哪些地點的格式不對';
    end if;
  end loop;
  for v_item in select * from jsonb_array_elements(coalesce(p_reset, '[]')) loop
    if jsonb_typeof(v_item -> 'id') <> 'number' then
      raise exception '換了哪些地點的格式不對';
    end if;
  end loop;

  insert into dating_map_rain_swaps (target_date, plan_key, plan_title, b_guide_id, b_title, added, reset, how, rain_chance, swapped_by)
  values (
    p_target_date,
    trim(p_plan_key),
    nullif(left(trim(coalesce(p_plan_title, '')), 200), ''),
    case when exists (select 1 from dating_map_guides where id = p_b_guide_id) then p_b_guide_id end,
    nullif(left(trim(coalesce(p_b_title, '')), 200), ''),
    coalesce(p_added, '[]'),
    coalesce(p_reset, '[]'),
    p_how,
    case when p_rain_chance between 0 and 100 then p_rain_chance end,
    nullif(left(trim(coalesce(p_by, '')), 40), '')
  )
  returning id into v_id;
  delete from dating_map_rain_keeps where target_date = p_target_date and plan_key = trim(p_plan_key);
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_rain_swap_undo(p_passphrase text, p_swap_id bigint, p_by text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_swap dating_map_rain_swaps%rowtype;
  v_removed integer := 0;
  v_back integer := 0;
  v_count integer;
  v_item jsonb;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  select * into v_swap from dating_map_rain_swaps where id = p_swap_id for update;
  if v_swap.id is null then
    raise exception '找不到這次換 B 計畫的紀錄';
  end if;
  if v_swap.undone_at is not null then
    return jsonb_build_object('ok', true, 'already', true, 'removed', 0, 'back', 0, 'date', v_swap.target_date, 'plan_title', v_swap.plan_title, 'b_title', v_swap.b_title);
  end if;
  if v_swap.target_date < (now() at time zone 'Asia/Taipei')::date then
    raise exception '日期已經過了';
  end if;

  for v_item in select * from jsonb_array_elements(v_swap.added) loop
    update dating_map_places set
      status = v_item ->> 'status',
      visit_date = null,
      sort_order = null,
      updated_at = now()
    where id = (v_item ->> 'id')::bigint and status = 'confirmed' and visit_date = v_swap.target_date;
    get diagnostics v_count = row_count;
    v_removed := v_removed + v_count;
  end loop;

  for v_item in select * from jsonb_array_elements(v_swap.reset) loop
    update dating_map_places set
      status = 'confirmed',
      visit_date = v_swap.target_date,
      sort_order = case when jsonb_typeof(v_item -> 'sort_order') = 'number' then (v_item ->> 'sort_order')::integer else sort_order end,
      updated_at = now()
    where id = (v_item ->> 'id')::bigint and status = 'idea' and visit_date is null;
    get diagnostics v_count = row_count;
    v_back := v_back + v_count;
  end loop;

  update dating_map_rain_swaps set undone_at = now(), undone_by = nullif(left(trim(coalesce(p_by, '')), 40), '') where id = v_swap.id;
  insert into dating_map_rain_keeps (target_date, plan_key, kept_by)
  values (v_swap.target_date, v_swap.plan_key, coalesce(nullif(left(trim(coalesce(p_by, '')), 40), ''), '換回原計畫'))
  on conflict (target_date, plan_key) do update set kept_by = excluded.kept_by, kept_at = now();

  return jsonb_build_object('ok', true, 'already', false, 'removed', v_removed, 'back', v_back, 'date', v_swap.target_date, 'plan_title', v_swap.plan_title, 'b_title', v_swap.b_title);
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_region_from_text(p_text text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case
    when t ~ '^(台東縣(綠島|蘭嶼)|屏東縣琉球)鄉' then 'islands'
    when left(t, 3) in ('澎湖縣', '金門縣', '連江縣') then 'islands'
    when left(t, 3) in ('台北市', '新北市', '基隆市') then 'north'
    when left(t, 3) in ('桃園市', '新竹市', '新竹縣', '苗栗縣') then 'tzm'
    when left(t, 3) = '台中市' then 'taichung'
    when left(t, 3) in ('宜蘭縣', '花蓮縣', '台東縣') then 'east'
    when left(t, 3) in ('彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣',
                        '台南市', '高雄市', '屏東縣') then 'central_south'
  end
  -- 去掉開頭的郵遞區號與「台灣」，「臺」一律當「台」
  from (select regexp_replace(replace(p_text, '臺', '台'), '^\s*\d*\s*(台灣)?\s*', '') as t) s
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_reminder_add(p_key text, p_message_id text, p_due_on date, p_yearly boolean, p_body text, p_phrase text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_reminder_add_phrase(p_key text, p_today date, p_body text)
 RETURNS TABLE(created boolean, usable integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_created int;
begin
  perform public.dating_map_reminder_check_key(p_key);
  insert into public.dating_map_reminder_phrases (body) values (p_body) on conflict (body) do nothing;
  get diagnostics v_created = row_count;
  return query select v_created = 1, public.dating_map_reminder_phrase_stats(p_key, p_today);
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_reminder_check_key(p_key text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_key text;
begin
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'line_reminder_key';
  if v_key is null or p_key is null or digest(p_key, 'sha256') <> digest(v_key, 'sha256') then
    raise exception '提醒密鑰錯誤' using errcode = '42501';
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_reminder_finish(p_key text, p_id bigint)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_body text;
begin
  perform public.dating_map_reminder_check_key(p_key);
  delete from public.dating_map_reminders where id = p_id returning body into v_body;
  return v_body;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_reminder_list(p_key text, p_today date)
 RETURNS TABLE(id bigint, body text, yearly boolean, next_on date, total bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  perform public.dating_map_reminder_check_key(p_key);
  return query
    select r.id, r.body, r.yearly, n.next_on, count(*) over ()
    from public.dating_map_reminders r,
         lateral (select public.dating_map_reminder_next(r.due_on, r.yearly, p_today) as next_on) n
    order by n.next_on, r.id
    limit 12;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_reminder_mark_sent(p_key text, p_today date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_phrase_id bigint;
begin
  perform public.dating_map_reminder_check_key(p_key);
  update public.dating_map_reminder_runs set sent_at = now()
  where run_on = p_today and sent_at is null
  returning phrase_id into v_phrase_id;
  update public.dating_map_reminder_phrases set last_used_on = p_today where id = v_phrase_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_reminder_next(p_due_on date, p_yearly boolean, p_today date)
 RETURNS date
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case
    when not p_yearly then p_due_on
    when b.this_year >= p_today then b.this_year
    else (p_due_on + make_interval(years => a.y + 1))::date
  end
  from (select extract(year from p_today)::int - extract(year from p_due_on)::int as y) a,
       lateral (select (p_due_on + make_interval(years => a.y))::date as this_year) b;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_reminder_phrase_stats(p_key text, p_today date)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  perform public.dating_map_reminder_check_key(p_key);
  return (select count(*)::int from public.dating_map_reminder_phrases p
          where public.dating_map_reminder_usable(p.last_used_on, p_today));
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_reminder_prepare(p_key text, p_today date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_reminder_usable(p_last_used_on date, p_today date)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ select p_last_used_on is null or p_last_used_on <= p_today - 30 $function$;

CREATE OR REPLACE FUNCTION public.dating_map_reorder_ledger_categories(p_passphrase text, p_keys text[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  update public.dating_map_ledger_categories c set sort_order = o.ord
  from unnest(p_keys) with ordinality as o(key, ord)
  where c.key = o.key;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_request_actor()
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v text;
begin
  v := nullif(current_setting('request.headers', true), '')::json ->> 'x-dating-map-who';
  if v is null then
    return null;
  end if;
  return nullif(left(convert_from(decode(v, 'base64'), 'UTF8'), 20), '');
exception when others then
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_request_authorized()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_pass text;
begin
  v_pass := nullif(current_setting('request.headers', true), '')::json ->> 'x-dating-map-pass';
  if v_pass is null then
    return false;
  end if;
  return public.dating_map_check_passphrase(v_pass);
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_reset_to_idea(p_passphrase text, p_ids bigint[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_count integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  -- 只退回提案中與已定案；已去過（done）的紀錄不動
  update public.dating_map_places set
    status = 'idea',
    visit_date = null,
    sort_order = null,
    updated_at = now()
  where id = any(p_ids)
    and status in ('proposed', 'confirmed');

  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_resolve_region(p_area text, p_address text, p_lat double precision, p_lng double precision)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case
    -- 地址只寫到「台東縣」「屏東縣」時，座標落在綠島／蘭嶼／小琉球仍算離島
    when g = 'islands' and t in ('east', 'central_south') then 'islands'
    else coalesce(t, g)
  end
  from (select
    coalesce(public.dating_map_region_from_text(p_area),
             public.dating_map_region_from_text(p_address)) as t,
    public.dating_map_guess_region(p_lat, p_lng) as g) s
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_restore_expense(p_passphrase text, p_history_id bigint)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_row jsonb;
  v_id bigint;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  select old_row into v_row from public.dating_map_ledger_history where id = p_history_id and op = 'delete';
  if v_row is null then
    raise exception '找不到這筆刪除紀錄';
  end if;
  v_id := (v_row ->> 'id')::bigint;
  if exists (select 1 from public.dating_map_ledger where id = v_id) then
    raise exception '這筆已經復原過了';
  end if;

  -- is_drink 上線前刪除的列沒有這個 key，populate 成 null 會違反 not null
  v_row := '{"is_drink": false}'::jsonb || v_row;

  if v_row ->> 'place_id' is not null
     and not exists (select 1 from public.dating_map_places where id = (v_row ->> 'place_id')::bigint) then
    v_row := jsonb_set(v_row, '{place_id}', 'null');
  end if;
  if v_row ->> 'trip_slug' is not null
     and not exists (select 1 from public.dating_map_docs where slug = v_row ->> 'trip_slug') then
    v_row := jsonb_set(v_row, '{trip_slug}', 'null');
  end if;
  if v_row ->> 'category' is not null
     and not exists (select 1 from public.dating_map_ledger_categories where key = v_row ->> 'category') then
    v_row := jsonb_set(v_row, '{category}', '"other"');
  end if;

  insert into public.dating_map_ledger overriding system value
  select * from jsonb_populate_record(null::public.dating_map_ledger, v_row);

  insert into public.dating_map_ledger_history (entry_id, op, new_row, changed_by)
  values (v_id, 'restore', v_row, public.dating_map_request_actor());
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_same_shop(p_name_a text, p_lat_a double precision, p_lng_a double precision, p_name_b text, p_lat_b double precision, p_lng_b double precision)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
  select case
    when p_lat_a is null or p_lat_b is null then false
    else (
      public.dating_map_km(p_lat_a, p_lng_a, p_lat_b, p_lng_b) <= 0.15
      and public.dating_map_name_match(p_name_a, p_name_b) >= 0.5
    ) or (
      public.dating_map_km(p_lat_a, p_lng_a, p_lat_b, p_lng_b) <= 0.1
      and public.dating_map_same_spot_match(p_name_a, p_name_b)
    )
  end
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_same_spot_match(p_a text, p_b text)
 RETURNS boolean
 LANGUAGE plpgsql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'public'
AS $function$
declare
  a text := public.dating_map_name_norm(p_a);
  b text := public.dating_map_name_norm(p_b);
  s text;
  l text;
  i integer := 1;
  ch text;
begin
  if char_length(a) <= char_length(b) then s := a; l := b; else s := b; l := a; end if;
  if char_length(s) < 3 then
    return false;
  end if;
  foreach ch in array regexp_split_to_array(l, '') loop
    if i <= char_length(s) and ch = substr(s, i, 1) then
      i := i + 1;
    end if;
  end loop;
  return i > char_length(s)
    or (s !~ '^(國立|台北|新北|台灣)' and left(s, 3) = left(l, 3));
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_save_achievement(p_passphrase text, p_id bigint, p_category text, p_title text, p_emoji text, p_description text, p_difficulty integer, p_when_text text, p_place_ids bigint[])
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_id bigint;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if coalesce(trim(p_title), '') = '' then
    raise exception '名稱不能空白';
  end if;

  if p_id is null then
    insert into public.dating_map_achievements (category, title, emoji, description, difficulty, when_text, sort_order)
    values (p_category, trim(p_title), nullif(trim(p_emoji), ''), nullif(trim(p_description), ''), p_difficulty,
            nullif(trim(p_when_text), ''), (select coalesce(max(sort_order), 0) + 1 from public.dating_map_achievements))
    returning id into v_id;
  else
    update public.dating_map_achievements set
      category = p_category, title = trim(p_title), emoji = nullif(trim(p_emoji), ''),
      description = nullif(trim(p_description), ''), difficulty = p_difficulty,
      when_text = nullif(trim(p_when_text), ''), updated_at = now()
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception '找不到這筆資料';
    end if;
    delete from public.dating_map_achievement_places where achievement_id = v_id;
  end if;

  insert into public.dating_map_achievement_places (achievement_id, place_id)
  select distinct v_id, unnest(coalesce(p_place_ids, '{}'));

  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_save_balance(p_passphrase text, p_checked_on date, p_bank integer, p_card_owed integer, p_note text, p_created_by text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_id bigint;
  v_book integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_checked_on is null or p_bank is null then
    raise exception '日期和銀行餘額要填';
  end if;
  select coalesce(sum(case
           when kind = 'expense' and method = 'own' and not checked then 0
           when kind = 'expense' then -amount
           else amount end), 0)::integer
    into v_book
    from public.dating_map_ledger where spent_on <= p_checked_on;
  insert into public.dating_map_ledger_balances (checked_on, bank, card_owed, own_pending, book_balance, note, created_by)
  values (p_checked_on, p_bank, coalesce(p_card_owed, 0), 0, v_book, nullif(trim(p_note), ''), p_created_by)
  returning id into v_id;
  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_save_doc(p_passphrase text, p_slug text, p_title text, p_summary text, p_date_text text, p_emoji text, p_tags text[], p_area_prefix text, p_proposed_by text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_slug text;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if coalesce(trim(p_title), '') = '' then
    raise exception '名稱不能空白';
  end if;

  if p_slug is null then
    -- slug 是網址 /adventure-map/<slug>/；網頁新增的自動產生，之後寫介紹頁時沿用
    v_slug := 'trip-' || to_char(now() at time zone 'Asia/Taipei', 'YYMMDD') || '-' || substr(md5(random()::text), 1, 4);
    insert into public.dating_map_docs (slug, title, summary, date_text, emoji, tags, area_prefix, proposed_by, sort_order)
    values (v_slug, trim(p_title), nullif(trim(p_summary), ''), nullif(trim(p_date_text), ''), nullif(trim(p_emoji), ''),
            coalesce(p_tags, '{}'), nullif(trim(p_area_prefix), ''), nullif(p_proposed_by, ''),
            (select coalesce(max(sort_order), 0) + 1 from public.dating_map_docs));
  else
    update public.dating_map_docs set
      title = trim(p_title), summary = nullif(trim(p_summary), ''), date_text = nullif(trim(p_date_text), ''),
      emoji = nullif(trim(p_emoji), ''), tags = coalesce(p_tags, '{}'), area_prefix = nullif(trim(p_area_prefix), ''),
      updated_at = now()
    where slug = p_slug
    returning slug into v_slug;
    if v_slug is null then
      raise exception '找不到這筆資料';
    end if;
  end if;

  return v_slug;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_save_event(p_id bigint DEFAULT NULL::bigint, p_title text DEFAULT ''::text, p_category text DEFAULT 'exhibition'::text, p_start_date date DEFAULT NULL::date, p_end_date date DEFAULT NULL::date, p_area text DEFAULT NULL::text, p_venue text DEFAULT NULL::text, p_address text DEFAULT NULL::text, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision, p_is_indoor boolean DEFAULT true, p_is_free boolean DEFAULT false, p_cost text DEFAULT NULL::text, p_summary text DEFAULT NULL::text, p_url text DEFAULT NULL::text, p_featured boolean DEFAULT true)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_id bigint;
  v_title text := left(trim(coalesce(p_title, '')), 160);
  v_url text := nullif(left(trim(coalesce(p_url, '')), 500), '');
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  if v_title = '' then
    raise exception '請填寫活動名稱';
  end if;
  if p_category not in ('exhibition', 'market', 'season', 'music') then
    raise exception '活動分類不合法';
  end if;
  if p_start_date is null or p_end_date is null or p_end_date < p_start_date then
    raise exception '活動日期不合法';
  end if;
  if v_url is not null and v_url !~* '^https?://' then
    raise exception '活動網址須以 http:// 或 https:// 開頭';
  end if;
  if (p_lat is not null and (p_lat < -90 or p_lat > 90))
     or (p_lng is not null and (p_lng < -180 or p_lng > 180)) then
    raise exception '座標不合法';
  end if;

  if p_id is null then
    insert into public.dating_map_events (
      source, external_id, title, category, start_date, end_date,
      area, venue, address, lat, lng,
      is_indoor, is_free, cost, summary, url, featured, updated_at
    )
    values (
      'manual',
      'm-' || replace(gen_random_uuid()::text, '-', ''),
      v_title,
      p_category,
      p_start_date,
      p_end_date,
      nullif(left(trim(coalesce(p_area, '')), 40), ''),
      nullif(left(trim(coalesce(p_venue, '')), 80), ''),
      nullif(left(trim(coalesce(p_address, '')), 160), ''),
      p_lat,
      p_lng,
      coalesce(p_is_indoor, true),
      coalesce(p_is_free, false),
      nullif(left(trim(coalesce(p_cost, '')), 80), ''),
      nullif(left(trim(coalesce(p_summary, '')), 2000), ''),
      v_url,
      coalesce(p_featured, true),
      now()
    )
    returning id into v_id;
  else
    update public.dating_map_events set
      title = v_title,
      category = p_category,
      start_date = p_start_date,
      end_date = p_end_date,
      area = nullif(left(trim(coalesce(p_area, '')), 40), ''),
      venue = nullif(left(trim(coalesce(p_venue, '')), 80), ''),
      address = nullif(left(trim(coalesce(p_address, '')), 160), ''),
      lat = p_lat,
      lng = p_lng,
      is_indoor = coalesce(p_is_indoor, true),
      is_free = coalesce(p_is_free, false),
      cost = nullif(left(trim(coalesce(p_cost, '')), 80), ''),
      summary = nullif(left(trim(coalesce(p_summary, '')), 2000), ''),
      url = v_url,
      featured = coalesce(p_featured, true),
      updated_at = now()
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception '找不到活動';
    end if;
  end if;

  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_save_expense(p_passphrase text, p_id bigint, p_spent_on date, p_kind text, p_amount integer, p_category text, p_method text, p_paid_by text, p_note text, p_place_id bigint, p_trip_slug text, p_is_special boolean, p_created_by text, p_orig_amount numeric, p_orig_currency text, p_is_drink boolean)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_id bigint;
  v_cur text := case when p_kind = 'expense' and p_orig_amount is not null then upper(nullif(trim(p_orig_currency), '')) end;
  v_orig numeric := case when v_cur is not null then p_orig_amount end;
  v_drink boolean := p_kind = 'expense' and coalesce(p_is_drink, false);
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  if p_id is null then
    insert into public.dating_map_ledger
      (spent_on, kind, amount, category, method, paid_by, note, place_id, trip_slug, is_special, created_by, orig_amount, orig_currency, is_drink)
    values
      (coalesce(p_spent_on, (now() at time zone 'Asia/Taipei')::date), p_kind, p_amount,
       case when p_kind = 'expense' then p_category end, p_method, p_paid_by,
       nullif(trim(p_note), ''), p_place_id, nullif(trim(p_trip_slug), ''),
       coalesce(p_is_special, false), p_created_by, v_orig, v_cur, v_drink)
    returning id into v_id;
  else
    update public.dating_map_ledger set
      checked = checked and spent_on = p_spent_on and amount = p_amount and method = p_method,
      spent_on = p_spent_on, kind = p_kind, amount = p_amount,
      category = case when p_kind = 'expense' then p_category end,
      method = p_method, paid_by = p_paid_by, note = nullif(trim(p_note), ''),
      place_id = p_place_id, trip_slug = nullif(trim(p_trip_slug), ''),
      is_special = coalesce(p_is_special, false), orig_amount = v_orig, orig_currency = v_cur,
      is_drink = v_drink,
      updated_at = now()
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception '找不到這筆資料';
    end if;
  end if;

  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_save_expense(p_passphrase text, p_id bigint, p_spent_on date, p_kind text, p_amount integer, p_category text, p_method text, p_paid_by text, p_note text, p_place_id bigint, p_trip_slug text, p_is_special boolean, p_created_by text, p_orig_amount numeric, p_orig_currency text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_id bigint;
  v_cur text := case when p_kind = 'expense' and p_orig_amount is not null then upper(nullif(trim(p_orig_currency), '')) end;
  v_orig numeric := case when v_cur is not null then p_orig_amount end;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  if p_id is null then
    insert into public.dating_map_ledger
      (spent_on, kind, amount, category, method, paid_by, note, place_id, trip_slug, is_special, created_by, orig_amount, orig_currency)
    values
      (coalesce(p_spent_on, (now() at time zone 'Asia/Taipei')::date), p_kind, p_amount,
       case when p_kind = 'expense' then p_category end, p_method, p_paid_by,
       nullif(trim(p_note), ''), p_place_id, nullif(trim(p_trip_slug), ''),
       coalesce(p_is_special, false), p_created_by, v_orig, v_cur)
    returning id into v_id;
  else
    update public.dating_map_ledger set
      checked = checked and spent_on = p_spent_on and amount = p_amount and method = p_method,
      spent_on = p_spent_on, kind = p_kind, amount = p_amount,
      category = case when p_kind = 'expense' then p_category end,
      method = p_method, paid_by = p_paid_by, note = nullif(trim(p_note), ''),
      place_id = p_place_id, trip_slug = nullif(trim(p_trip_slug), ''),
      is_special = coalesce(p_is_special, false), orig_amount = v_orig, orig_currency = v_cur,
      updated_at = now()
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception '找不到這筆資料';
    end if;
  end if;

  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_save_feast_dates(p_passphrase text, p_dates jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v jsonb;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_dates is null or jsonb_typeof(p_dates) <> 'array' then
    raise exception '日期清單格式不對';
  end if;
  if jsonb_array_length(p_dates) > 10 then
    raise exception '最多存 10 個日子';
  end if;
  for v in select * from jsonb_array_elements(p_dates)
  loop
    if coalesce(v->>'key', '') !~ '^[a-z0-9]{1,20}$' then
      raise exception '日期代號不對';
    end if;
    if char_length(trim(coalesce(v->>'label', ''))) not between 1 and 12 then
      raise exception '名稱要 1 到 12 個字';
    end if;
    if coalesce(v->>'md', '') !~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then
      raise exception '日期不對';
    end if;
    begin
      perform make_date(2028, left(v->>'md', 2)::integer, right(v->>'md', 2)::integer);
    exception when others then
      raise exception '日期不對';
    end;
  end loop;
  if (select count(distinct d->>'key') from jsonb_array_elements(p_dates) d) <> jsonb_array_length(p_dates) then
    raise exception '日期代號重複';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('key', d->>'key', 'label', trim(d->>'label'), 'md', d->>'md') order by d->>'md'), '[]'::jsonb)
    into v from jsonb_array_elements(p_dates) d;
  insert into public.dating_map_settings (key, value) values ('feast_dates', v)
  on conflict (key) do update set value = excluded.value;
  return v;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_save_food_lists(p_passphrase text, p_shops jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_shop jsonb;
  v_award jsonb;
  v_id bigint;
  v_shops integer := 0;
  v_awards integer := 0;
  v_skipped integer := 0;
  v_lat double precision;
  v_lng double precision;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_shops is null or jsonb_typeof(p_shops) <> 'array' then
    raise exception '店家清單必須是陣列';
  end if;
  if jsonb_array_length(p_shops) > 1000 then
    raise exception '一次最多 1000 家';
  end if;

  for v_shop in select * from jsonb_array_elements(p_shops)
  loop
    begin
      v_lat := (v_shop->>'lat')::double precision;
      v_lng := (v_shop->>'lng')::double precision;
      if v_lat is null or v_lng is null or v_lat not between 21.5 and 26.6 or v_lng not between 117.8 and 122.2 then
        v_lat := null;
        v_lng := null;
      end if;
      insert into public.dating_map_food_shops as s
        (shop_key, name, address, city, area, lat, lng, geocode_by, cuisine, food_kinds, updated_at)
      values (
        trim(v_shop->>'shop_key'),
        left(trim(v_shop->>'name'), 200),
        nullif(left(trim(coalesce(v_shop->>'address', '')), 300), ''),
        nullif(left(trim(coalesce(v_shop->>'city', '')), 10), ''),
        nullif(left(trim(coalesce(v_shop->>'area', '')), 20), ''),
        v_lat, v_lng,
        nullif(left(coalesce(v_shop->>'geocode_by', ''), 40), ''),
        nullif(left(trim(coalesce(v_shop->>'cuisine', '')), 60), ''),
        coalesce(array(
          select distinct k from jsonb_array_elements_text(coalesce(v_shop->'food_kinds', '[]'::jsonb)) k
          where k in ('cafe', 'hotpot', 'chinese', 'western', 'japanese', 'bbq', 'dessert')
        ), '{}'),
        now()
      )
      on conflict (shop_key) do update set
        name = excluded.name,
        address = coalesce(excluded.address, s.address),
        city = coalesce(excluded.city, s.city),
        area = coalesce(excluded.area, s.area),
        lat = coalesce(excluded.lat, s.lat),
        lng = coalesce(excluded.lng, s.lng),
        geocode_by = case when excluded.lat is not null then excluded.geocode_by else s.geocode_by end,
        cuisine = coalesce(excluded.cuisine, s.cuisine),
        food_kinds = case when cardinality(excluded.food_kinds) > 0 then excluded.food_kinds else s.food_kinds end,
        updated_at = now()
      returning s.id into v_id;
      v_shops := v_shops + 1;

      for v_award in select * from jsonb_array_elements(coalesce(v_shop->'awards', '[]'::jsonb))
      loop
        insert into public.dating_map_food_awards as a
          (shop_id, list_key, edition, award, dishes, source, source_url, last_seen)
        values (
          v_id,
          v_award->>'list_key',
          left(coalesce(v_award->>'edition', ''), 20),
          nullif(left(trim(coalesce(v_award->>'award', '')), 30), ''),
          nullif(left(trim(coalesce(v_award->>'dishes', '')), 300), ''),
          left(trim(v_award->>'source'), 80),
          nullif(v_award->>'source_url', ''),
          now()
        )
        on conflict (shop_id, list_key, edition) do update set
          award = coalesce(excluded.award, a.award),
          dishes = coalesce(excluded.dishes, a.dishes),
          source = excluded.source,
          source_url = coalesce(excluded.source_url, a.source_url),
          last_seen = now();
        v_awards := v_awards + 1;
      end loop;
    exception when others then
      v_skipped := v_skipped + 1;
    end;
  end loop;

  return jsonb_build_object('shops', v_shops, 'awards', v_awards, 'skipped', v_skipped);
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_save_food_shop_google(p_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_row jsonb;
  v_n integer := 0;
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 50 then
    raise exception '資料格式不對';
  end if;
  for v_row in select * from jsonb_array_elements(p_rows)
  loop
    begin
      insert into public.dating_map_food_shop_google as g (shop_id, google_id, place, checked_at)
      values (
        (v_row->>'shop_id')::bigint,
        nullif(left(coalesce(v_row->>'google_id', ''), 300), ''),
        case when jsonb_typeof(v_row->'place') = 'object' then v_row->'place' end,
        now()
      )
      on conflict (shop_id) do update set
        google_id = excluded.google_id,
        place = excluded.place,
        checked_at = now();
      v_n := v_n + 1;
    exception when others then
      null;
    end;
  end loop;
  return v_n;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_save_guide(p_passphrase text, p_id bigint, p_title text, p_summary text, p_region text, p_source text, p_source_url text, p_seasons text[], p_scenes text[], p_duration text, p_proposed_by text, p_stops jsonb)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_id bigint;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if coalesce(trim(p_title), '') = '' then
    raise exception '標題不能空白';
  end if;

  if p_id is null then
    insert into public.dating_map_guides (title, summary, region, source, source_url, seasons, scenes, duration, proposed_by, sort_order)
    values (trim(p_title), nullif(trim(p_summary), ''), nullif(p_region, ''), nullif(trim(p_source), ''), nullif(trim(p_source_url), ''),
            coalesce(p_seasons, '{}'), coalesce(p_scenes, '{}'), p_duration, nullif(p_proposed_by, ''),
            (select coalesce(max(sort_order), 0) + 1 from public.dating_map_guides))
    returning id into v_id;
  else
    -- tags / trip_key / sort_order / proposed_by 表單沒有，保留原值
    update public.dating_map_guides set
      title = trim(p_title), summary = nullif(trim(p_summary), ''), region = nullif(p_region, ''),
      source = nullif(trim(p_source), ''), source_url = nullif(trim(p_source_url), ''),
      seasons = coalesce(p_seasons, '{}'), scenes = coalesce(p_scenes, '{}'), duration = p_duration
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception '找不到這筆資料';
    end if;
    delete from public.dating_map_guide_stops where guide_id = v_id;
  end if;

  insert into public.dating_map_guide_stops (guide_id, seq, place_id, label, time_text, transit, tip, must_try, cost)
  select v_id, s.ord::int, nullif(s.e->>'place_id', '')::bigint, coalesce(s.e->>'label', ''),
         nullif(s.e->>'time_text', ''), nullif(s.e->>'transit', ''), nullif(s.e->>'tip', ''),
         nullif(s.e->>'must_try', ''), nullif(s.e->>'cost', '')
  from jsonb_array_elements(coalesce(p_stops, '[]'::jsonb)) with ordinality as s(e, ord);

  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_save_guide_story(p_passphrase text, p_guide_id bigint, p_intro text, p_sources jsonb, p_written_by text)
 RETURNS dating_map_guide_stories
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_row public.dating_map_guide_stories;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_guide_id is null or not exists (select 1 from public.dating_map_guides where id = p_guide_id) then
    raise exception '找不到這條懶人包';
  end if;
  if p_sources is null or jsonb_typeof(p_sources) <> 'array' or jsonb_array_length(p_sources) = 0 then
    raise exception '沒有出處就不寫故事';
  end if;
  if not public.dating_map_story_sources_ok(p_sources) then
    raise exception '出處格式不對：每筆要有 title 與 https 的 url，最多 5 筆';
  end if;

  insert into public.dating_map_guide_stories as s
    (guide_id, intro, sources, written_by, checked_at, updated_at)
  values (p_guide_id, trim(p_intro), p_sources, trim(coalesce(p_written_by, '')), now(), now())
  on conflict (guide_id) do update set
    intro = excluded.intro,
    sources = excluded.sources,
    written_by = excluded.written_by,
    checked_at = excluded.checked_at,
    updated_at = excluded.updated_at
  returning * into v_row;

  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_save_ledger_category(p_passphrase text, p_key text, p_label text, p_emoji text, p_color text, p_hidden boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_key text;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if coalesce(trim(p_label), '') = '' then
    raise exception '名稱不能空白';
  end if;

  if p_key is null then
    insert into public.dating_map_ledger_categories (key, label, emoji, color, sort_order, hidden)
    values ('c' || substr(md5(random()::text || clock_timestamp()::text), 1, 8), trim(p_label),
            coalesce(nullif(trim(p_emoji), ''), '🏷️'), p_color,
            (select coalesce(max(sort_order), 0) + 1 from public.dating_map_ledger_categories),
            coalesce(p_hidden, false))
    returning key into v_key;
  else
    update public.dating_map_ledger_categories set
      label = trim(p_label), emoji = coalesce(nullif(trim(p_emoji), ''), '🏷️'),
      color = p_color, hidden = coalesce(p_hidden, false)
    where key = p_key
    returning key into v_key;
    if v_key is null then
      raise exception '找不到這個分類';
    end if;
  end if;

  return v_key;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_save_place_story(p_passphrase text, p_place_id bigint, p_teaser text, p_story text, p_fun_fact text, p_sources jsonb, p_written_by text)
 RETURNS dating_map_place_stories
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_row public.dating_map_place_stories;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_place_id is null or not exists (select 1 from public.dating_map_places where id = p_place_id) then
    raise exception '找不到這個地點';
  end if;
  if p_sources is null or jsonb_typeof(p_sources) <> 'array' or jsonb_array_length(p_sources) = 0 then
    raise exception '沒有出處就不寫故事';
  end if;
  if not public.dating_map_story_sources_ok(p_sources) then
    raise exception '出處格式不對：每筆要有 title 與 https 的 url，最多 5 筆';
  end if;

  insert into public.dating_map_place_stories as s
    (place_id, teaser, story, fun_fact, sources, written_by, checked_at, updated_at)
  values (
    p_place_id,
    trim(p_teaser),
    trim(p_story),
    nullif(trim(coalesce(p_fun_fact, '')), ''),
    p_sources,
    trim(coalesce(p_written_by, '')),
    now(),
    now()
  )
  on conflict (place_id) do update set
    teaser = excluded.teaser,
    story = excluded.story,
    fun_fact = excluded.fun_fact,
    sources = excluded.sources,
    written_by = excluded.written_by,
    checked_at = excluded.checked_at,
    updated_at = excluded.updated_at
  returning * into v_row;

  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_save_threads_posts(p_passphrase text, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_item jsonb;
  v_saved integer := 0;
  v_skipped integer := 0;
  v_pruned integer := 0;
  v_post_id text;
  v_code text;
  v_url text;
  v_username text;
  v_text text;
  v_found_by text;
  v_query text;
  v_published timestamptz;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception '貼文清單必須是陣列';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception '一次最多 100 篇';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_post_id := left(trim(coalesce(v_item->>'post_id', '')), 64);
    v_code := left(trim(coalesce(v_item->>'code', '')), 64);
    v_username := left(trim(coalesce(v_item->>'username', '')), 64);
    v_url := trim(coalesce(v_item->>'url', ''));
    v_text := left(trim(coalesce(v_item->>'text', '')), 4000);
    v_found_by := coalesce(v_item->>'found_by', '');
    v_query := left(trim(coalesce(v_item->>'query', '')), 80);
    begin
      v_published := (v_item->>'published_at')::timestamptz;
    exception when others then
      v_published := null;
    end;

    if v_post_id = '' or v_code = '' or v_username = '' or v_text = '' or v_query = ''
       or v_found_by not in ('search', 'account')
       or v_url <> 'https://www.threads.com/@' || v_username || '/post/' || v_code then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    insert into public.dating_map_threads_posts as t
      (post_id, code, url, username, text, thread_text, like_count, reply_count, image_count, published_at, found_by, query)
    values (
      v_post_id, v_code, v_url, v_username, v_text,
      left(coalesce(v_item->>'thread_text', ''), 4000),
      greatest(coalesce((v_item->>'like_count')::int, 0), 0),
      greatest(coalesce((v_item->>'reply_count')::int, 0), 0),
      greatest(coalesce((v_item->>'image_count')::int, 0), 0),
      v_published, v_found_by, v_query
    )
    on conflict (post_id) do update set
      text = excluded.text,
      thread_text = case when excluded.thread_text <> '' then excluded.thread_text else t.thread_text end,
      like_count = excluded.like_count,
      reply_count = excluded.reply_count,
      image_count = excluded.image_count,
      published_at = coalesce(excluded.published_at, t.published_at),
      last_seen = now();
    v_saved := v_saved + 1;
  end loop;

  delete from public.dating_map_threads_posts where last_seen < now() - interval '90 days';
  get diagnostics v_pruned = row_count;

  return jsonb_build_object('saved', v_saved, 'skipped', v_skipped, 'pruned', v_pruned);
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_set_achievement(p_passphrase text, p_id bigint, p_done boolean, p_done_date date DEFAULT NULL::date, p_done_by text DEFAULT NULL::text, p_note text DEFAULT NULL::text)
 RETURNS dating_map_achievements
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_row public.dating_map_achievements;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  update public.dating_map_achievements set
    done_date = case when p_done then coalesce(p_done_date, current_date) else null end,
    done_by   = case when p_done then p_done_by else null end,
    done_note = case when p_done then nullif(p_note, '') else null end,
    updated_at = now()
  where id = p_id
  returning * into v_row;

  if v_row.id is null then
    raise exception '找不到這筆資料';
  end if;
  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_set_achievement_note(p_passphrase text, p_id bigint, p_identity text, p_note text)
 RETURNS dating_map_achievements
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_set_area(p_passphrase text, p_id bigint, p_area text)
 RETURNS dating_map_places
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_row public.dating_map_places;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  update public.dating_map_places set
    area = nullif(trim(p_area), ''),
    updated_at = now()
  where id = p_id
  returning * into v_row;

  if v_row.id is null then
    raise exception '找不到這筆資料';
  end if;

  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_set_attrs(p_passphrase text, p_id bigint, p_region text DEFAULT NULL::text, p_is_indoor boolean DEFAULT NULL::boolean)
 RETURNS dating_map_places
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_row public.dating_map_places;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  update public.dating_map_places set
    region = coalesce(p_region, region),
    is_indoor = coalesce(p_is_indoor, is_indoor),
    updated_at = now()
  where id = p_id
  returning * into v_row;

  if v_row.id is null then
    raise exception '找不到這筆資料';
  end if;

  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_set_expense_checked(p_passphrase text, p_ids bigint[], p_checked boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  update public.dating_map_ledger set checked = p_checked, updated_at = now()
  where id = any(p_ids);
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_set_guide_occasions(p_passphrase text, p_id bigint, p_occasions text[])
 RETURNS dating_map_guides
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_keys text[];
  v_bad text;
  v_row public.dating_map_guides;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  select coalesce(array_agg(distinct k order by k), '{}')
    into v_keys
    from unnest(coalesce(p_occasions, '{}')) as k
    where k is not null and k <> '';

  select k into v_bad
    from unnest(v_keys) as k
    where not exists (select 1 from public.dating_map_occasions o where o.key = k)
    limit 1;
  if v_bad is not null then
    raise exception '沒有這個節慶：%', v_bad;
  end if;

  update public.dating_map_guides set occasions = v_keys
  where id = p_id
  returning * into v_row;

  if v_row.id is null then
    raise exception '找不到這條懶人包';
  end if;

  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_set_ledger_budget(p_passphrase text, p_key text, p_budget integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  update public.dating_map_ledger_categories set monthly_budget = nullif(p_budget, 0) where key = p_key;
  if not found then
    raise exception '找不到這個分類';
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_set_line_group(p_passphrase text, p_group_id text, p_actor text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_set_reaction(p_passphrase text, p_id bigint, p_identity text, p_reaction text)
 RETURNS dating_map_places
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_row public.dating_map_places;
  v_who text := trim(coalesce(p_identity, ''));
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if char_length(v_who) not between 1 and 40 then
    raise exception '不知道是誰按的';
  end if;
  if p_reaction is null or p_reaction not in ('fire', 'pricey', 'nope') then
    raise exception '不認得的表情';
  end if;

  update public.dating_map_places set
    reactions = case
      when reactions ->> v_who = p_reaction then reactions - v_who
      else reactions || jsonb_build_object(v_who, p_reaction)
    end,
    updated_at = now()
  where id = p_id
  returning * into v_row;

  if v_row.id is null then
    raise exception '找不到這筆資料';
  end if;

  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_set_stale(p_passphrase text, p_id bigint, p_reason text DEFAULT NULL::text, p_checked timestamp with time zone DEFAULT now())
 RETURNS dating_map_places
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_reason text := nullif(trim(coalesce(p_reason, '')), '');
  v_row public.dating_map_places;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  if v_reason is not null and v_reason not in ('closed', 'paused', 'ended') then
    raise exception '標記原因不合法';
  end if;

  update public.dating_map_places set
    stale_reason = v_reason,
    stale_checked_at = coalesce(p_checked, stale_checked_at),
    updated_at = now()
  where id = p_id
  returning * into v_row;

  if v_row.id is null then
    raise exception '找不到這筆資料';
  end if;

  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_share_guide(p_passphrase text, p_guide_id bigint, p_by text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_shared_guide(p_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  select jsonb_build_object(
    'title', g.title,
    'summary', g.summary,
    'duration', g.duration,
    'seasons', coalesce(to_jsonb(g.seasons), '[]'::jsonb),
    'scenes', coalesce(to_jsonb(g.scenes), '[]'::jsonb),
    'source', g.source,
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_stamp_county(p_passphrase text, p_county text, p_stamped_on date DEFAULT ((now() AT TIME ZONE 'Asia/Taipei'::text))::date, p_note text DEFAULT NULL::text)
 RETURNS dating_map_county_stamps
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_county text := replace(trim(coalesce(p_county, '')), '臺', '台');
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_row public.dating_map_county_stamps;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if v_county = '' then
    raise exception '缺少縣市';
  end if;
  if p_stamped_on is null or p_stamped_on > ((now() at time zone 'Asia/Taipei'))::date then
    raise exception '蓋章日期不能是未來';
  end if;
  if v_note is not null and char_length(v_note) > 200 then
    raise exception '備註太長';
  end if;

  insert into public.dating_map_county_stamps (county, stamped_on, note, stamped_by)
  values (v_county, p_stamped_on, v_note, public.dating_map_request_actor())
  on conflict (county) do update
    set stamped_on = excluded.stamped_on,
        note = excluded.note,
        stamped_by = excluded.stamped_by
  returning * into v_row;

  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_story_sources_ok(p jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case
    when p is null or jsonb_typeof(p) <> 'array' then false
    when jsonb_array_length(p) not between 1 and 5 then false
    else not exists (
      select 1
      from jsonb_array_elements(p) as e
      where jsonb_typeof(e) <> 'object'
         or char_length(trim(coalesce(e ->> 'title', ''))) not between 1 and 60
         or coalesce(e ->> 'url', '') !~ '^https://[^[:space:]]+$'
         or char_length(e ->> 'url') > 900
    )
  end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_take_maps_quota(p_calls integer)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  c_limit constant integer := 800; -- 免費額度每月 1000 次，留 200 次給同一把金鑰的其他用途
  v_month date := date_trunc('month', now() at time zone 'America/Los_Angeles')::date;
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  if p_calls is null or p_calls < 1 or p_calls > 50 then
    raise exception '次數不合法';
  end if;
  insert into public.dating_map_maps_usage (month) values (v_month) on conflict do nothing;
  update public.dating_map_maps_usage set calls = calls + p_calls
  where month = v_month and calls + p_calls <= c_limit;
  return found;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_taste_vote(p_passphrase text, p_person text, p_game_id text, p_round integer, p_axis text, p_winner bigint, p_loser bigint, p_source text DEFAULT 'line'::text)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_person text := trim(coalesce(p_person, ''));
  v_id bigint;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if char_length(v_person) not between 1 and 40 then
    raise exception '投票者不合法';
  end if;
  if p_game_id is null or p_game_id !~ '^[a-z0-9]{6}$' then
    raise exception '局號不合法';
  end if;
  if p_round is null or p_round not between 1 and 9 then
    raise exception '題號不合法';
  end if;
  if p_axis is null or p_axis not in ('mountain_city', 'indoor_outdoor', 'quiet_lively', 'eat_stroll', 'near_far', 'free_paid') then
    raise exception '題目軸不合法';
  end if;
  if p_winner is null or p_loser is null or p_winner = p_loser then
    raise exception '兩條懶人包不合法';
  end if;
  if (select count(*) from public.dating_map_guides where id in (p_winner, p_loser)) <> 2 then
    raise exception '找不到懶人包';
  end if;

  insert into public.dating_map_taste_votes (person, game_id, round, axis, winner_guide_id, loser_guide_id, source)
  values (v_person, p_game_id, p_round::smallint, p_axis, p_winner, p_loser, coalesce(nullif(p_source, ''), 'line'))
  on conflict (person, game_id, round) do update
    set axis = excluded.axis,
        winner_guide_id = excluded.winner_guide_id,
        loser_guide_id = excluded.loser_guide_id,
        created_at = now()
  returning id into v_id;

  return v_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_toggle_like(p_passphrase text, p_id bigint, p_identity text)
 RETURNS dating_map_places
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_row public.dating_map_places;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  update public.dating_map_places set
    liked_by = case
      when p_identity = any(liked_by) then array_remove(liked_by, p_identity)
      else array_append(liked_by, p_identity)
    end,
    updated_at = now()
  where id = p_id
  returning * into v_row;

  if v_row.id is null then
    raise exception '找不到這筆資料';
  end if;

  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_touch_sync()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.dating_map_sync (tbl, changed_at) values (tg_table_name, now())
  on conflict (tbl) do update set changed_at = excluded.changed_at;
  return null;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_unshare_guide(p_passphrase text, p_guide_id bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_unstamp_county(p_passphrase text, p_county text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_county text := replace(trim(coalesce(p_county, '')), '臺', '台');
  v_count int;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  delete from public.dating_map_county_stamps where county = v_county;
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_update(p_passphrase text, p_id bigint, p_status text DEFAULT NULL::text, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision, p_address text DEFAULT NULL::text, p_mrt_station text DEFAULT NULL::text, p_note text DEFAULT NULL::text, p_visit_date date DEFAULT NULL::date, p_name text DEFAULT NULL::text, p_category text DEFAULT NULL::text, p_sort_order integer DEFAULT NULL::integer, p_proposed_by text DEFAULT NULL::text)
 RETURNS dating_map_places
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_row public.dating_map_places;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  update public.dating_map_places set
    status = coalesce(p_status, status),
    lat = coalesce(p_lat, lat),
    lng = coalesce(p_lng, lng),
    address = coalesce(p_address, address),
    mrt_station = coalesce(p_mrt_station, mrt_station),
    note = coalesce(p_note, note),
    visit_date = coalesce(p_visit_date, visit_date),
    name = coalesce(p_name, name),
    category = coalesce(p_category, category),
    sort_order = coalesce(p_sort_order, sort_order),
    proposed_by = coalesce(p_proposed_by, proposed_by),
    updated_at = now()
  where id = p_id
  returning * into v_row;

  if v_row.id is null then
    raise exception '找不到這筆資料';
  end if;

  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_upsert_category(p_passphrase text, p_key text, p_label text, p_color text, p_created_by text DEFAULT NULL::text)
 RETURNS dating_map_categories
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_row public.dating_map_categories;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;

  insert into public.dating_map_categories (key, label, color, created_by)
  values (p_key, p_label, p_color, p_created_by)
  on conflict (key) do update
    set label = excluded.label,
        color = excluded.color
  returning * into v_row;

  return v_row;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_upsert_events(p_source text, p_items jsonb, p_today date DEFAULT ((now() AT TIME ZONE 'Asia/Taipei'::text))::date, p_prune boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_count integer := 0;
  v_item jsonb;
  v_ext_id text;
  v_title text;
  v_cat text;
  v_start date;
  v_end date;
  v_lat double precision;
  v_lng double precision;
  v_url text;
  v_tags text[];
  v_kept text[] := array[]::text[];
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;
  if p_source not in ('iculture', 'tourism', 'ntpc', 'curated', 'manual') then
    raise exception '來源不合法';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception '活動清單必須是陣列';
  end if;
  if p_prune and p_source in ('curated', 'manual') then
    raise exception '只有自動同步的來源可以整批取代';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_ext_id := left(trim(coalesce(v_item->>'external_id', '')), 120);
    v_title := left(trim(coalesce(v_item->>'title', '')), 160);
    v_cat := coalesce(v_item->>'category', 'exhibition');
    if v_ext_id = '' or v_title = '' or v_cat not in ('exhibition', 'market', 'season', 'music') then
      continue;
    end if;

    begin
      v_start := (v_item->>'start_date')::date;
      v_end := greatest(v_start, (v_item->>'end_date')::date);
    exception when others then
      continue;
    end;
    if v_start is null or v_end is null or v_end < p_today then
      continue;
    end if;

    v_lat := null;
    v_lng := null;
    if (v_item->>'lat') is not null and (v_item->>'lng') is not null then
      begin
        v_lat := (v_item->>'lat')::double precision;
        v_lng := (v_item->>'lng')::double precision;
        if v_lat < -90 or v_lat > 90 or v_lng < -180 or v_lng > 180 then
          v_lat := null;
          v_lng := null;
        end if;
      exception when others then
        v_lat := null;
        v_lng := null;
      end;
    end if;

    v_url := nullif(left(trim(coalesce(v_item->>'url', '')), 500), '');
    if v_url is not null and v_url !~* '^https?://' then
      v_url := null;
    end if;

    select coalesce(array_agg(distinct t), array[]::text[])
    into v_tags
    from (
      select lower(trim(x)) as t
      from jsonb_array_elements_text(
        case when jsonb_typeof(v_item->'tags') = 'array' then v_item->'tags' else '[]'::jsonb end
      ) as x
      limit 8
    ) s
    where t ~ '^[a-z0-9_]{1,24}$';

    insert into public.dating_map_events (
      source, external_id, title, category, start_date, end_date,
      area, venue, address, lat, lng,
      is_indoor, is_free, cost, summary, url, featured, tags, dedup_key, updated_at
    )
    values (
      p_source,
      v_ext_id,
      v_title,
      v_cat,
      v_start,
      v_end,
      nullif(left(trim(coalesce(v_item->>'area', '')), 40), ''),
      nullif(left(trim(coalesce(v_item->>'venue', '')), 80), ''),
      nullif(left(trim(coalesce(v_item->>'address', '')), 160), ''),
      v_lat,
      v_lng,
      coalesce((v_item->>'is_indoor')::boolean, true),
      coalesce((v_item->>'is_free')::boolean, false),
      nullif(left(trim(coalesce(v_item->>'cost', '')), 80), ''),
      nullif(left(trim(coalesce(v_item->>'summary', '')), 2000), ''),
      v_url,
      coalesce((v_item->>'featured')::boolean, p_source = 'curated'),
      v_tags,
      nullif(left(trim(coalesce(v_item->>'dedup_key', '')), 40), ''),
      now()
    )
    on conflict (source, external_id) do update set
      title = excluded.title,
      category = excluded.category,
      start_date = excluded.start_date,
      end_date = excluded.end_date,
      area = excluded.area,
      venue = excluded.venue,
      address = excluded.address,
      lat = coalesce(excluded.lat, public.dating_map_events.lat),
      lng = coalesce(excluded.lng, public.dating_map_events.lng),
      is_indoor = excluded.is_indoor,
      is_free = excluded.is_free,
      cost = excluded.cost,
      summary = excluded.summary,
      url = excluded.url,
      featured = excluded.featured,
      tags = excluded.tags,
      dedup_key = coalesce(excluded.dedup_key, public.dating_map_events.dedup_key),
      updated_at = now();

    v_kept := array_append(v_kept, v_ext_id);
    v_count := v_count + 1;
  end loop;

  if p_prune and v_count > 0 then
    delete from public.dating_map_events
    where source = p_source
      and not (external_id = any(v_kept));
  end if;

  delete from public.dating_map_events
  where end_date < p_today - 7;

  return v_count;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_upsert_google_saved(p_items jsonb, p_prune boolean DEFAULT false, p_keep_keys text[] DEFAULT NULL::text[])
 RETURNS TABLE(upserted integer, deleted integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_upserted integer := 0;
  v_deleted integer := 0;
begin
  if not public.dating_map_request_authorized() then
    raise exception '密碼錯誤';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'p_items 必須為 JSON 陣列';
  end if;

  if jsonb_array_length(p_items) > 1000 then
    raise exception '單批最多 1000 筆';
  end if;

  with parsed as (
    select
      trim(elem->>'source_key') as source_key,
      left(trim(elem->>'name'), 200) as name,
      (elem->>'lat')::double precision as lat,
      (elem->>'lng')::double precision as lng,
      coalesce(
        array(select distinct trim(x) from jsonb_array_elements_text(coalesce(elem->'list_names', '[]'::jsonb)) as x where trim(x) <> ''),
        '{}'::text[]
      ) as list_names,
      coalesce(
        array(
          select distinct trim(x)
          from jsonb_array_elements_text(coalesce(elem->'food_kinds', '[]'::jsonb)) as x
          where trim(x) in ('cafe', 'hotpot', 'chinese', 'western', 'japanese', 'bbq', 'dessert', 'any_food')
        ),
        '{}'::text[]
      ) as food_kinds,
      nullif(left(trim(coalesce(elem->>'note', '')), 300), '') as note,
      nullif(left(trim(coalesce(elem->>'maps_url', '')), 500), '') as maps_url
    from jsonb_array_elements(p_items) as elem
    where elem->>'source_key' is not null
      and char_length(trim(elem->>'source_key')) between 1 and 160
      and elem->>'name' is not null
      and char_length(trim(elem->>'name')) between 1 and 200
      and (elem->>'lat') is not null
      and (elem->>'lng') is not null
      and (elem->>'lat')::double precision between -90 and 90
      and (elem->>'lng')::double precision between -180 and 180
  ),
  up as (
    insert into public.dating_map_google_saved (
      source_key, name, lat, lng, list_names, food_kinds, note, maps_url, updated_at
    )
    select source_key, name, lat, lng, list_names, food_kinds, note, maps_url, now()
    from parsed
    on conflict (source_key) do update set
      name = excluded.name,
      lat = excluded.lat,
      lng = excluded.lng,
      list_names = excluded.list_names,
      food_kinds = excluded.food_kinds,
      note = excluded.note,
      maps_url = excluded.maps_url,
      updated_at = now()
    returning 1
  )
  select count(*) into v_upserted from up;

  if p_prune then
    if p_keep_keys is null then
      raise exception 'p_prune 為 true 時必須提供 p_keep_keys';
    end if;
    with del as (
      delete from public.dating_map_google_saved
      where not (source_key = any(p_keep_keys))
      returning 1
    )
    select count(*) into v_deleted from del;
  end if;

  return query select v_upserted, v_deleted;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_vote_cancel(p_passphrase text, p_vote_id bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_count integer;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  update dating_map_votes set status = 'cancelled' where id = p_vote_id and status = 'open';
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_vote_cast(p_passphrase text, p_vote_id bigint, p_person text, p_choice text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_people text[] := public.dating_map_vote_people();
  v_person text := trim(coalesce(p_person, ''));
  v_vote dating_map_votes%rowtype;
  v_votes jsonb;
  v_turn text;
  v_winner bigint;
  v_how text;
  v_other text;
  v_p text;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if not (v_person = any (v_people)) then
    raise exception '只有 % 可以投票', array_to_string(v_people, '、');
  end if;
  if p_choice not in ('a', 'b') then
    raise exception '選項不合法';
  end if;

  select * into v_vote from dating_map_votes where id = p_vote_id for update;
  if v_vote.id is null then
    raise exception '找不到這輪投票';
  end if;
  if v_vote.status <> 'open' then
    return public.dating_map_vote_json(v_vote.id) || jsonb_build_object('already', true);
  end if;

  v_votes := v_vote.votes || jsonb_build_object(v_person, p_choice);

  if (select count(*) from unnest(v_people) p where v_votes ? p) < cardinality(v_people) then
    update dating_map_votes set votes = v_votes where id = v_vote.id;
    return public.dating_map_vote_json(v_vote.id) || jsonb_build_object('already', false);
  end if;

  if v_votes ->> v_people[1] = v_votes ->> v_people[2] then
    v_how := 'agree';
    v_turn := null;
    v_winner := case when v_votes ->> v_people[1] = 'a' then v_vote.option_a else v_vote.option_b end;
  else
    v_how := 'turn';
    v_turn := public.dating_map_vote_next_turn();
    v_winner := case when v_votes ->> v_turn = 'a' then v_vote.option_a else v_vote.option_b end;
    v_other := (select p from unnest(v_people) p where p <> v_turn limit 1);
    insert into dating_map_settings (key, value) values ('vote_turn', to_jsonb(v_other))
    on conflict (key) do update set value = excluded.value, updated_at = now();
  end if;

  update dating_map_votes
  set votes = v_votes, status = 'decided', winner = v_winner, decided_how = v_how, turn_person = v_turn, decided_at = now()
  where id = v_vote.id;

  foreach v_p in array v_people loop
    perform public.dating_map_outing_pick(p_passphrase, v_p, v_winner, v_vote.target_date, null);
  end loop;

  return public.dating_map_vote_json(v_vote.id) || jsonb_build_object('already', false);
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_vote_current(p_passphrase text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_id bigint;
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  select v.id into v_id from dating_map_votes v
  where v.target_date >= current_date - 1 and v.status in ('open', 'decided')
  order by (v.status = 'open') desc, v.target_date, v.created_at desc
  limit 1;
  return case when v_id is null then null else public.dating_map_vote_json(v_id) end;
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_vote_json(p_id bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'ok', true,
    'id', v.id,
    'target_date', v.target_date,
    'status', v.status,
    'option_a', v.option_a,
    'option_b', v.option_b,
    'a_title', ga.title,
    'b_title', gb.title,
    'a_by', v.a_by,
    'b_by', v.b_by,
    'votes', v.votes,
    'winner', v.winner,
    'winner_title', gw.title,
    'decided_how', v.decided_how,
    'turn_person', v.turn_person,
    'next_turn', public.dating_map_vote_next_turn(),
    'people', to_jsonb(public.dating_map_vote_people()),
    'created_by', v.created_by,
    'created_at', v.created_at,
    'decided_at', v.decided_at
  )
  from dating_map_votes v
  join dating_map_guides ga on ga.id = v.option_a
  join dating_map_guides gb on gb.id = v.option_b
  left join dating_map_guides gw on gw.id = v.winner
  where v.id = p_id;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_vote_next_turn()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(
    (select s.value #>> '{}' from dating_map_settings s
      where s.key = 'vote_turn' and jsonb_typeof(s.value) = 'string'
        and (s.value #>> '{}') = any (public.dating_map_vote_people())),
    (public.dating_map_vote_people())[2],
    (public.dating_map_vote_people())[1]
  );
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_vote_people()
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(
    (select array_agg(x order by ord)
       from dating_map_settings s, jsonb_array_elements_text(s.value) with ordinality as t(x, ord)
      where s.key = 'vote_people' and jsonb_typeof(s.value) = 'array'),
    array['阿康', '小黃']
  );
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_vote_start(p_passphrase text, p_target_date date, p_by text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_people text[] := public.dating_map_vote_people();
  v_by text := nullif(trim(coalesce(p_by, '')), '');
  v_id bigint;
  v_a record;
  v_b record;
  v_both record;
  v_missing text[] := '{}';
begin
  if not public.dating_map_check_passphrase(p_passphrase) then
    raise exception '密碼錯誤';
  end if;
  if p_target_date is null or p_target_date < current_date then
    raise exception '日期不合法';
  end if;
  if v_by is not null and char_length(v_by) > 40 then
    raise exception '開票的人不合法';
  end if;
  if coalesce(array_length(v_people, 1), 0) <> 2 then
    raise exception '投票要剛好兩個人';
  end if;

  select v.id into v_id from dating_map_votes v
  where v.target_date = p_target_date and v.status in ('open', 'decided')
  order by (v.status = 'open') desc, v.created_at desc
  limit 1;
  if v_id is not null then
    return public.dating_map_vote_json(v_id) || jsonb_build_object('existing', true);
  end if;

  select w1.guide_id, w1.title into v_both
  from public.dating_map_vote_wants(v_people[1]) w1
  join public.dating_map_vote_wants(v_people[2]) w2 on w2.guide_id = w1.guide_id
  order by greatest(w1.wanted_at, w2.wanted_at) desc
  limit 1;
  if v_both.guide_id is not null then
    return jsonb_build_object('ok', false, 'reason', 'both_want', 'guide_id', v_both.guide_id, 'title', v_both.title);
  end if;

  select * into v_a from public.dating_map_vote_wants(v_people[1]) limit 1;
  select * into v_b from public.dating_map_vote_wants(v_people[2]) limit 1;
  if v_a.guide_id is null then v_missing := v_missing || v_people[1]; end if;
  if v_b.guide_id is null then v_missing := v_missing || v_people[2]; end if;
  if cardinality(v_missing) > 0 then
    return jsonb_build_object('ok', false, 'reason', 'need_both', 'missing', to_jsonb(v_missing));
  end if;

  insert into dating_map_votes (target_date, option_a, option_b, a_by, b_by, created_by)
  values (p_target_date, v_a.guide_id, v_b.guide_id, v_people[1], v_people[2], v_by)
  returning id into v_id;
  return public.dating_map_vote_json(v_id) || jsonb_build_object('existing', false);
end;
$function$;

CREATE OR REPLACE FUNCTION public.dating_map_vote_wants(p_person text)
 RETURNS TABLE(guide_id bigint, title text, wanted_at timestamp with time zone, saved boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with mine as (
    select l.guide_id,
           max(greatest(coalesce(l.liked_at, '-infinity'), coalesce(l.saved_at, '-infinity'))) as wanted_at,
           bool_or(l.saved_at is not null) as saved
    from dating_map_outing_log l
    where trim(l.person) = trim(p_person)
      and greatest(coalesce(l.liked_at, '-infinity'), coalesce(l.saved_at, '-infinity')) >= now() - interval '30 days'
    group by l.guide_id
  )
  select m.guide_id, g.title, m.wanted_at, m.saved
  from mine m
  join dating_map_guides g on g.id = m.guide_id
  where not exists (
      select 1 from dating_map_outing_log p
      where p.guide_id = m.guide_id and p.picked_at is not null
        and p.target_date between current_date - 60 and current_date
    )
    and not exists (
      select 1 from dating_map_votes v
      where v.winner = m.guide_id and v.status = 'decided' and v.decided_at >= now() - interval '30 days'
    )
  order by m.saved desc, m.wanted_at desc, m.guide_id;
$function$;

create view public.dating_map_vitals_weekly with (security_invoker = true) as
 SELECT (date_trunc('week'::text, (created_at AT TIME ZONE 'Asia/Taipei'::text)))::date AS week,
    metric,
    device,
    (count(*))::integer AS n,
    percentile_cont((0.75)::double precision) WITHIN GROUP (ORDER BY value) AS p75,
    (count(*) FILTER (WHERE ((metric = 'adv_fresh_render'::text) AND (note = 'unchanged'::text))))::integer AS unchanged
   FROM dating_map_vitals
  GROUP BY ((date_trunc('week'::text, (created_at AT TIME ZONE 'Asia/Taipei'::text)))::date), metric, device;

create view public.dating_map_food_list_spots with (security_invoker = true) as
 SELECT id,
    name,
    address,
    city,
    area,
    lat,
    lng,
    cuisine,
    food_kinds,
    place_id,
    badges,
    list_keys,
    editions,
    dishes,
    rank,
    google_lists
   FROM dating_map_food_list_cache;

create view public.dating_map_guide_source_stats with (security_invoker = true) as
 SELECT domain,
    author,
    (count(*))::integer AS tried,
    (count(*) FILTER (WHERE (result = 'accepted'::text)))::integer AS accepted,
    round(((count(*) FILTER (WHERE (result = 'accepted'::text)))::numeric / (count(*))::numeric), 2) AS accept_rate,
    max(tried_on) AS last_tried,
    max(tried_on) FILTER (WHERE (result = 'accepted'::text)) AS last_accepted,
    (array_agg(reason ORDER BY tried_on DESC) FILTER (WHERE ((result = 'rejected'::text) AND (reason IS NOT NULL))))[1:3] AS recent_reject_reasons
   FROM dating_map_guide_articles
  GROUP BY domain, author;

create view public.dating_map_event_taste with (security_invoker = true) as
 SELECT kind,
    key,
    raw,
    weight,
    n
   FROM dating_map_event_taste_cache
  WHERE ((CURRENT_USER <> ALL (ARRAY['anon'::name, 'authenticated'::name])) OR ( SELECT dating_map_request_authorized() AS dating_map_request_authorized));

create view public.dating_map_threads_ideas with (security_invoker = true) as
 SELECT t.post_id,
    t.url,
    t.username,
    t.text,
    t.thread_text,
    t.like_count,
    t.reply_count,
    t.image_count,
    t.published_at,
    t.found_by,
    t.query,
    s.tried AS author_tried,
    s.accepted AS author_accepted
   FROM (dating_map_threads_posts t
     LEFT JOIN dating_map_guide_source_stats s ON (((s.domain = 'threads.com'::text) AND (s.author = t.username))))
  WHERE ((t.published_at > (now() - '45 days'::interval)) AND (NOT (EXISTS ( SELECT 1
           FROM dating_map_guide_articles a
          WHERE (a.url = t.url)))))
  ORDER BY t.like_count DESC;

create view public.dating_map_guide_features with (security_invoker = true) as
 WITH stop_places AS (
         SELECT s.guide_id,
            p.category,
            p.is_indoor,
            s.cost,
                CASE
                    WHEN ((p.lat IS NOT NULL) AND (p.lng IS NOT NULL)) THEN (((6371 * 2))::double precision * asin(sqrt((power(sin((radians((p.lat - (25.0936)::double precision)) / (2)::double precision)), (2)::double precision) + ((cos(radians((25.0936)::double precision)) * cos(radians(p.lat))) * power(sin((radians((p.lng - (121.5262)::double precision)) / (2)::double precision)), (2)::double precision))))))
                    ELSE NULL::double precision
                END AS km
           FROM (dating_map_guide_stops s
             LEFT JOIN dating_map_places p ON ((p.id = s.place_id)))
        ), guide_stats AS (
         SELECT sp.guide_id,
            count(*) AS n_stops,
            count(sp.category) AS n_cat,
            count(sp.is_indoor) AS n_ind,
            count(*) FILTER (WHERE sp.is_indoor) AS n_in,
            count(*) FILTER (WHERE (sp.category = ANY (ARRAY['museum'::text, 'cafe'::text, 'scenery'::text, 'walk'::text, 'stay'::text]))) AS n_quiet,
            count(*) FILTER (WHERE (sp.category = ANY (ARRAY['food'::text, 'shop'::text, 'diy'::text]))) AS n_lively,
            COALESCE(bool_or((sp.category = ANY (ARRAY['stay'::text, 'diy'::text]))), false) AS has_paid_cat,
            COALESCE(bool_or(((COALESCE(TRIM(BOTH FROM sp.cost), ''::text) <> ''::text) AND (POSITION(('免費'::text) IN (sp.cost)) = 0))), false) AS has_cost,
            max(sp.km) AS max_km
           FROM stop_places sp
          GROUP BY sp.guide_id
        )
 SELECT DISTINCT sp.guide_id,
    sp.category AS key,
    (1)::numeric AS val
   FROM stop_places sp
  WHERE (sp.category IS NOT NULL)
UNION ALL
 SELECT DISTINCT g.id AS guide_id,
    sc.sc AS key,
    (1)::numeric AS val
   FROM (dating_map_guides g
     CROSS JOIN LATERAL unnest(COALESCE(g.scenes, '{}'::text[])) sc(sc))
  WHERE (sc.sc = ANY (ARRAY['mountain'::text, 'sea'::text, 'city'::text]))
UNION ALL
 SELECT gs.guide_id,
    'indoor'::text AS key,
        CASE
            WHEN ((gs.n_in * 2) >= gs.n_ind) THEN (1)::numeric
            ELSE (- (1)::numeric)
        END AS val
   FROM guide_stats gs
  WHERE (gs.n_ind > 0)
UNION ALL
 SELECT gs.guide_id,
    'cheap'::text AS key,
        CASE
            WHEN (gs.has_paid_cat OR gs.has_cost) THEN (- (1)::numeric)
            ELSE (1)::numeric
        END AS val
   FROM guide_stats gs
  WHERE (gs.n_stops > 0)
UNION ALL
 SELECT gs.guide_id,
    'near'::text AS key,
        CASE
            WHEN (gs.max_km < (15)::double precision) THEN (1)::numeric
            ELSE (- (1)::numeric)
        END AS val
   FROM guide_stats gs
  WHERE ((gs.max_km IS NOT NULL) AND ((gs.max_km < (15)::double precision) OR (gs.max_km > (30)::double precision)))
UNION ALL
 SELECT gs.guide_id,
    'quiet'::text AS key,
    round((((gs.n_quiet - gs.n_lively))::numeric / (gs.n_cat)::numeric), 2) AS val
   FROM guide_stats gs
  WHERE ((gs.n_cat > 0) AND (gs.n_quiet <> gs.n_lively));

create view public.dating_map_outing_went with (security_invoker = true) as
 WITH fb AS (
         SELECT l.person,
            l.guide_id,
            l.target_date,
            min(l.feedback_at) AS at
           FROM dating_map_outing_log l
          WHERE (l.feedback = ANY (ARRAY['loved'::text, 'ok'::text, 'meh'::text]))
          GROUP BY l.person, l.guide_id, l.target_date
        ), done AS (
         SELECT l.person,
            l.guide_id,
            l.target_date,
            min(COALESCE(p.updated_at, (l.target_date)::timestamp with time zone)) AS at
           FROM ((dating_map_outing_log l
             JOIN dating_map_guide_stops s ON ((s.guide_id = l.guide_id)))
             JOIN dating_map_places p ON ((p.id = s.place_id)))
          WHERE ((p.status = 'done'::text) AND (((p.visit_date IS NOT NULL) AND ((p.visit_date >= (l.target_date - 1)) AND (p.visit_date <= (l.target_date + 1)))) OR ((p.visit_date IS NULL) AND ((((p.updated_at AT TIME ZONE 'Asia/Taipei'::text))::date >= l.target_date) AND (((p.updated_at AT TIME ZONE 'Asia/Taipei'::text))::date <= (l.target_date + 3))))) AND (NOT (EXISTS ( SELECT 1
                   FROM dating_map_outing_log x
                  WHERE ((x.person = l.person) AND (x.guide_id = l.guide_id) AND (x.target_date = l.target_date) AND (x.feedback = 'skipped'::text))))))
          GROUP BY l.person, l.guide_id, l.target_date
        )
 SELECT COALESCE(fb.person, done.person) AS person,
    COALESCE(fb.guide_id, done.guide_id) AS guide_id,
    COALESCE(fb.target_date, done.target_date) AS target_date,
    COALESCE(fb.at, done.at) AS went_at,
        CASE
            WHEN (fb.person IS NOT NULL) THEN 'feedback'::text
            ELSE 'done'::text
        END AS how
   FROM (fb
     FULL JOIN done ON (((done.person = fb.person) AND (done.guide_id = fb.guide_id) AND (done.target_date = fb.target_date))));

create view public.dating_map_outing_saved with (security_invoker = true) as
 SELECT DISTINCT ON (l.person, l.guide_id) l.person,
    l.guide_id,
    g.title,
    l.saved_at
   FROM (dating_map_outing_log l
     JOIN dating_map_guides g ON ((g.id = l.guide_id)))
  WHERE ((l.saved_at IS NOT NULL) AND ((CURRENT_USER <> ALL (ARRAY['anon'::name, 'authenticated'::name])) OR ( SELECT dating_map_request_authorized() AS dating_map_request_authorized)))
  ORDER BY l.person, l.guide_id, l.saved_at DESC;

create view public.dating_map_outing_accuracy with (security_invoker = true) as
 WITH recs AS (
         SELECT l.person,
            l.guide_id,
            l.target_date,
            bool_or((l.kind = 'weekly'::text)) AS weekly,
            bool_or((EXISTS ( SELECT 1
                   FROM dating_map_outing_log r
                  WHERE (r.replaced_log_id = l.id)))) AS swapped,
            bool_or((l.picked_at IS NOT NULL)) AS picked,
            bool_or((l.kind = 'daily'::text)) AS daily,
            bool_or((l.liked_at IS NOT NULL)) AS liked,
            bool_or((l.saved_at IS NOT NULL)) AS saved,
            max(
                CASE l.feedback
                    WHEN 'loved'::text THEN 4
                    WHEN 'ok'::text THEN 3
                    WHEN 'meh'::text THEN 2
                    WHEN 'skipped'::text THEN 1
                    ELSE 0
                END) AS fb
           FROM dating_map_outing_log l
          GROUP BY l.person, l.guide_id, l.target_date
        ), joined AS (
         SELECT r.person,
            r.guide_id,
            r.target_date,
            r.weekly,
            r.swapped,
            r.picked,
            r.daily,
            r.liked,
            r.saved,
            r.fb,
            (date_trunc('week'::text, (r.target_date)::timestamp with time zone))::date AS week_start,
            (EXISTS ( SELECT 1
                   FROM dating_map_outing_went w
                  WHERE ((w.person = r.person) AND (w.guide_id = r.guide_id) AND (w.target_date = r.target_date)))) AS went
           FROM recs r
        )
 SELECT week_start,
    (count(*))::integer AS recommended,
    (count(*) FILTER (WHERE weekly))::integer AS weekly,
    (count(*) FILTER (WHERE swapped))::integer AS swapped,
    (count(*) FILTER (WHERE picked))::integer AS picked,
    (count(*) FILTER (WHERE went))::integer AS went,
    (count(*) FILTER (WHERE (fb = 4)))::integer AS loved,
    (count(*) FILTER (WHERE (fb = 3)))::integer AS ok,
    (count(*) FILTER (WHERE (fb = 2)))::integer AS meh,
    (count(*) FILTER (WHERE (fb = 1)))::integer AS skipped,
    round(((count(*) FILTER (WHERE picked))::numeric / (count(*))::numeric), 2) AS pick_rate,
    round(((count(*) FILTER (WHERE went))::numeric / (count(*))::numeric), 2) AS went_rate,
    round(((count(*) FILTER (WHERE (fb = ANY (ARRAY[3, 4]))))::numeric / (NULLIF(count(*) FILTER (WHERE (fb = ANY (ARRAY[2, 3, 4]))), 0))::numeric), 2) AS like_rate,
    (count(*) FILTER (WHERE daily))::integer AS daily,
    (count(*) FILTER (WHERE liked))::integer AS hearted,
    (count(*) FILTER (WHERE saved))::integer AS saved
   FROM joined
  WHERE ((CURRENT_USER <> ALL (ARRAY['anon'::name, 'authenticated'::name])) OR ( SELECT dating_map_request_authorized() AS dating_map_request_authorized))
  GROUP BY week_start
  ORDER BY week_start DESC;

create view public.dating_map_taste_signals with (security_invoker = true) as
 WITH axis_keys(axis, key) AS (
         VALUES ('mountain_city'::text,'mountain'::text), ('mountain_city'::text,'city'::text), ('indoor_outdoor'::text,'indoor'::text), ('quiet_lively'::text,'quiet'::text), ('eat_stroll'::text,'food'::text), ('eat_stroll'::text,'cafe'::text), ('eat_stroll'::text,'shop'::text), ('eat_stroll'::text,'walk'::text), ('eat_stroll'::text,'museum'::text), ('near_far'::text,'near'::text), ('free_paid'::text,'cheap'::text)
        ), gf AS (
         SELECT dating_map_guide_features.guide_id,
            dating_map_guide_features.key,
            dating_map_guide_features.val
           FROM dating_map_guide_features
        ), catalog_mean AS (
         SELECT gf.key,
            (sum(gf.val) / (NULLIF(( SELECT count(DISTINCT gf_1.guide_id) AS count
                   FROM gf gf_1), 0))::numeric) AS mean_val
           FROM gf
          GROUP BY gf.key
        ), place_features AS (
         SELECT p.id AS place_id,
            p.category AS key,
            (1)::numeric AS val
           FROM dating_map_places p
          WHERE (p.category IS NOT NULL)
        UNION ALL
         SELECT p.id,
            'indoor'::text,
                CASE
                    WHEN p.is_indoor THEN (1)::numeric
                    ELSE (- (1)::numeric)
                END AS "case"
           FROM dating_map_places p
          WHERE (p.is_indoor IS NOT NULL)
        UNION ALL
         SELECT p.id,
            'quiet'::text,
                CASE
                    WHEN (p.category = ANY (ARRAY['museum'::text, 'cafe'::text, 'scenery'::text, 'walk'::text, 'stay'::text])) THEN (1)::numeric
                    ELSE (- (1)::numeric)
                END AS "case"
           FROM dating_map_places p
          WHERE (p.category = ANY (ARRAY['museum'::text, 'cafe'::text, 'scenery'::text, 'walk'::text, 'stay'::text, 'food'::text, 'shop'::text, 'diy'::text]))
        UNION ALL
         SELECT p.id,
            'near'::text,
                CASE
                    WHEN (d.km < (15)::double precision) THEN (1)::numeric
                    ELSE (- (1)::numeric)
                END AS "case"
           FROM (dating_map_places p
             CROSS JOIN LATERAL ( SELECT (((6371 * 2))::double precision * asin(sqrt((power(sin((radians((p.lat - (25.0936)::double precision)) / (2)::double precision)), (2)::double precision) + ((cos(radians((25.0936)::double precision)) * cos(radians(p.lat))) * power(sin((radians((p.lng - (121.5262)::double precision)) / (2)::double precision)), (2)::double precision)))))) AS km) d)
          WHERE ((p.lat IS NOT NULL) AND (p.lng IS NOT NULL) AND ((d.km < (15)::double precision) OR (d.km > (30)::double precision)))
        ), vote_feats AS (
         SELECT v.id,
            v.person,
            v.axis,
            v.created_at,
            f.key,
            f.val AS w_val,
            (0)::numeric AS l_val
           FROM (dating_map_taste_votes v
             JOIN gf f ON ((f.guide_id = v.winner_guide_id)))
        UNION ALL
         SELECT v.id,
            v.person,
            v.axis,
            v.created_at,
            f.key,
            (0)::numeric AS "numeric",
            f.val
           FROM (dating_map_taste_votes v
             JOIN gf f ON ((f.guide_id = v.loser_guide_id)))
        ), vote_signals AS (
         SELECT vf.person,
            'vote'::text AS src,
            ('v'::text || vf.id) AS event_id,
            vf.created_at AS at,
            vf.key,
            ((sum(vf.w_val) - sum(vf.l_val)) *
                CASE
                    WHEN (EXISTS ( SELECT 1
                       FROM axis_keys ak
                      WHERE ((ak.axis = vf.axis) AND (ak.key = vf.key)))) THEN (1)::numeric
                    ELSE 0.3
                END) AS delta,
            NULL::date AS ctx_date,
            NULL::text AS weather
           FROM vote_feats vf
          GROUP BY vf.id, vf.person, vf.axis, vf.created_at, vf.key
        ), like_signals AS (
         SELECT TRIM(BOTH FROM who.who) AS person,
            'like'::text AS src,
            ('l'::text || p.id) AS event_id,
            COALESCE(p.updated_at, p.created_at) AS at,
            pf.key,
            (pf.val *
                CASE
                    WHEN (p.status = ANY (ARRAY['proposed'::text, 'confirmed'::text])) THEN 0.8
                    ELSE 0.5
                END) AS delta,
            NULL::date AS ctx_date,
            NULL::text AS weather
           FROM ((dating_map_places p
             CROSS JOIN LATERAL unnest(COALESCE(p.liked_by, '{}'::text[])) who(who))
             JOIN place_features pf ON ((pf.place_id = p.id)))
          WHERE (((char_length(TRIM(BOTH FROM COALESCE(who.who, ''::text))) >= 1) AND (char_length(TRIM(BOTH FROM COALESCE(who.who, ''::text))) <= 40)) AND (TRIM(BOTH FROM who.who) IS DISTINCT FROM TRIM(BOTH FROM p.proposed_by)))
        ), proposal_signals AS (
         SELECT TRIM(BOTH FROM p.proposed_by) AS person,
            'proposal'::text AS src,
            ('pp'::text || p.id) AS event_id,
            p.created_at AS at,
            pf.key,
            (pf.val * 0.7) AS delta,
            NULL::date AS ctx_date,
            NULL::text AS weather
           FROM (dating_map_places p
             JOIN place_features pf ON ((pf.place_id = p.id)))
          WHERE ((char_length(TRIM(BOTH FROM COALESCE(p.proposed_by, ''::text))) >= 1) AND (char_length(TRIM(BOTH FROM COALESCE(p.proposed_by, ''::text))) <= 40))
        UNION ALL
         SELECT TRIM(BOTH FROM g.proposed_by) AS btrim,
            'proposal'::text,
            ('gp'::text || g.id),
            g.created_at,
            f.key,
            (f.val * 0.7),
            NULL::date AS date,
            NULL::text AS text
           FROM (dating_map_guides g
             JOIN gf f ON ((f.guide_id = g.id)))
          WHERE ((char_length(TRIM(BOTH FROM COALESCE(g.proposed_by, ''::text))) >= 1) AND (char_length(TRIM(BOTH FROM COALESCE(g.proposed_by, ''::text))) <= 40))
        ), feedback_events AS (
         SELECT DISTINCT ON (l.guide_id,
                CASE
                    WHEN (l.feedback_at IS NOT NULL) THEN (l.feedback_at)::text
                    ELSE (l.id)::text
                END, COALESCE(l.feedback_by, ''::text)) l.id,
            TRIM(BOTH FROM l.feedback_by) AS person,
            l.guide_id,
            l.target_date,
            l.weather,
            COALESCE(l.feedback_at, l.created_at) AS at,
                CASE l.feedback
                    WHEN 'loved'::text THEN (2)::numeric
                    WHEN 'ok'::text THEN (1)::numeric
                    ELSE (- (1)::numeric)
                END AS rating
           FROM dating_map_outing_log l
          WHERE ((l.feedback = ANY (ARRAY['loved'::text, 'ok'::text, 'meh'::text])) AND ((char_length(TRIM(BOTH FROM COALESCE(l.feedback_by, ''::text))) >= 1) AND (char_length(TRIM(BOTH FROM COALESCE(l.feedback_by, ''::text))) <= 40)))
          ORDER BY l.guide_id,
                CASE
                    WHEN (l.feedback_at IS NOT NULL) THEN (l.feedback_at)::text
                    ELSE (l.id)::text
                END, COALESCE(l.feedback_by, ''::text), l.id
        ), feedback_signals AS (
         SELECT fe.person,
            'feedback'::text AS src,
            ('f'::text || fe.id) AS event_id,
            fe.at,
            f.key,
            (f.val * fe.rating) AS delta,
            fe.target_date AS ctx_date,
            fe.weather
           FROM (feedback_events fe
             JOIN gf f ON ((f.guide_id = fe.guide_id)))
        ), pick_events AS (
         SELECT DISTINCT ON ((TRIM(BOTH FROM l.picked_by)), l.guide_id, l.target_date) l.id,
            TRIM(BOTH FROM l.picked_by) AS person,
            l.guide_id,
            l.target_date,
            l.weather,
            l.picked_at AS at
           FROM dating_map_outing_log l
          WHERE ((l.picked_at IS NOT NULL) AND ((char_length(TRIM(BOTH FROM COALESCE(l.picked_by, ''::text))) >= 1) AND (char_length(TRIM(BOTH FROM COALESCE(l.picked_by, ''::text))) <= 40)))
          ORDER BY (TRIM(BOTH FROM l.picked_by)), l.guide_id, l.target_date, l.picked_at, l.id
        ), pick_signals AS (
         SELECT pe.person,
            'pick'::text AS src,
            ('p'::text || pe.id) AS event_id,
            pe.at,
            f.key,
            f.val AS delta,
            pe.target_date AS ctx_date,
            pe.weather
           FROM (pick_events pe
             JOIN gf f ON ((f.guide_id = pe.guide_id)))
        ), went_signals AS (
         SELECT TRIM(BOTH FROM w.person) AS person,
            'went'::text AS src,
            ((('w'::text || w.guide_id) || ':'::text) || w.target_date) AS event_id,
            w.went_at AS at,
            f.key,
            (f.val * 0.5) AS delta,
            w.target_date AS ctx_date,
            ( SELECT l.weather
                   FROM dating_map_outing_log l
                  WHERE ((l.person = w.person) AND (l.guide_id = w.guide_id) AND (l.target_date = w.target_date) AND (l.weather IS NOT NULL))
                  ORDER BY l.created_at DESC
                 LIMIT 1) AS weather
           FROM (dating_map_outing_went w
             JOIN gf f ON ((f.guide_id = w.guide_id)))
          WHERE (w.went_at IS NOT NULL)
        ), react_events AS (
         SELECT DISTINCT ON (l.person, l.guide_id, l.target_date) l.id,
            TRIM(BOTH FROM l.person) AS person,
            l.guide_id,
            l.target_date,
            l.weather,
            LEAST(l.liked_at, l.saved_at) AS at,
                CASE
                    WHEN (l.saved_at IS NOT NULL) THEN (1)::numeric
                    ELSE 0.7
                END AS w
           FROM ( SELECT l0.person,
                    l0.guide_id,
                    l0.target_date,
                    min(l0.id) AS id,
                    max(l0.weather) AS weather,
                    min(l0.liked_at) AS liked_at,
                    min(l0.saved_at) AS saved_at
                   FROM dating_map_outing_log l0
                  WHERE ((l0.liked_at IS NOT NULL) OR (l0.saved_at IS NOT NULL))
                  GROUP BY l0.person, l0.guide_id, l0.target_date) l
          ORDER BY l.person, l.guide_id, l.target_date
        ), react_signals AS (
         SELECT re.person,
            'react'::text AS src,
            ('r'::text || re.id) AS event_id,
            COALESCE(re.at, now()) AS at,
            f.key,
            (f.val * re.w) AS delta,
            re.target_date AS ctx_date,
            re.weather
           FROM (react_events re
             JOIN gf f ON ((f.guide_id = re.guide_id)))
        ), swap_signals AS (
         SELECT TRIM(BOTH FROM l.person) AS person,
            'swap'::text AS src,
            ('s'::text || l.id) AS event_id,
            r.created_at AS at,
            f.key,
            ((- 0.5) * (f.val - COALESCE(cm.mean_val, (0)::numeric))) AS delta,
            l.target_date AS ctx_date,
            l.weather
           FROM (((dating_map_outing_log l
             JOIN LATERAL ( SELECT min(r0.created_at) AS created_at
                   FROM dating_map_outing_log r0
                  WHERE (r0.replaced_log_id = l.id)) r ON ((r.created_at IS NOT NULL)))
             JOIN gf f ON ((f.guide_id = l.guide_id)))
             LEFT JOIN catalog_mean cm ON ((cm.key = f.key)))
          WHERE ((l.picked_at IS NULL) AND (l.liked_at IS NULL) AND (l.saved_at IS NULL) AND (NOT (EXISTS ( SELECT 1
                   FROM dating_map_outing_went w
                  WHERE ((w.person = l.person) AND (w.guide_id = l.guide_id) AND (w.target_date = l.target_date))))))
        ), emoji_signals AS (
         SELECT TRIM(BOTH FROM e.key) AS person,
            'emoji'::text AS src,
            ('e'::text || p.id) AS event_id,
            COALESCE(p.updated_at, p.created_at) AS at,
            pf.key,
            (pf.val *
                CASE e.value
                    WHEN 'fire'::text THEN 1.2
                    ELSE (- (1)::numeric)
                END) AS delta,
            NULL::date AS ctx_date,
            NULL::text AS weather
           FROM ((dating_map_places p
             CROSS JOIN LATERAL jsonb_each_text(p.reactions) e(key, value))
             JOIN place_features pf ON ((pf.place_id = p.id)))
          WHERE (e.value = ANY (ARRAY['fire'::text, 'nope'::text]))
        UNION ALL
         SELECT TRIM(BOTH FROM e.key) AS btrim,
            'emoji'::text AS text,
            ('e'::text || p.id),
            COALESCE(p.updated_at, p.created_at) AS "coalesce",
            'cheap'::text AS text,
            0.8 AS "numeric",
            NULL::date AS date,
            NULL::text AS text
           FROM (dating_map_places p
             CROSS JOIN LATERAL jsonb_each_text(p.reactions) e(key, value))
          WHERE (e.value = 'pricey'::text)
        )
 SELECT person,
    src,
    event_id,
    at,
    key,
    round(delta, 4) AS delta,
    ctx_date,
    weather
   FROM ( SELECT vote_signals.person,
            vote_signals.src,
            vote_signals.event_id,
            vote_signals.at,
            vote_signals.key,
            vote_signals.delta,
            vote_signals.ctx_date,
            vote_signals.weather
           FROM vote_signals
        UNION ALL
         SELECT like_signals.person,
            like_signals.src,
            like_signals.event_id,
            like_signals.at,
            like_signals.key,
            like_signals.delta,
            like_signals.ctx_date,
            like_signals.weather
           FROM like_signals
        UNION ALL
         SELECT proposal_signals.person,
            proposal_signals.src,
            proposal_signals.event_id,
            proposal_signals.at,
            proposal_signals.key,
            proposal_signals.delta,
            proposal_signals.ctx_date,
            proposal_signals.weather
           FROM proposal_signals
        UNION ALL
         SELECT feedback_signals.person,
            feedback_signals.src,
            feedback_signals.event_id,
            feedback_signals.at,
            feedback_signals.key,
            feedback_signals.delta,
            feedback_signals.ctx_date,
            feedback_signals.weather
           FROM feedback_signals
        UNION ALL
         SELECT pick_signals.person,
            pick_signals.src,
            pick_signals.event_id,
            pick_signals.at,
            pick_signals.key,
            pick_signals.delta,
            pick_signals.ctx_date,
            pick_signals.weather
           FROM pick_signals
        UNION ALL
         SELECT went_signals.person,
            went_signals.src,
            went_signals.event_id,
            went_signals.at,
            went_signals.key,
            went_signals.delta,
            went_signals.ctx_date,
            went_signals.weather
           FROM went_signals
        UNION ALL
         SELECT react_signals.person,
            react_signals.src,
            react_signals.event_id,
            react_signals.at,
            react_signals.key,
            react_signals.delta,
            react_signals.ctx_date,
            react_signals.weather
           FROM react_signals
        UNION ALL
         SELECT swap_signals.person,
            swap_signals.src,
            swap_signals.event_id,
            swap_signals.at,
            swap_signals.key,
            swap_signals.delta,
            swap_signals.ctx_date,
            swap_signals.weather
           FROM swap_signals
        UNION ALL
         SELECT emoji_signals.person,
            emoji_signals.src,
            emoji_signals.event_id,
            emoji_signals.at,
            emoji_signals.key,
            emoji_signals.delta,
            emoji_signals.ctx_date,
            emoji_signals.weather
           FROM emoji_signals) s
  WHERE ((key IS NOT NULL) AND (delta <> (0)::numeric) AND ((char_length(COALESCE(person, ''::text)) >= 1) AND (char_length(COALESCE(person, ''::text)) <= 40)) AND ((CURRENT_USER <> ALL (ARRAY['anon'::name, 'authenticated'::name])) OR ( SELECT dating_map_request_authorized() AS dating_map_request_authorized)));

create view public.dating_map_guide_blocked_domains with (security_invoker = true) as
 SELECT domain,
    (count(*))::integer AS failed,
    max(tried_on) AS last_failed
   FROM dating_map_guide_articles
  WHERE (tried_on >= (CURRENT_DATE - 30))
  GROUP BY domain
 HAVING ((count(*) >= 2) AND bool_and((COALESCE(reason, ''::text) ~ '^(打不開|連不上)'::text)));

create view public.dating_map_feast_taste with (security_invoker = true) as
 WITH per_person AS (
         SELECT dating_map_feast_reactions.person,
            count(*) AS n
           FROM dating_map_feast_reactions
          GROUP BY dating_map_feast_reactions.person
        ), per_kind AS (
         SELECT r.person,
            k.kind,
            (count(*))::integer AS events,
            (sum(
                CASE r.reaction
                    WHEN 'good'::text THEN 2
                    WHEN 'want'::text THEN 1
                    WHEN 'nope'::text THEN '-1'::integer
                    ELSE 0
                END))::numeric AS raw
           FROM (dating_map_feast_reactions r
             CROSS JOIN LATERAL unnest(r.kinds) k(kind))
          GROUP BY r.person, k.kind
        )
 SELECT pk.person,
    pk.kind,
    pk.events,
    (round((pk.raw / (abs(pk.raw) + (3)::numeric)), 3))::double precision AS weight,
    (round(LEAST((1)::numeric, ((pp.n)::numeric / 6.0)), 3))::double precision AS confidence
   FROM (per_kind pk
     JOIN per_person pp ON ((pp.person = pk.person)));

create view public.dating_map_saved_matches with (security_invoker = true) as
 WITH own AS (
         SELECT g.id,
            g.lat,
            g.lng,
            g.food_kinds,
            regexp_replace(lower(g.name), '[[:space:]（）()【】「」『』・\-｜|,，.。、/&＆]'::text, ''::text, 'g'::text) AS nm
           FROM dating_map_google_saved g
          WHERE (((g.lat >= (21.8)::double precision) AND (g.lat <= (26.5)::double precision)) AND ((g.lng >= (118)::double precision) AND (g.lng <= (122.2)::double precision)) AND (EXISTS ( SELECT 1
                   FROM unnest(g.list_names) l(name)
                  WHERE (l.name !~ '500碗|500盤|500甜|米其林|必比登|黃仁勳'::text))))
        ), cand AS (
         SELECT 'place'::text AS kind,
            (p.id)::text AS ref,
            p.lat,
            p.lng,
            regexp_replace(lower(p.name), '[[:space:]（）()【】「」『』・\-｜|,，.。、/&＆]'::text, ''::text, 'g'::text) AS nm
           FROM dating_map_places p
          WHERE ((p.lat IS NOT NULL) AND (p.lng IS NOT NULL))
        UNION ALL
         SELECT 'feast'::text,
            ('g:'::text || f.google_place_id),
            f.lat,
            f.lng,
            regexp_replace(lower(f.name), '[[:space:]（）()【】「」『』・\-｜|,，.。、/&＆]'::text, ''::text, 'g'::text) AS regexp_replace
           FROM dating_map_feast_shops f
        UNION ALL
         SELECT 'feast'::text,
            ('m:'::text || (s.id)::text),
            s.lat,
            s.lng,
            regexp_replace(lower(s.name), '[[:space:]（）()【】「」『』・\-｜|,，.。、/&＆]'::text, ''::text, 'g'::text) AS regexp_replace
           FROM dating_map_food_shops s
          WHERE (((s.lat >= (24.6)::double precision) AND (s.lat <= (25.35)::double precision)) AND ((s.lng >= (121.2)::double precision) AND (s.lng <= (122.05)::double precision)))
        )
 SELECT DISTINCT c.kind,
    c.ref
   FROM (cand c
     JOIN own o ON (((abs((o.lat - c.lat)) < (0.0014)::double precision) AND (abs((o.lng - c.lng)) < (0.0015)::double precision))))
  WHERE ((c.nm <> ''::text) AND (o.nm <> ''::text) AND ((POSITION(("left"(c.nm, 4)) IN (o.nm)) > 0) OR (POSITION(("left"(o.nm, 4)) IN (c.nm)) > 0)));

create view public.dating_map_saved_food_kinds with (security_invoker = true) as
 WITH own AS (
         SELECT g.id,
            g.lat,
            g.lng,
            g.food_kinds,
            regexp_replace(lower(g.name), '[[:space:]（）()【】「」『』・\-｜|,，.。、/&＆]'::text, ''::text, 'g'::text) AS nm
           FROM dating_map_google_saved g
          WHERE (((g.lat >= (21.8)::double precision) AND (g.lat <= (26.5)::double precision)) AND ((g.lng >= (118)::double precision) AND (g.lng <= (122.2)::double precision)) AND (EXISTS ( SELECT 1
                   FROM unnest(g.list_names) l(name)
                  WHERE (l.name !~ '500碗|500盤|500甜|米其林|必比登|黃仁勳'::text))))
        )
 SELECT k.kind,
    (count(*))::integer AS n
   FROM (own o
     CROSS JOIN LATERAL unnest(o.food_kinds) k(kind))
  WHERE (k.kind <> 'any_food'::text)
  GROUP BY k.kind;

CREATE TRIGGER dating_map_places_fill_attrs BEFORE INSERT OR UPDATE ON public.dating_map_places FOR EACH ROW EXECUTE FUNCTION dating_map_places_fill_attrs();

CREATE TRIGGER dating_map_places_clear_area BEFORE UPDATE ON public.dating_map_places FOR EACH ROW EXECUTE FUNCTION dating_map_places_clear_area();

CREATE TRIGGER dating_map_places_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_places FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_categories_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_categories FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_achievements_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_achievements FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_achievement_places_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_achievement_places FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_docs_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_docs FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_guides_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_guides FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_guide_stops_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_guide_stops FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_ledger_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_ledger FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_ledger_categories_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_ledger_categories FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_ledger_log AFTER DELETE OR UPDATE ON public.dating_map_ledger FOR EACH ROW EXECUTE FUNCTION dating_map_ledger_log();

CREATE TRIGGER dating_map_ledger_balances_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_ledger_balances FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_personal_spend_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_personal_spend FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_bank_tx_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_bank_tx FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_bank_balances_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_bank_balances FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_county_stamps_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_county_stamps FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_place_stories_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_place_stories FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_guide_stories_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_guide_stories FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_night_checks_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_night_checks FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_votes_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_votes FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_rain_swaps_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_rain_swaps FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_rain_keeps_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_rain_keeps FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

CREATE TRIGGER dating_map_outing_log_visit AFTER UPDATE OF feedback ON public.dating_map_outing_log FOR EACH ROW EXECUTE FUNCTION dating_map_outing_log_visit_trigger();

CREATE CONSTRAINT TRIGGER dating_map_food_dirty_run AFTER INSERT ON public.dating_map_food_dirty DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION dating_map_food_dirty_run();

CREATE TRIGGER dating_map_food_shops_relink AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_food_shops FOR EACH STATEMENT EXECUTE FUNCTION dating_map_food_mark_dirty();

CREATE TRIGGER dating_map_food_awards_relink AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_food_awards FOR EACH STATEMENT EXECUTE FUNCTION dating_map_food_mark_dirty();

CREATE TRIGGER dating_map_google_saved_relink AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_google_saved FOR EACH STATEMENT EXECUTE FUNCTION dating_map_food_mark_dirty();

CREATE TRIGGER dating_map_places_food_relink AFTER INSERT OR DELETE OR UPDATE OF name, lat, lng, category ON public.dating_map_places FOR EACH STATEMENT EXECUTE FUNCTION dating_map_food_mark_dirty();

CREATE TRIGGER dating_map_event_signals_taste_refresh AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_event_signals FOR EACH STATEMENT EXECUTE FUNCTION dating_map_event_taste_touch();

CREATE TRIGGER dating_map_photos_touch_sync AFTER INSERT OR DELETE OR UPDATE ON public.dating_map_photos FOR EACH STATEMENT EXECUTE FUNCTION dating_map_touch_sync();

alter table public.dating_map_place_stories add constraint dating_map_place_stories_sources_check CHECK (dating_map_story_sources_ok(sources));

alter table public.dating_map_guide_stories add constraint dating_map_guide_stories_sources_check CHECK (dating_map_story_sources_ok(sources));

alter table public.dating_map_feast_shops add constraint dating_map_feast_shops_sources_check CHECK (dating_map_feast_sources_ok(sources));

create view public.dating_map_taste_person with (security_invoker = true) as
 WITH keys(key, kind) AS (
         VALUES ('food'::text,'category'::text), ('cafe'::text,'category'::text), ('shop'::text,'category'::text), ('walk'::text,'category'::text), ('museum'::text,'category'::text), ('diy'::text,'category'::text), ('scenery'::text,'category'::text), ('stay'::text,'category'::text), ('quest'::text,'category'::text), ('mountain'::text,'scene'::text), ('sea'::text,'scene'::text), ('city'::text,'scene'::text), ('indoor'::text,'axis'::text), ('cheap'::text,'axis'::text), ('near'::text,'axis'::text), ('quiet'::text,'axis'::text)
        ), signals AS (
         SELECT s.person,
            s.src,
            s.event_id,
            s.at,
            s.key,
            s.delta,
            s.ctx_date,
            s.weather,
            (s.delta * power(0.5, ((EXTRACT(epoch FROM (now() - s.at)) / 86400.0) / 75.0))) AS decayed
           FROM dating_map_taste_signals s
        ), by_src AS (
         SELECT signals.person,
            signals.key,
            signals.src,
            sum(signals.decayed) AS raw_s,
            COALESCE(sum(signals.delta) FILTER (WHERE (signals.at >= (now() - '30 days'::interval))), (0)::numeric) AS recent_s,
            count(*) FILTER (WHERE (signals.delta > (0)::numeric)) AS pos_n,
            count(*) FILTER (WHERE (signals.delta < (0)::numeric)) AS neg_n,
            max(signals.at) AS last_at
           FROM signals
          GROUP BY signals.person, signals.key, signals.src
        ), agg AS (
         SELECT by_src.person,
            by_src.key,
            sum(by_src.raw_s) AS raw,
            sum(by_src.recent_s) AS recent,
            (sum((by_src.pos_n + by_src.neg_n)))::integer AS evidence_n,
            jsonb_object_agg(by_src.src, jsonb_build_array(by_src.pos_n, by_src.neg_n)) AS evidence,
            max(by_src.last_at) AS last_at
           FROM by_src
          GROUP BY by_src.person, by_src.key
        ), person_src AS (
         SELECT signals.person,
            signals.src,
            count(DISTINCT signals.event_id) AS n
           FROM signals
          GROUP BY signals.person, signals.src
        ), persons AS (
         SELECT person_src.person,
            (sum(person_src.n))::integer AS person_events,
            jsonb_object_agg(person_src.src, person_src.n) AS person_sources
           FROM person_src
          GROUP BY person_src.person
        )
 SELECT p.person,
    k.key,
    k.kind,
    round(COALESCE(a.raw, (0)::numeric), 3) AS raw,
    round((COALESCE(a.raw, (0)::numeric) / (abs(COALESCE(a.raw, (0)::numeric)) + (3)::numeric)), 3) AS weight,
    round(COALESCE(a.recent, (0)::numeric), 3) AS recent,
    COALESCE(a.evidence_n, 0) AS evidence_n,
    COALESCE(a.evidence, '{}'::jsonb) AS evidence,
    a.last_at,
    p.person_events,
    p.person_sources,
    round(LEAST((1)::numeric, ((p.person_events)::numeric / 12.0)), 2) AS confidence
   FROM ((persons p
     CROSS JOIN keys k)
     LEFT JOIN agg a ON (((a.person = p.person) AND (a.key = k.key))))
  WHERE ((CURRENT_USER <> ALL (ARRAY['anon'::name, 'authenticated'::name])) OR ( SELECT dating_map_request_authorized() AS dating_map_request_authorized));

create view public.dating_map_taste with (security_invoker = true) as
 WITH keys(key, kind) AS (
         VALUES ('food'::text,'category'::text), ('cafe'::text,'category'::text), ('shop'::text,'category'::text), ('walk'::text,'category'::text), ('museum'::text,'category'::text), ('diy'::text,'category'::text), ('scenery'::text,'category'::text), ('stay'::text,'category'::text), ('quest'::text,'category'::text), ('mountain'::text,'scene'::text), ('sea'::text,'scene'::text), ('city'::text,'scene'::text)
        ), decayed AS (
         SELECT s.key,
            (s.delta * power(0.5, ((EXTRACT(epoch FROM (now() - s.at)) / 86400.0) / 75.0))) AS d
           FROM dating_map_taste_signals s
        UNION ALL
         SELECT p.category,
            (0.5 * power(0.5, ((EXTRACT(epoch FROM (now() - COALESCE(p.updated_at, p.created_at))) / 86400.0) / 75.0)))
           FROM dating_map_places p
          WHERE ((p.status = 'done'::text) AND (p.category IS NOT NULL))
        ), total AS (
         SELECT decayed.key,
            sum(decayed.d) AS raw
           FROM decayed
          GROUP BY decayed.key
        ), per_person AS (
         SELECT tp.key,
            tp.person,
            tp.weight,
            tp.confidence
           FROM dating_map_taste_person tp
          WHERE (tp.confidence > (0)::numeric)
        ), pair AS (
         SELECT pp.key,
            min(pp.weight) AS lo,
            (sum((pp.weight * pp.confidence)) / sum(pp.confidence)) AS mean_w,
                CASE
                    WHEN (count(*) > 1) THEN (min(pp.confidence) / max(pp.confidence))
                    ELSE (0)::numeric
                END AS trust,
            jsonb_object_agg(pp.person, jsonb_build_array(pp.weight, pp.confidence)) AS by_person
           FROM per_person pp
          GROUP BY pp.key
        )
 SELECT k.key,
    k.kind,
    round(COALESCE(t.raw, (0)::numeric), 3) AS raw,
    round(
        CASE
            WHEN (pr.key IS NOT NULL) THEN ((pr.trust * pr.lo) + (((1)::numeric - pr.trust) * pr.mean_w))
            ELSE (COALESCE(t.raw, (0)::numeric) / (abs(COALESCE(t.raw, (0)::numeric)) + (5)::numeric))
        END, 3) AS weight,
    round((COALESCE(t.raw, (0)::numeric) / (abs(COALESCE(t.raw, (0)::numeric)) + (5)::numeric)), 3) AS weight_total,
    COALESCE(pr.by_person, '{}'::jsonb) AS by_person
   FROM ((keys k
     LEFT JOIN total t ON ((t.key = k.key)))
     LEFT JOIN pair pr ON ((pr.key = k.key)))
  WHERE ((CURRENT_USER <> ALL (ARRAY['anon'::name, 'authenticated'::name])) OR ( SELECT dating_map_request_authorized() AS dating_map_request_authorized));

create view public.dating_map_taste_context with (security_invoker = true) as
 WITH signals AS (
         SELECT s.person,
            s.src,
            s.event_id,
            s.at,
            s.key,
            s.delta,
            s.ctx_date,
            s.weather,
            (s.delta * power(0.5, ((EXTRACT(epoch FROM (now() - s.at)) / 86400.0) / 75.0))) AS decayed
           FROM dating_map_taste_signals s
          WHERE (s.ctx_date IS NOT NULL)
        ), tagged AS (
         SELECT signals.person,
            signals.key,
            signals.event_id,
            signals.decayed,
            'season'::text AS dim,
            (ARRAY['winter'::text, 'winter'::text, 'spring'::text, 'spring'::text, 'spring'::text, 'summer'::text, 'summer'::text, 'summer'::text, 'autumn'::text, 'autumn'::text, 'autumn'::text, 'winter'::text])[(EXTRACT(month FROM signals.ctx_date))::integer] AS ctx
           FROM signals
        UNION ALL
         SELECT signals.person,
            signals.key,
            signals.event_id,
            signals.decayed,
            'daytype'::text,
                CASE
                    WHEN ((EXTRACT(isodow FROM signals.ctx_date))::integer = ANY (ARRAY[6, 7])) THEN 'weekend'::text
                    ELSE 'weekday'::text
                END AS "case"
           FROM signals
        UNION ALL
         SELECT signals.person,
            signals.key,
            signals.event_id,
            signals.decayed,
            'weather'::text,
            signals.weather
           FROM signals
          WHERE (signals.weather IS NOT NULL)
        ), agg AS (
         SELECT tagged.person,
            tagged.dim,
            tagged.ctx,
            tagged.key,
            sum(tagged.decayed) AS raw,
            (count(DISTINCT tagged.event_id))::integer AS n
           FROM tagged
          GROUP BY tagged.person, tagged.dim, tagged.ctx, tagged.key
        )
 SELECT a.person,
    a.dim,
    a.ctx,
    a.key,
    tp.kind,
    round(a.raw, 3) AS raw,
    a.n,
    round((a.raw / (abs(a.raw) + (3)::numeric)), 3) AS weight_ctx,
    COALESCE(tp.weight, (0)::numeric) AS weight_overall,
    round(((((a.n)::numeric * (a.raw / (abs(a.raw) + (3)::numeric))) + ((4)::numeric * COALESCE(tp.weight, (0)::numeric))) / ((a.n + 4))::numeric), 3) AS weight
   FROM (agg a
     LEFT JOIN dating_map_taste_person tp ON (((tp.person = a.person) AND (tp.key = a.key))))
  WHERE ((CURRENT_USER <> ALL (ARRAY['anon'::name, 'authenticated'::name])) OR ( SELECT dating_map_request_authorized() AS dating_map_request_authorized));

create view public.dating_map_event_taste_live with (security_invoker = true) as
 WITH sig AS (
         SELECT s.id,
            s.event_id,
            s.event_key,
            s.person,
            s.signal,
            s.title,
            s.category,
            s.tags,
            s.area,
            s.venue,
            s.is_free,
            s.is_indoor,
            s.place_id,
            s.via,
            s.created_at,
            s.updated_at,
            exp(((- GREATEST((EXTRACT(epoch FROM (now() - s.updated_at)) / 86400.0), (0)::numeric)) / 180.0)) AS decay,
            (
                CASE s.signal
                    WHEN 'want'::text THEN (2)::numeric
                    ELSE (- (2)::numeric)
                END +
                CASE
                    WHEN ((s.signal = 'want'::text) AND (p.status = 'done'::text)) THEN (3)::numeric
                    ELSE (0)::numeric
                END) AS base
           FROM (dating_map_event_signals s
             LEFT JOIN dating_map_places p ON ((p.id = s.place_id)))
        ), features AS (
         SELECT 'category'::text AS kind,
            sig.category AS key,
            (sig.base * sig.decay) AS delta
           FROM sig
        UNION ALL
         SELECT 'tag'::text,
            t.t,
            ((sig.base * sig.decay) * 0.7)
           FROM (sig
             CROSS JOIN LATERAL unnest(sig.tags) t(t))
        UNION ALL
         SELECT 'area'::text,
            sig.area,
            ((sig.base * sig.decay) * 0.4)
           FROM sig
          WHERE (sig.area IS NOT NULL)
        UNION ALL
         SELECT 'venue'::text,
            sig.venue,
            ((sig.base * sig.decay) * 0.6)
           FROM sig
          WHERE (sig.venue IS NOT NULL)
        UNION ALL
         SELECT 'price'::text,
                CASE
                    WHEN sig.is_free THEN 'free'::text
                    ELSE 'paid'::text
                END AS "case",
            ((sig.base * sig.decay) * 0.3)
           FROM sig
        UNION ALL
         SELECT 'setting'::text,
                CASE
                    WHEN sig.is_indoor THEN 'indoor'::text
                    ELSE 'outdoor'::text
                END AS "case",
            ((sig.base * sig.decay) * 0.3)
           FROM sig
        ), prior AS (
         SELECT 'category'::text AS kind,
            m.event_cat AS key,
            (t.raw * 0.5) AS delta
           FROM (dating_map_taste t
             JOIN ( VALUES ('museum'::text,'exhibition'::text), ('shop'::text,'market'::text), ('scenery'::text,'season'::text), ('walk'::text,'season'::text), ('diy'::text,'music'::text)) m(place_cat, event_cat) ON ((m.place_cat = t.key)))
          WHERE (t.kind = 'category'::text)
        ), agg AS (
         SELECT x.kind,
            x.key,
            sum(x.delta) AS raw,
            count(*) AS n
           FROM ( SELECT features.kind,
                    features.key,
                    features.delta
                   FROM features
                UNION ALL
                 SELECT prior.kind,
                    prior.key,
                    prior.delta
                   FROM prior) x
          WHERE ((x.key IS NOT NULL) AND (x.key <> ''::text))
          GROUP BY x.kind, x.key
        )
 SELECT kind,
    key,
    round(raw, 3) AS raw,
    round((raw / (abs(raw) + (3)::numeric)), 4) AS weight,
    n
   FROM agg
  WHERE ((CURRENT_USER <> ALL (ARRAY['anon'::name, 'authenticated'::name])) OR ( SELECT dating_map_request_authorized() AS dating_map_request_authorized));

alter table public.dating_map_achievement_places enable row level security;
alter table public.dating_map_achievements enable row level security;
alter table public.dating_map_bank_balances enable row level security;
alter table public.dating_map_bank_tx enable row level security;
alter table public.dating_map_categories enable row level security;
alter table public.dating_map_county_stamps enable row level security;
alter table public.dating_map_docs enable row level security;
alter table public.dating_map_event_signals enable row level security;
alter table public.dating_map_event_taste_cache enable row level security;
alter table public.dating_map_events enable row level security;
alter table public.dating_map_feast_reactions enable row level security;
alter table public.dating_map_feast_shops enable row level security;
alter table public.dating_map_food_awards enable row level security;
alter table public.dating_map_food_dirty enable row level security;
alter table public.dating_map_food_list_cache enable row level security;
alter table public.dating_map_food_shop_google enable row level security;
alter table public.dating_map_food_shops enable row level security;
alter table public.dating_map_google_saved enable row level security;
alter table public.dating_map_guide_articles enable row level security;
alter table public.dating_map_guide_shares enable row level security;
alter table public.dating_map_guide_stops enable row level security;
alter table public.dating_map_guide_stories enable row level security;
alter table public.dating_map_guides enable row level security;
alter table public.dating_map_job_alerts enable row level security;
alter table public.dating_map_job_expectations enable row level security;
alter table public.dating_map_job_runs enable row level security;
alter table public.dating_map_ledger enable row level security;
alter table public.dating_map_ledger_balances enable row level security;
alter table public.dating_map_ledger_categories enable row level security;
alter table public.dating_map_ledger_history enable row level security;
alter table public.dating_map_line_food_state enable row level security;
alter table public.dating_map_line_saves enable row level security;
alter table public.dating_map_maps_usage enable row level security;
alter table public.dating_map_night_checks enable row level security;
alter table public.dating_map_occasions enable row level security;
alter table public.dating_map_outing_log enable row level security;
alter table public.dating_map_outing_matches enable row level security;
alter table public.dating_map_outing_visits enable row level security;
alter table public.dating_map_personal_spend enable row level security;
alter table public.dating_map_photos enable row level security;
alter table public.dating_map_place_stories enable row level security;
alter table public.dating_map_places enable row level security;
alter table public.dating_map_rain_checks enable row level security;
alter table public.dating_map_rain_keeps enable row level security;
alter table public.dating_map_rain_swaps enable row level security;
alter table public.dating_map_reminder_phrases enable row level security;
alter table public.dating_map_reminder_runs enable row level security;
alter table public.dating_map_reminders enable row level security;
alter table public.dating_map_secret enable row level security;
alter table public.dating_map_settings enable row level security;
alter table public.dating_map_sync enable row level security;
alter table public.dating_map_taste_votes enable row level security;
alter table public.dating_map_threads_posts enable row level security;
alter table public.dating_map_vitals enable row level security;
alter table public.dating_map_votes enable row level security;
create policy "dating_map_vitals_read" on public.dating_map_vitals as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "public read" on public.dating_map_achievement_places as permissive for select to public using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_categories_public_read" on public.dating_map_categories as permissive for select to public using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_docs_public_read" on public.dating_map_docs as permissive for select to public using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_guide_stops_public_read" on public.dating_map_guide_stops as permissive for select to public using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "public read" on public.dating_map_ledger as permissive for select to public using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "public read" on public.dating_map_ledger_balances as permissive for select to public using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "public read" on public.dating_map_ledger_categories as permissive for select to public using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "public read" on public.dating_map_ledger_history as permissive for select to public using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_sync_public_read" on public.dating_map_sync as permissive for select to public using (true);
create policy "public read" on public.dating_map_achievements as permissive for select to public using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_guides_public_read" on public.dating_map_guides as permissive for select to public using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_places_select" on public.dating_map_places as permissive for select to public using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_photos_select" on public.dating_map_photos as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_food_shops_read" on public.dating_map_food_shops as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_food_awards_read" on public.dating_map_food_awards as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_bank_tx_select" on public.dating_map_bank_tx as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_bank_balances_select" on public.dating_map_bank_balances as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_personal_spend_select" on public.dating_map_personal_spend as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_google_saved_select" on public.dating_map_google_saved as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_events_select" on public.dating_map_events as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_occasions_read" on public.dating_map_occasions as permissive for select to public using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_guide_articles_read" on public.dating_map_guide_articles as permissive for select to public using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_taste_votes_read" on public.dating_map_taste_votes as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_job_runs_select" on public.dating_map_job_runs as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_settings_read" on public.dating_map_settings as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_job_expectations_select" on public.dating_map_job_expectations as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_job_alerts_select" on public.dating_map_job_alerts as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_event_signals_read" on public.dating_map_event_signals as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_rain_checks_read" on public.dating_map_rain_checks as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_county_stamps_read" on public.dating_map_county_stamps as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_place_stories_read" on public.dating_map_place_stories as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_guide_stories_read" on public.dating_map_guide_stories as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_threads_posts_read" on public.dating_map_threads_posts as permissive for select to public using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_outing_log_read" on public.dating_map_outing_log as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_rain_swaps_read" on public.dating_map_rain_swaps as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_night_checks_read" on public.dating_map_night_checks as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_votes_read" on public.dating_map_votes as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_rain_keeps_read" on public.dating_map_rain_keeps as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_food_shop_google_read" on public.dating_map_food_shop_google as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_food_list_cache_read" on public.dating_map_food_list_cache as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_outing_visits_read" on public.dating_map_outing_visits as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_feast_shops_read" on public.dating_map_feast_shops as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_feast_reactions_read" on public.dating_map_feast_reactions as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
create policy "dating_map_event_taste_cache_read" on public.dating_map_event_taste_cache as permissive for select to anon, authenticated using (( SELECT dating_map_request_authorized() AS dating_map_request_authorized));
revoke all on sequence public.dating_map_vitals_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_vitals_id_seq to anon;
grant select, update, usage on sequence public.dating_map_vitals_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_vitals_id_seq to service_role;
revoke all on table public.dating_map_vitals from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_vitals to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_vitals to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_vitals to service_role;
revoke all on table public.dating_map_vitals_weekly from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_vitals_weekly to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_vitals_weekly to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_vitals_weekly to service_role;
revoke all on sequence public.dating_map_achievements_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_achievements_id_seq to anon;
grant select, update, usage on sequence public.dating_map_achievements_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_achievements_id_seq to service_role;
revoke all on sequence public.dating_map_guide_stops_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_guide_stops_id_seq to anon;
grant select, update, usage on sequence public.dating_map_guide_stops_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_guide_stops_id_seq to service_role;
revoke all on sequence public.dating_map_guides_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_guides_id_seq to anon;
grant select, update, usage on sequence public.dating_map_guides_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_guides_id_seq to service_role;
revoke all on sequence public.dating_map_ledger_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_ledger_id_seq to anon;
grant select, update, usage on sequence public.dating_map_ledger_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_ledger_id_seq to service_role;
revoke all on sequence public.dating_map_ledger_balances_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_ledger_balances_id_seq to anon;
grant select, update, usage on sequence public.dating_map_ledger_balances_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_ledger_balances_id_seq to service_role;
revoke all on sequence public.dating_map_ledger_history_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_ledger_history_id_seq to anon;
grant select, update, usage on sequence public.dating_map_ledger_history_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_ledger_history_id_seq to service_role;
revoke all on sequence public.dating_map_places_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_places_id_seq to anon;
grant select, update, usage on sequence public.dating_map_places_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_places_id_seq to service_role;
revoke all on table public.dating_map_achievement_places from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_achievement_places to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_achievement_places to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_achievement_places to service_role;
revoke all on table public.dating_map_categories from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_categories to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_categories to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_categories to service_role;
revoke all on table public.dating_map_docs from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_docs to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_docs to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_docs to service_role;
revoke all on table public.dating_map_guide_stops from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_stops to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_stops to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_stops to service_role;
revoke all on table public.dating_map_ledger from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_ledger to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_ledger to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_ledger to service_role;
revoke all on table public.dating_map_ledger_balances from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_ledger_balances to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_ledger_balances to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_ledger_balances to service_role;
revoke all on table public.dating_map_ledger_categories from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_ledger_categories to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_ledger_categories to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_ledger_categories to service_role;
revoke all on table public.dating_map_ledger_history from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_ledger_history to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_ledger_history to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_ledger_history to service_role;
revoke all on table public.dating_map_line_saves from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_line_saves to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_line_saves to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_line_saves to service_role;
revoke all on table public.dating_map_secret from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_secret to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_secret to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_secret to service_role;
revoke all on table public.dating_map_sync from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_sync to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_sync to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_sync to service_role;
revoke all on table public.dating_map_achievements from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_achievements to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_achievements to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_achievements to service_role;
revoke all on table public.dating_map_guides from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guides to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guides to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guides to service_role;
revoke all on table public.dating_map_places from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_places to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_places to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_places to service_role;
revoke all on sequence public.dating_map_photos_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_photos_id_seq to anon;
grant select, update, usage on sequence public.dating_map_photos_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_photos_id_seq to service_role;
revoke all on table public.dating_map_reminders from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_reminders to service_role;
revoke all on table public.dating_map_reminder_phrases from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_reminder_phrases to service_role;
revoke all on table public.dating_map_reminder_runs from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_reminder_runs to service_role;
revoke all on table public.dating_map_photos from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_photos to service_role;
grant select on table public.dating_map_photos to anon;
grant select on table public.dating_map_photos to authenticated;
revoke all on table public.dating_map_food_shops from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_shops to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_shops to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_shops to service_role;
revoke all on table public.dating_map_food_awards from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_awards to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_awards to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_awards to service_role;
revoke all on table public.dating_map_food_list_spots from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_list_spots to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_list_spots to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_list_spots to service_role;
revoke all on sequence public.dating_map_personal_spend_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_personal_spend_id_seq to anon;
grant select, update, usage on sequence public.dating_map_personal_spend_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_personal_spend_id_seq to service_role;
revoke all on table public.dating_map_bank_tx from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_bank_tx to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_bank_tx to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_bank_tx to service_role;
revoke all on table public.dating_map_bank_balances from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_bank_balances to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_bank_balances to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_bank_balances to service_role;
revoke all on table public.dating_map_personal_spend from public, anon, authenticated, service_role;
grant select, references, trigger, maintain on table public.dating_map_personal_spend to anon;
grant select, references, trigger, maintain on table public.dating_map_personal_spend to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_personal_spend to service_role;
revoke all on sequence public.dating_map_bank_tx_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_bank_tx_id_seq to anon;
grant select, update, usage on sequence public.dating_map_bank_tx_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_bank_tx_id_seq to service_role;
revoke all on sequence public.dating_map_bank_balances_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_bank_balances_id_seq to anon;
grant select, update, usage on sequence public.dating_map_bank_balances_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_bank_balances_id_seq to service_role;
revoke all on table public.dating_map_maps_usage from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_maps_usage to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_maps_usage to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_maps_usage to service_role;
revoke all on sequence public.dating_map_reminders_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_reminders_id_seq to anon;
grant select, update, usage on sequence public.dating_map_reminders_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_reminders_id_seq to service_role;
revoke all on sequence public.dating_map_reminder_phrases_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_reminder_phrases_id_seq to anon;
grant select, update, usage on sequence public.dating_map_reminder_phrases_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_reminder_phrases_id_seq to service_role;
revoke all on table public.dating_map_line_food_state from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_line_food_state to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_line_food_state to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_line_food_state to service_role;
revoke all on sequence public.dating_map_google_saved_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_google_saved_id_seq to anon;
grant select, update, usage on sequence public.dating_map_google_saved_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_google_saved_id_seq to service_role;
revoke all on sequence public.dating_map_events_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_events_id_seq to anon;
grant select, update, usage on sequence public.dating_map_events_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_events_id_seq to service_role;
revoke all on table public.dating_map_google_saved from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_google_saved to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_google_saved to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_google_saved to service_role;
revoke all on table public.dating_map_events from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_events to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_events to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_events to service_role;
revoke all on table public.dating_map_occasions from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_occasions to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_occasions to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_occasions to service_role;
revoke all on sequence public.dating_map_outing_log_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_outing_log_id_seq to anon;
grant select, update, usage on sequence public.dating_map_outing_log_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_outing_log_id_seq to service_role;
revoke all on sequence public.dating_map_guide_articles_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_guide_articles_id_seq to anon;
grant select, update, usage on sequence public.dating_map_guide_articles_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_guide_articles_id_seq to service_role;
revoke all on sequence public.dating_map_occasions_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_occasions_id_seq to anon;
grant select, update, usage on sequence public.dating_map_occasions_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_occasions_id_seq to service_role;
revoke all on table public.dating_map_guide_articles from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_articles to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_articles to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_articles to service_role;
revoke all on table public.dating_map_guide_source_stats from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_source_stats to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_source_stats to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_source_stats to service_role;
revoke all on table public.dating_map_taste_votes from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_taste_votes to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_taste_votes to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_taste_votes to service_role;
revoke all on table public.dating_map_job_runs from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_job_runs to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_job_runs to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_job_runs to service_role;
revoke all on table public.dating_map_settings from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_settings to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_settings to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_settings to service_role;
revoke all on sequence public.dating_map_job_runs_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_job_runs_id_seq to anon;
grant select, update, usage on sequence public.dating_map_job_runs_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_job_runs_id_seq to service_role;
revoke all on table public.dating_map_job_expectations from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_job_expectations to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_job_expectations to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_job_expectations to service_role;
revoke all on table public.dating_map_job_alerts from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_job_alerts to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_job_alerts to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_job_alerts to service_role;
revoke all on sequence public.dating_map_taste_votes_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_taste_votes_id_seq to anon;
grant select, update, usage on sequence public.dating_map_taste_votes_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_taste_votes_id_seq to service_role;
revoke all on sequence public.dating_map_event_signals_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_event_signals_id_seq to anon;
grant select, update, usage on sequence public.dating_map_event_signals_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_event_signals_id_seq to service_role;
revoke all on table public.dating_map_event_signals from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_event_signals to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_event_signals to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_event_signals to service_role;
revoke all on sequence public.dating_map_job_alerts_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_job_alerts_id_seq to anon;
grant select, update, usage on sequence public.dating_map_job_alerts_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_job_alerts_id_seq to service_role;
revoke all on table public.dating_map_event_taste from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_event_taste to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_event_taste to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_event_taste to service_role;
revoke all on sequence public.dating_map_rain_checks_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_rain_checks_id_seq to anon;
grant select, update, usage on sequence public.dating_map_rain_checks_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_rain_checks_id_seq to service_role;
revoke all on table public.dating_map_rain_checks from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_rain_checks to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_rain_checks to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_rain_checks to service_role;
revoke all on table public.dating_map_county_stamps from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_county_stamps to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_county_stamps to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_county_stamps to service_role;
revoke all on table public.dating_map_place_stories from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_place_stories to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_place_stories to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_place_stories to service_role;
revoke all on table public.dating_map_guide_stories from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_stories to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_stories to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_stories to service_role;
revoke all on sequence public.dating_map_threads_posts_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_threads_posts_id_seq to anon;
grant select, update, usage on sequence public.dating_map_threads_posts_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_threads_posts_id_seq to service_role;
revoke all on table public.dating_map_taste_person from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_taste_person to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_taste_person to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_taste_person to service_role;
revoke all on table public.dating_map_threads_posts from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_threads_posts to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_threads_posts to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_threads_posts to service_role;
revoke all on table public.dating_map_threads_ideas from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_threads_ideas to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_threads_ideas to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_threads_ideas to service_role;
revoke all on table public.dating_map_guide_features from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_features to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_features to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_features to service_role;
revoke all on table public.dating_map_outing_went from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_went to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_went to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_went to service_role;
revoke all on table public.dating_map_outing_saved from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_saved to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_saved to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_saved to service_role;
revoke all on table public.dating_map_taste from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_taste to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_taste to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_taste to service_role;
revoke all on table public.dating_map_taste_context from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_taste_context to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_taste_context to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_taste_context to service_role;
revoke all on table public.dating_map_outing_log from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_log to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_log to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_log to service_role;
revoke all on table public.dating_map_outing_accuracy from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_accuracy to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_accuracy to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_accuracy to service_role;
revoke all on sequence public.dating_map_food_shops_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_food_shops_id_seq to anon;
grant select, update, usage on sequence public.dating_map_food_shops_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_food_shops_id_seq to service_role;
revoke all on sequence public.dating_map_food_awards_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_food_awards_id_seq to anon;
grant select, update, usage on sequence public.dating_map_food_awards_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_food_awards_id_seq to service_role;
revoke all on table public.dating_map_taste_signals from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_taste_signals to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_taste_signals to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_taste_signals to service_role;
revoke all on table public.dating_map_outing_matches from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_matches to service_role;
revoke all on table public.dating_map_rain_swaps from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_rain_swaps to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_rain_swaps to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_rain_swaps to service_role;
revoke all on table public.dating_map_night_checks from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_night_checks to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_night_checks to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_night_checks to service_role;
revoke all on sequence public.dating_map_votes_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_votes_id_seq to anon;
grant select, update, usage on sequence public.dating_map_votes_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_votes_id_seq to service_role;
revoke all on table public.dating_map_votes from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_votes to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_votes to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_votes to service_role;
revoke all on sequence public.dating_map_rain_swaps_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_rain_swaps_id_seq to anon;
grant select, update, usage on sequence public.dating_map_rain_swaps_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_rain_swaps_id_seq to service_role;
revoke all on table public.dating_map_rain_keeps from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_rain_keeps to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_rain_keeps to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_rain_keeps to service_role;
revoke all on table public.dating_map_food_shop_google from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_shop_google to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_shop_google to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_shop_google to service_role;
revoke all on table public.dating_map_food_list_cache from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_list_cache to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_list_cache to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_list_cache to service_role;
revoke all on table public.dating_map_outing_visits from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_visits to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_visits to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_outing_visits to service_role;
revoke all on table public.dating_map_guide_blocked_domains from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_blocked_domains to service_role;
revoke all on table public.dating_map_food_dirty from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_dirty to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_dirty to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_food_dirty to service_role;
revoke all on table public.dating_map_guide_shares from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_guide_shares to service_role;
revoke all on sequence public.dating_map_feast_shops_id_seq from public, anon, authenticated, service_role;
grant select, update, usage on sequence public.dating_map_feast_shops_id_seq to anon;
grant select, update, usage on sequence public.dating_map_feast_shops_id_seq to authenticated;
grant select, update, usage on sequence public.dating_map_feast_shops_id_seq to service_role;
revoke all on table public.dating_map_feast_taste from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_feast_taste to service_role;
grant select on table public.dating_map_feast_taste to anon;
grant select on table public.dating_map_feast_taste to authenticated;
revoke all on table public.dating_map_feast_shops from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_feast_shops to service_role;
grant select on table public.dating_map_feast_shops to anon;
grant select on table public.dating_map_feast_shops to authenticated;
revoke all on table public.dating_map_feast_reactions from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_feast_reactions to service_role;
grant select on table public.dating_map_feast_reactions to anon;
grant select on table public.dating_map_feast_reactions to authenticated;
revoke all on table public.dating_map_saved_matches from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_saved_matches to service_role;
grant select on table public.dating_map_saved_matches to anon;
grant select on table public.dating_map_saved_matches to authenticated;
revoke all on table public.dating_map_saved_food_kinds from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_saved_food_kinds to service_role;
grant select on table public.dating_map_saved_food_kinds to anon;
grant select on table public.dating_map_saved_food_kinds to authenticated;
revoke all on table public.dating_map_event_taste_live from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_event_taste_live to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_event_taste_live to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_event_taste_live to service_role;
revoke all on table public.dating_map_event_taste_cache from public, anon, authenticated, service_role;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_event_taste_cache to anon;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_event_taste_cache to authenticated;
grant insert, select, update, delete, truncate, references, trigger, maintain on table public.dating_map_event_taste_cache to service_role;
revoke all on function public.dating_map_vote_current(text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_vote_current(text) to anon;
grant execute on function public.dating_map_vote_current(text) to authenticated;
grant execute on function public.dating_map_vote_current(text) to service_role;
revoke all on function public.dating_map_guide_collect_gate(timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_guide_collect_gate(timestamp with time zone) to service_role;
revoke all on function public.dating_map_guide_collect_check(timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_guide_collect_check(timestamp with time zone) to service_role;
revoke all on function public.dating_map_delete_event(bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_delete_event(bigint) to public;
grant execute on function public.dating_map_delete_event(bigint) to anon;
grant execute on function public.dating_map_delete_event(bigint) to authenticated;
grant execute on function public.dating_map_delete_event(bigint) to service_role;
revoke all on function public.dating_map_check_passphrase(text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_check_passphrase(text) to public;
grant execute on function public.dating_map_check_passphrase(text) to anon;
grant execute on function public.dating_map_check_passphrase(text) to authenticated;
grant execute on function public.dating_map_check_passphrase(text) to service_role;
revoke all on function public.dating_map_delete(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_delete(text,bigint) to public;
grant execute on function public.dating_map_delete(text,bigint) to anon;
grant execute on function public.dating_map_delete(text,bigint) to authenticated;
grant execute on function public.dating_map_delete(text,bigint) to service_role;
revoke all on function public.dating_map_delete_achievement(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_delete_achievement(text,bigint) to public;
grant execute on function public.dating_map_delete_achievement(text,bigint) to anon;
grant execute on function public.dating_map_delete_achievement(text,bigint) to authenticated;
grant execute on function public.dating_map_delete_achievement(text,bigint) to service_role;
revoke all on function public.dating_map_delete_balance(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_delete_balance(text,bigint) to public;
grant execute on function public.dating_map_delete_balance(text,bigint) to anon;
grant execute on function public.dating_map_delete_balance(text,bigint) to authenticated;
grant execute on function public.dating_map_delete_balance(text,bigint) to service_role;
revoke all on function public.dating_map_delete_category(text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_delete_category(text,text) to public;
grant execute on function public.dating_map_delete_category(text,text) to anon;
grant execute on function public.dating_map_delete_category(text,text) to authenticated;
grant execute on function public.dating_map_delete_category(text,text) to service_role;
revoke all on function public.dating_map_delete_doc(text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_delete_doc(text,text) to public;
grant execute on function public.dating_map_delete_doc(text,text) to anon;
grant execute on function public.dating_map_delete_doc(text,text) to authenticated;
grant execute on function public.dating_map_delete_doc(text,text) to service_role;
revoke all on function public.dating_map_delete_expense(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_delete_expense(text,bigint) to public;
grant execute on function public.dating_map_delete_expense(text,bigint) to anon;
grant execute on function public.dating_map_delete_expense(text,bigint) to authenticated;
grant execute on function public.dating_map_delete_expense(text,bigint) to service_role;
revoke all on function public.dating_map_delete_guide(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_delete_guide(text,bigint) to public;
grant execute on function public.dating_map_delete_guide(text,bigint) to anon;
grant execute on function public.dating_map_delete_guide(text,bigint) to authenticated;
grant execute on function public.dating_map_delete_guide(text,bigint) to service_role;
revoke all on function public.dating_map_delete_ledger_category(text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_delete_ledger_category(text,text) to public;
grant execute on function public.dating_map_delete_ledger_category(text,text) to anon;
grant execute on function public.dating_map_delete_ledger_category(text,text) to authenticated;
grant execute on function public.dating_map_delete_ledger_category(text,text) to service_role;
revoke all on function public.dating_map_guess_region(double precision,double precision) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_guess_region(double precision,double precision) to public;
grant execute on function public.dating_map_guess_region(double precision,double precision) to anon;
grant execute on function public.dating_map_guess_region(double precision,double precision) to authenticated;
grant execute on function public.dating_map_guess_region(double precision,double precision) to service_role;
revoke all on function public.dating_map_ledger_log() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_ledger_log() to public;
grant execute on function public.dating_map_ledger_log() to anon;
grant execute on function public.dating_map_ledger_log() to authenticated;
grant execute on function public.dating_map_ledger_log() to service_role;
revoke all on function public.dating_map_propose(text,text,text,text,text,double precision,double precision,text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_propose(text,text,text,text,text,double precision,double precision,text,text,text) to public;
grant execute on function public.dating_map_propose(text,text,text,text,text,double precision,double precision,text,text,text) to anon;
grant execute on function public.dating_map_propose(text,text,text,text,text,double precision,double precision,text,text,text) to authenticated;
grant execute on function public.dating_map_propose(text,text,text,text,text,double precision,double precision,text,text,text) to service_role;
revoke all on function public.dating_map_reorder_ledger_categories(text,text[]) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_reorder_ledger_categories(text,text[]) to public;
grant execute on function public.dating_map_reorder_ledger_categories(text,text[]) to anon;
grant execute on function public.dating_map_reorder_ledger_categories(text,text[]) to authenticated;
grant execute on function public.dating_map_reorder_ledger_categories(text,text[]) to service_role;
revoke all on function public.dating_map_set_expense_checked(text,bigint[],boolean) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_set_expense_checked(text,bigint[],boolean) to public;
grant execute on function public.dating_map_set_expense_checked(text,bigint[],boolean) to anon;
grant execute on function public.dating_map_set_expense_checked(text,bigint[],boolean) to authenticated;
grant execute on function public.dating_map_set_expense_checked(text,bigint[],boolean) to service_role;
revoke all on function public.dating_map_request_actor() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_request_actor() to public;
grant execute on function public.dating_map_request_actor() to anon;
grant execute on function public.dating_map_request_actor() to authenticated;
grant execute on function public.dating_map_request_actor() to service_role;
revoke all on function public.dating_map_request_authorized() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_request_authorized() to public;
grant execute on function public.dating_map_request_authorized() to anon;
grant execute on function public.dating_map_request_authorized() to authenticated;
grant execute on function public.dating_map_request_authorized() to service_role;
revoke all on function public.dating_map_reset_to_idea(text,bigint[]) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_reset_to_idea(text,bigint[]) to public;
grant execute on function public.dating_map_reset_to_idea(text,bigint[]) to anon;
grant execute on function public.dating_map_reset_to_idea(text,bigint[]) to authenticated;
grant execute on function public.dating_map_reset_to_idea(text,bigint[]) to service_role;
revoke all on function public.dating_map_set_attrs(text,bigint,text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_set_attrs(text,bigint,text,boolean) to public;
grant execute on function public.dating_map_set_attrs(text,bigint,text,boolean) to anon;
grant execute on function public.dating_map_set_attrs(text,bigint,text,boolean) to authenticated;
grant execute on function public.dating_map_set_attrs(text,bigint,text,boolean) to service_role;
revoke all on function public.dating_map_set_ledger_budget(text,text,integer) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_set_ledger_budget(text,text,integer) to public;
grant execute on function public.dating_map_set_ledger_budget(text,text,integer) to anon;
grant execute on function public.dating_map_set_ledger_budget(text,text,integer) to authenticated;
grant execute on function public.dating_map_set_ledger_budget(text,text,integer) to service_role;
revoke all on function public.dating_map_line_save_deposit(text,text,date,integer,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_line_save_deposit(text,text,date,integer,text,text) to public;
grant execute on function public.dating_map_line_save_deposit(text,text,date,integer,text,text) to anon;
grant execute on function public.dating_map_line_save_deposit(text,text,date,integer,text,text) to authenticated;
grant execute on function public.dating_map_line_save_deposit(text,text,date,integer,text,text) to service_role;
revoke all on function public.dating_map_line_save_expense(text,text,date,integer,text,text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_line_save_expense(text,text,date,integer,text,text,text,text) to public;
grant execute on function public.dating_map_line_save_expense(text,text,date,integer,text,text,text,text) to anon;
grant execute on function public.dating_map_line_save_expense(text,text,date,integer,text,text,text,text) to authenticated;
grant execute on function public.dating_map_line_save_expense(text,text,date,integer,text,text,text,text) to service_role;
revoke all on function public.dating_map_line_save_expense(text,text,date,integer,text,text,text,text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_line_save_expense(text,text,date,integer,text,text,text,text,boolean) to public;
grant execute on function public.dating_map_line_save_expense(text,text,date,integer,text,text,text,text,boolean) to anon;
grant execute on function public.dating_map_line_save_expense(text,text,date,integer,text,text,text,text,boolean) to authenticated;
grant execute on function public.dating_map_line_save_expense(text,text,date,integer,text,text,text,text,boolean) to service_role;
revoke all on function public.dating_map_line_undo(text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_line_undo(text,text) to public;
grant execute on function public.dating_map_line_undo(text,text) to anon;
grant execute on function public.dating_map_line_undo(text,text) to authenticated;
grant execute on function public.dating_map_line_undo(text,text) to service_role;
revoke all on function public.dating_map_line_undo(text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_line_undo(text,text,text) to public;
grant execute on function public.dating_map_line_undo(text,text,text) to anon;
grant execute on function public.dating_map_line_undo(text,text,text) to authenticated;
grant execute on function public.dating_map_line_undo(text,text,text) to service_role;
revoke all on function public.dating_map_places_clear_area() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_places_clear_area() to public;
grant execute on function public.dating_map_places_clear_area() to anon;
grant execute on function public.dating_map_places_clear_area() to authenticated;
grant execute on function public.dating_map_places_clear_area() to service_role;
revoke all on function public.dating_map_restore_expense(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_restore_expense(text,bigint) to public;
grant execute on function public.dating_map_restore_expense(text,bigint) to anon;
grant execute on function public.dating_map_restore_expense(text,bigint) to authenticated;
grant execute on function public.dating_map_restore_expense(text,bigint) to service_role;
revoke all on function public.dating_map_save_achievement(text,bigint,text,text,text,text,integer,text,bigint[]) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_save_achievement(text,bigint,text,text,text,text,integer,text,bigint[]) to public;
grant execute on function public.dating_map_save_achievement(text,bigint,text,text,text,text,integer,text,bigint[]) to anon;
grant execute on function public.dating_map_save_achievement(text,bigint,text,text,text,text,integer,text,bigint[]) to authenticated;
grant execute on function public.dating_map_save_achievement(text,bigint,text,text,text,text,integer,text,bigint[]) to service_role;
revoke all on function public.dating_map_save_balance(text,date,integer,integer,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_save_balance(text,date,integer,integer,text,text) to public;
grant execute on function public.dating_map_save_balance(text,date,integer,integer,text,text) to anon;
grant execute on function public.dating_map_save_balance(text,date,integer,integer,text,text) to authenticated;
grant execute on function public.dating_map_save_balance(text,date,integer,integer,text,text) to service_role;
revoke all on function public.dating_map_save_doc(text,text,text,text,text,text,text[],text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_save_doc(text,text,text,text,text,text,text[],text,text) to public;
grant execute on function public.dating_map_save_doc(text,text,text,text,text,text,text[],text,text) to anon;
grant execute on function public.dating_map_save_doc(text,text,text,text,text,text,text[],text,text) to authenticated;
grant execute on function public.dating_map_save_doc(text,text,text,text,text,text,text[],text,text) to service_role;
revoke all on function public.dating_map_set_area(text,bigint,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_set_area(text,bigint,text) to public;
grant execute on function public.dating_map_set_area(text,bigint,text) to anon;
grant execute on function public.dating_map_set_area(text,bigint,text) to authenticated;
grant execute on function public.dating_map_set_area(text,bigint,text) to service_role;
revoke all on function public.dating_map_save_expense(text,bigint,date,text,integer,text,text,text,text,bigint,text,boolean,text,numeric,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_save_expense(text,bigint,date,text,integer,text,text,text,text,bigint,text,boolean,text,numeric,text) to public;
grant execute on function public.dating_map_save_expense(text,bigint,date,text,integer,text,text,text,text,bigint,text,boolean,text,numeric,text) to anon;
grant execute on function public.dating_map_save_expense(text,bigint,date,text,integer,text,text,text,text,bigint,text,boolean,text,numeric,text) to authenticated;
grant execute on function public.dating_map_save_expense(text,bigint,date,text,integer,text,text,text,text,bigint,text,boolean,text,numeric,text) to service_role;
revoke all on function public.dating_map_save_expense(text,bigint,date,text,integer,text,text,text,text,bigint,text,boolean,text,numeric,text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_save_expense(text,bigint,date,text,integer,text,text,text,text,bigint,text,boolean,text,numeric,text,boolean) to public;
grant execute on function public.dating_map_save_expense(text,bigint,date,text,integer,text,text,text,text,bigint,text,boolean,text,numeric,text,boolean) to anon;
grant execute on function public.dating_map_save_expense(text,bigint,date,text,integer,text,text,text,text,bigint,text,boolean,text,numeric,text,boolean) to authenticated;
grant execute on function public.dating_map_save_expense(text,bigint,date,text,integer,text,text,text,text,bigint,text,boolean,text,numeric,text,boolean) to service_role;
revoke all on function public.dating_map_save_guide(text,bigint,text,text,text,text,text,text[],text[],text,text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_save_guide(text,bigint,text,text,text,text,text,text[],text[],text,text,jsonb) to public;
grant execute on function public.dating_map_save_guide(text,bigint,text,text,text,text,text,text[],text[],text,text,jsonb) to anon;
grant execute on function public.dating_map_save_guide(text,bigint,text,text,text,text,text,text[],text[],text,text,jsonb) to authenticated;
grant execute on function public.dating_map_save_guide(text,bigint,text,text,text,text,text,text[],text[],text,text,jsonb) to service_role;
revoke all on function public.dating_map_save_ledger_category(text,text,text,text,text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_save_ledger_category(text,text,text,text,text,boolean) to public;
grant execute on function public.dating_map_save_ledger_category(text,text,text,text,text,boolean) to anon;
grant execute on function public.dating_map_save_ledger_category(text,text,text,text,text,boolean) to authenticated;
grant execute on function public.dating_map_save_ledger_category(text,text,text,text,text,boolean) to service_role;
revoke all on function public.dating_map_set_achievement(text,bigint,boolean,date,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_set_achievement(text,bigint,boolean,date,text,text) to public;
grant execute on function public.dating_map_set_achievement(text,bigint,boolean,date,text,text) to anon;
grant execute on function public.dating_map_set_achievement(text,bigint,boolean,date,text,text) to authenticated;
grant execute on function public.dating_map_set_achievement(text,bigint,boolean,date,text,text) to service_role;
revoke all on function public.dating_map_toggle_like(text,bigint,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_toggle_like(text,bigint,text) to public;
grant execute on function public.dating_map_toggle_like(text,bigint,text) to anon;
grant execute on function public.dating_map_toggle_like(text,bigint,text) to authenticated;
grant execute on function public.dating_map_toggle_like(text,bigint,text) to service_role;
revoke all on function public.dating_map_touch_sync() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_touch_sync() to public;
grant execute on function public.dating_map_touch_sync() to anon;
grant execute on function public.dating_map_touch_sync() to authenticated;
grant execute on function public.dating_map_touch_sync() to service_role;
revoke all on function public.dating_map_update(text,bigint,text,double precision,double precision,text,text,text,date,text,text,integer,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_update(text,bigint,text,double precision,double precision,text,text,text,date,text,text,integer,text) to public;
grant execute on function public.dating_map_update(text,bigint,text,double precision,double precision,text,text,text,date,text,text,integer,text) to anon;
grant execute on function public.dating_map_update(text,bigint,text,double precision,double precision,text,text,text,date,text,text,integer,text) to authenticated;
grant execute on function public.dating_map_update(text,bigint,text,double precision,double precision,text,text,text,date,text,text,integer,text) to service_role;
revoke all on function public.dating_map_upsert_category(text,text,text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_upsert_category(text,text,text,text,text) to public;
grant execute on function public.dating_map_upsert_category(text,text,text,text,text) to anon;
grant execute on function public.dating_map_upsert_category(text,text,text,text,text) to authenticated;
grant execute on function public.dating_map_upsert_category(text,text,text,text,text) to service_role;
revoke all on function public.dating_map_take_maps_quota(integer) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_take_maps_quota(integer) to public;
grant execute on function public.dating_map_take_maps_quota(integer) to anon;
grant execute on function public.dating_map_take_maps_quota(integer) to authenticated;
grant execute on function public.dating_map_take_maps_quota(integer) to service_role;
revoke all on function public.dating_map_reminder_check_key(text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_reminder_check_key(text) to service_role;
revoke all on function public.dating_map_reminder_next(date,boolean,date) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_reminder_next(date,boolean,date) to service_role;
revoke all on function public.dating_map_reminder_usable(date,date) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_reminder_usable(date,date) to service_role;
revoke all on function public.dating_map_reminder_add(text,text,date,boolean,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_reminder_add(text,text,date,boolean,text,text) to public;
grant execute on function public.dating_map_reminder_add(text,text,date,boolean,text,text) to anon;
grant execute on function public.dating_map_reminder_add(text,text,date,boolean,text,text) to authenticated;
grant execute on function public.dating_map_reminder_add(text,text,date,boolean,text,text) to service_role;
revoke all on function public.dating_map_reminder_list(text,date) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_reminder_list(text,date) to public;
grant execute on function public.dating_map_reminder_list(text,date) to anon;
grant execute on function public.dating_map_reminder_list(text,date) to authenticated;
grant execute on function public.dating_map_reminder_list(text,date) to service_role;
revoke all on function public.dating_map_reminder_finish(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_reminder_finish(text,bigint) to public;
grant execute on function public.dating_map_reminder_finish(text,bigint) to anon;
grant execute on function public.dating_map_reminder_finish(text,bigint) to authenticated;
grant execute on function public.dating_map_reminder_finish(text,bigint) to service_role;
revoke all on function public.dating_map_reminder_phrase_stats(text,date) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_reminder_phrase_stats(text,date) to public;
grant execute on function public.dating_map_reminder_phrase_stats(text,date) to anon;
grant execute on function public.dating_map_reminder_phrase_stats(text,date) to authenticated;
grant execute on function public.dating_map_reminder_phrase_stats(text,date) to service_role;
revoke all on function public.dating_map_reminder_add_phrase(text,date,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_reminder_add_phrase(text,date,text) to public;
grant execute on function public.dating_map_reminder_add_phrase(text,date,text) to anon;
grant execute on function public.dating_map_reminder_add_phrase(text,date,text) to authenticated;
grant execute on function public.dating_map_reminder_add_phrase(text,date,text) to service_role;
revoke all on function public.dating_map_reminder_prepare(text,date) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_reminder_prepare(text,date) to public;
grant execute on function public.dating_map_reminder_prepare(text,date) to anon;
grant execute on function public.dating_map_reminder_prepare(text,date) to authenticated;
grant execute on function public.dating_map_reminder_prepare(text,date) to service_role;
revoke all on function public.dating_map_reminder_mark_sent(text,date) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_reminder_mark_sent(text,date) to public;
grant execute on function public.dating_map_reminder_mark_sent(text,date) to anon;
grant execute on function public.dating_map_reminder_mark_sent(text,date) to authenticated;
grant execute on function public.dating_map_reminder_mark_sent(text,date) to service_role;
revoke all on function public.dating_map_line_get_location(text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_line_get_location(text) to public;
grant execute on function public.dating_map_line_get_location(text) to anon;
grant execute on function public.dating_map_line_get_location(text) to authenticated;
grant execute on function public.dating_map_line_get_location(text) to service_role;
revoke all on function public.dating_map_line_set_pending_food(text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_line_set_pending_food(text,text) to public;
grant execute on function public.dating_map_line_set_pending_food(text,text) to anon;
grant execute on function public.dating_map_line_set_pending_food(text,text) to authenticated;
grant execute on function public.dating_map_line_set_pending_food(text,text) to service_role;
revoke all on function public.dating_map_line_set_location(text,double precision,double precision,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_line_set_location(text,double precision,double precision,text) to public;
grant execute on function public.dating_map_line_set_location(text,double precision,double precision,text) to anon;
grant execute on function public.dating_map_line_set_location(text,double precision,double precision,text) to authenticated;
grant execute on function public.dating_map_line_set_location(text,double precision,double precision,text) to service_role;
revoke all on function public.dating_map_set_guide_occasions(text,bigint,text[]) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_set_guide_occasions(text,bigint,text[]) to anon;
grant execute on function public.dating_map_set_guide_occasions(text,bigint,text[]) to authenticated;
grant execute on function public.dating_map_set_guide_occasions(text,bigint,text[]) to service_role;
revoke all on function public.dating_map_job_health(text,timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_job_health(text,timestamp with time zone) to public;
grant execute on function public.dating_map_job_health(text,timestamp with time zone) to anon;
grant execute on function public.dating_map_job_health(text,timestamp with time zone) to authenticated;
grant execute on function public.dating_map_job_health(text,timestamp with time zone) to service_role;
revoke all on function public.dating_map_event_signal(bigint,text,bigint,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_event_signal(bigint,text,bigint,text) to anon;
grant execute on function public.dating_map_event_signal(bigint,text,bigint,text) to authenticated;
grant execute on function public.dating_map_event_signal(bigint,text,bigint,text) to service_role;
revoke all on function public.dating_map_upsert_google_saved(jsonb,boolean,text[]) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_upsert_google_saved(jsonb,boolean,text[]) to anon;
grant execute on function public.dating_map_upsert_google_saved(jsonb,boolean,text[]) to authenticated;
grant execute on function public.dating_map_upsert_google_saved(jsonb,boolean,text[]) to service_role;
revoke all on function public.dating_map_line_get_all_locations(integer) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_line_get_all_locations(integer) to public;
grant execute on function public.dating_map_line_get_all_locations(integer) to anon;
grant execute on function public.dating_map_line_get_all_locations(integer) to authenticated;
grant execute on function public.dating_map_line_get_all_locations(integer) to service_role;
revoke all on function public.dating_map_set_stale(text,bigint,text,timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_set_stale(text,bigint,text,timestamp with time zone) to public;
grant execute on function public.dating_map_set_stale(text,bigint,text,timestamp with time zone) to anon;
grant execute on function public.dating_map_set_stale(text,bigint,text,timestamp with time zone) to authenticated;
grant execute on function public.dating_map_set_stale(text,bigint,text,timestamp with time zone) to service_role;
revoke all on function public.dating_map_outing_feedback_asked(text,bigint[]) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_outing_feedback_asked(text,bigint[]) to anon;
grant execute on function public.dating_map_outing_feedback_asked(text,bigint[]) to authenticated;
grant execute on function public.dating_map_outing_feedback_asked(text,bigint[]) to service_role;
revoke all on function public.dating_map_story_sources_ok(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_story_sources_ok(jsonb) to public;
grant execute on function public.dating_map_story_sources_ok(jsonb) to anon;
grant execute on function public.dating_map_story_sources_ok(jsonb) to authenticated;
grant execute on function public.dating_map_story_sources_ok(jsonb) to service_role;
revoke all on function public.dating_map_vote_json(bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_vote_json(bigint) to service_role;
revoke all on function public.dating_map_vote_start(text,date,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_vote_start(text,date,text) to anon;
grant execute on function public.dating_map_vote_start(text,date,text) to authenticated;
grant execute on function public.dating_map_vote_start(text,date,text) to service_role;
revoke all on function public.dating_map_outing_feedback_due(text,date) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_outing_feedback_due(text,date) to anon;
grant execute on function public.dating_map_outing_feedback_due(text,date) to authenticated;
grant execute on function public.dating_map_outing_feedback_due(text,date) to service_role;
revoke all on function public.dating_map_delete_place_story(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_delete_place_story(text,bigint) to anon;
grant execute on function public.dating_map_delete_place_story(text,bigint) to authenticated;
grant execute on function public.dating_map_delete_place_story(text,bigint) to service_role;
revoke all on function public.dating_map_outing_feedback(text,bigint,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_outing_feedback(text,bigint,text,text) to anon;
grant execute on function public.dating_map_outing_feedback(text,bigint,text,text) to authenticated;
grant execute on function public.dating_map_outing_feedback(text,bigint,text,text) to service_role;
revoke all on function public.dating_map_budget_status(text,date) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_budget_status(text,date) to anon;
grant execute on function public.dating_map_budget_status(text,date) to authenticated;
grant execute on function public.dating_map_budget_status(text,date) to service_role;
revoke all on function public.dating_map_job_report(text,text,boolean,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_job_report(text,text,boolean,text) to public;
grant execute on function public.dating_map_job_report(text,text,boolean,text) to anon;
grant execute on function public.dating_map_job_report(text,text,boolean,text) to authenticated;
grant execute on function public.dating_map_job_report(text,text,boolean,text) to service_role;
revoke all on function public.dating_map_job_record_alerts(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_job_record_alerts(text,jsonb) to public;
grant execute on function public.dating_map_job_record_alerts(text,jsonb) to anon;
grant execute on function public.dating_map_job_record_alerts(text,jsonb) to authenticated;
grant execute on function public.dating_map_job_record_alerts(text,jsonb) to service_role;
revoke all on function public.dating_map_upsert_events(text,jsonb,date,boolean) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_upsert_events(text,jsonb,date,boolean) to public;
grant execute on function public.dating_map_upsert_events(text,jsonb,date,boolean) to anon;
grant execute on function public.dating_map_upsert_events(text,jsonb,date,boolean) to authenticated;
grant execute on function public.dating_map_upsert_events(text,jsonb,date,boolean) to service_role;
revoke all on function public.dating_map_taste_vote(text,text,text,integer,text,bigint,bigint,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_taste_vote(text,text,text,integer,text,bigint,bigint,text) to anon;
grant execute on function public.dating_map_taste_vote(text,text,text,integer,text,bigint,bigint,text) to authenticated;
grant execute on function public.dating_map_taste_vote(text,text,text,integer,text,bigint,bigint,text) to service_role;
revoke all on function public.dating_map_rain_check_record(text,date,text,text,integer,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_rain_check_record(text,date,text,text,integer,bigint) to anon;
grant execute on function public.dating_map_rain_check_record(text,date,text,text,integer,bigint) to authenticated;
grant execute on function public.dating_map_rain_check_record(text,date,text,text,integer,bigint) to service_role;
revoke all on function public.dating_map_outing_react(text,text,bigint,date,text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_outing_react(text,text,bigint,date,text,bigint) to anon;
grant execute on function public.dating_map_outing_react(text,text,bigint,date,text,bigint) to authenticated;
grant execute on function public.dating_map_outing_react(text,text,bigint,date,text,bigint) to service_role;
revoke all on function public.dating_map_stamp_county(text,text,date,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_stamp_county(text,text,date,text) to anon;
grant execute on function public.dating_map_stamp_county(text,text,date,text) to authenticated;
grant execute on function public.dating_map_stamp_county(text,text,date,text) to service_role;
revoke all on function public.dating_map_unstamp_county(text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_unstamp_county(text,text) to anon;
grant execute on function public.dating_map_unstamp_county(text,text) to authenticated;
grant execute on function public.dating_map_unstamp_county(text,text) to service_role;
revoke all on function public.dating_map_save_place_story(text,bigint,text,text,text,jsonb,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_save_place_story(text,bigint,text,text,text,jsonb,text) to anon;
grant execute on function public.dating_map_save_place_story(text,bigint,text,text,text,jsonb,text) to authenticated;
grant execute on function public.dating_map_save_place_story(text,bigint,text,text,text,jsonb,text) to service_role;
revoke all on function public.dating_map_save_guide_story(text,bigint,text,jsonb,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_save_guide_story(text,bigint,text,jsonb,text) to anon;
grant execute on function public.dating_map_save_guide_story(text,bigint,text,jsonb,text) to authenticated;
grant execute on function public.dating_map_save_guide_story(text,bigint,text,jsonb,text) to service_role;
revoke all on function public.dating_map_food_link_places(text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_food_link_places(text) to anon;
grant execute on function public.dating_map_food_link_places(text) to authenticated;
grant execute on function public.dating_map_food_link_places(text) to service_role;
revoke all on function public.dating_map_vote_cast(text,bigint,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_vote_cast(text,bigint,text,text) to anon;
grant execute on function public.dating_map_vote_cast(text,bigint,text,text) to authenticated;
grant execute on function public.dating_map_vote_cast(text,bigint,text,text) to service_role;
revoke all on function public.dating_map_save_threads_posts(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_save_threads_posts(text,jsonb) to anon;
grant execute on function public.dating_map_save_threads_posts(text,jsonb) to authenticated;
grant execute on function public.dating_map_save_threads_posts(text,jsonb) to service_role;
revoke all on function public.dating_map_night_check_save(text,date,jsonb,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_night_check_save(text,date,jsonb,text) to anon;
grant execute on function public.dating_map_night_check_save(text,date,jsonb,text) to authenticated;
grant execute on function public.dating_map_night_check_save(text,date,jsonb,text) to service_role;
revoke all on function public.dating_map_night_check_pushed(text,date,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_night_check_pushed(text,date,text,text) to anon;
grant execute on function public.dating_map_night_check_pushed(text,date,text,text) to authenticated;
grant execute on function public.dating_map_night_check_pushed(text,date,text,text) to service_role;
revoke all on function public.dating_map_vote_cancel(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_vote_cancel(text,bigint) to anon;
grant execute on function public.dating_map_vote_cancel(text,bigint) to authenticated;
grant execute on function public.dating_map_vote_cancel(text,bigint) to service_role;
revoke all on function public.dating_map_outing_pick(text,text,bigint,date,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_outing_pick(text,text,bigint,date,bigint) to anon;
grant execute on function public.dating_map_outing_pick(text,text,bigint,date,bigint) to authenticated;
grant execute on function public.dating_map_outing_pick(text,text,bigint,date,bigint) to service_role;
revoke all on function public.dating_map_log_outing(text,text,bigint,date,text,bigint,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_log_outing(text,text,bigint,date,text,bigint,text) to anon;
grant execute on function public.dating_map_log_outing(text,text,bigint,date,text,bigint,text) to authenticated;
grant execute on function public.dating_map_log_outing(text,text,bigint,date,text,bigint,text) to service_role;
revoke all on function public.dating_map_outing_log_discard(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_outing_log_discard(text,bigint) to anon;
grant execute on function public.dating_map_outing_log_discard(text,bigint) to authenticated;
grant execute on function public.dating_map_outing_log_discard(text,bigint) to service_role;
revoke all on function public.dating_map_food_award_rank(text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_food_award_rank(text,text) to public;
grant execute on function public.dating_map_food_award_rank(text,text) to anon;
grant execute on function public.dating_map_food_award_rank(text,text) to authenticated;
grant execute on function public.dating_map_food_award_rank(text,text) to service_role;
revoke all on function public.dating_map_food_award_badge(text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_food_award_badge(text,text,text) to public;
grant execute on function public.dating_map_food_award_badge(text,text,text) to anon;
grant execute on function public.dating_map_food_award_badge(text,text,text) to authenticated;
grant execute on function public.dating_map_food_award_badge(text,text,text) to service_role;
revoke all on function public.dating_map_vote_wants(text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_vote_wants(text) to service_role;
revoke all on function public.dating_map_food_list_near(double precision,double precision,integer,integer) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_food_list_near(double precision,double precision,integer,integer) to public;
grant execute on function public.dating_map_food_list_near(double precision,double precision,integer,integer) to anon;
grant execute on function public.dating_map_food_list_near(double precision,double precision,integer,integer) to authenticated;
grant execute on function public.dating_map_food_list_near(double precision,double precision,integer,integer) to service_role;
revoke all on function public.dating_map_save_food_lists(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_save_food_lists(text,jsonb) to anon;
grant execute on function public.dating_map_save_food_lists(text,jsonb) to authenticated;
grant execute on function public.dating_map_save_food_lists(text,jsonb) to service_role;
revoke all on function public.dating_map_outing_match(text,text,bigint,integer) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_outing_match(text,text,bigint,integer) to anon;
grant execute on function public.dating_map_outing_match(text,text,bigint,integer) to authenticated;
grant execute on function public.dating_map_outing_match(text,text,bigint,integer) to service_role;
revoke all on function public.dating_map_set_line_group(text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_set_line_group(text,text,text) to anon;
grant execute on function public.dating_map_set_line_group(text,text,text) to authenticated;
grant execute on function public.dating_map_set_line_group(text,text,text) to service_role;
revoke all on function public.dating_map_vote_people() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_vote_people() to service_role;
revoke all on function public.dating_map_vote_next_turn() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_vote_next_turn() to service_role;
revoke all on function public.dating_map_guide_collect_tried(timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_guide_collect_tried(timestamp with time zone) to service_role;
revoke all on function public.dating_map_rain_swap_record(text,date,text,text,bigint,text,jsonb,jsonb,text,integer,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_rain_swap_record(text,date,text,text,bigint,text,jsonb,jsonb,text,integer,text) to anon;
grant execute on function public.dating_map_rain_swap_record(text,date,text,text,bigint,text,jsonb,jsonb,text,integer,text) to authenticated;
grant execute on function public.dating_map_rain_swap_record(text,date,text,text,bigint,text,jsonb,jsonb,text,integer,text) to service_role;
revoke all on function public.dating_map_outing_apply_visit(bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_outing_apply_visit(bigint) to service_role;
revoke all on function public.dating_map_outing_log_visit_trigger() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_outing_log_visit_trigger() to service_role;
revoke all on function public.dating_map_food_relink() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_food_relink() to service_role;
revoke all on function public.dating_map_food_list_refresh() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_food_list_refresh() to service_role;
revoke all on function public.dating_map_rain_swap_undo(text,bigint,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_rain_swap_undo(text,bigint,text) to anon;
grant execute on function public.dating_map_rain_swap_undo(text,bigint,text) to authenticated;
grant execute on function public.dating_map_rain_swap_undo(text,bigint,text) to service_role;
revoke all on function public.dating_map_rain_keep(text,date,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_rain_keep(text,date,text,text) to anon;
grant execute on function public.dating_map_rain_keep(text,date,text,text) to authenticated;
grant execute on function public.dating_map_rain_keep(text,date,text,text) to service_role;
revoke all on function public.dating_map_save_food_shop_google(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_save_food_shop_google(jsonb) to anon;
grant execute on function public.dating_map_save_food_shop_google(jsonb) to authenticated;
grant execute on function public.dating_map_save_food_shop_google(jsonb) to service_role;
revoke all on function public.dating_map_km(double precision,double precision,double precision,double precision) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_km(double precision,double precision,double precision,double precision) to public;
grant execute on function public.dating_map_km(double precision,double precision,double precision,double precision) to anon;
grant execute on function public.dating_map_km(double precision,double precision,double precision,double precision) to authenticated;
grant execute on function public.dating_map_km(double precision,double precision,double precision,double precision) to service_role;
revoke all on function public.dating_map_same_spot_match(text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_same_spot_match(text,text) to public;
grant execute on function public.dating_map_same_spot_match(text,text) to anon;
grant execute on function public.dating_map_same_spot_match(text,text) to authenticated;
grant execute on function public.dating_map_same_spot_match(text,text) to service_role;
revoke all on function public.dating_map_same_shop(text,double precision,double precision,text,double precision,double precision) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_same_shop(text,double precision,double precision,text,double precision,double precision) to public;
grant execute on function public.dating_map_same_shop(text,double precision,double precision,text,double precision,double precision) to anon;
grant execute on function public.dating_map_same_shop(text,double precision,double precision,text,double precision,double precision) to authenticated;
grant execute on function public.dating_map_same_shop(text,double precision,double precision,text,double precision,double precision) to service_role;
revoke all on function public.dating_map_food_kinds_more(text[],text,text,text,text[]) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_food_kinds_more(text[],text,text,text,text[]) to public;
grant execute on function public.dating_map_food_kinds_more(text[],text,text,text,text[]) to anon;
grant execute on function public.dating_map_food_kinds_more(text[],text,text,text,text[]) to authenticated;
grant execute on function public.dating_map_food_kinds_more(text[],text,text,text,text[]) to service_role;
revoke all on function public.dating_map_set_reaction(text,bigint,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_set_reaction(text,bigint,text,text) to public;
grant execute on function public.dating_map_set_reaction(text,bigint,text,text) to anon;
grant execute on function public.dating_map_set_reaction(text,bigint,text,text) to authenticated;
grant execute on function public.dating_map_set_reaction(text,bigint,text,text) to service_role;
revoke all on function public.dating_map_name_norm(text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_name_norm(text) to public;
grant execute on function public.dating_map_name_norm(text) to anon;
grant execute on function public.dating_map_name_norm(text) to authenticated;
grant execute on function public.dating_map_name_norm(text) to service_role;
revoke all on function public.dating_map_name_match(text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_name_match(text,text) to public;
grant execute on function public.dating_map_name_match(text,text) to anon;
grant execute on function public.dating_map_name_match(text,text) to authenticated;
grant execute on function public.dating_map_name_match(text,text) to service_role;
revoke all on function public.dating_map_food_mark_dirty() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_food_mark_dirty() to service_role;
revoke all on function public.dating_map_food_dirty_run() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_food_dirty_run() to service_role;
revoke all on function public.dating_map_share_guide(text,bigint,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_share_guide(text,bigint,text) to anon;
grant execute on function public.dating_map_share_guide(text,bigint,text) to authenticated;
grant execute on function public.dating_map_share_guide(text,bigint,text) to service_role;
revoke all on function public.dating_map_unshare_guide(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_unshare_guide(text,bigint) to anon;
grant execute on function public.dating_map_unshare_guide(text,bigint) to authenticated;
grant execute on function public.dating_map_unshare_guide(text,bigint) to service_role;
revoke all on function public.dating_map_shared_guide(text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_shared_guide(text) to anon;
grant execute on function public.dating_map_shared_guide(text) to authenticated;
grant execute on function public.dating_map_shared_guide(text) to service_role;
revoke all on function public.dating_map_feast_sources_ok(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_feast_sources_ok(jsonb) to public;
grant execute on function public.dating_map_feast_sources_ok(jsonb) to anon;
grant execute on function public.dating_map_feast_sources_ok(jsonb) to authenticated;
grant execute on function public.dating_map_feast_sources_ok(jsonb) to service_role;
revoke all on function public.dating_map_save_feast_dates(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_save_feast_dates(text,jsonb) to anon;
grant execute on function public.dating_map_save_feast_dates(text,jsonb) to authenticated;
grant execute on function public.dating_map_save_feast_dates(text,jsonb) to service_role;
revoke all on function public.dating_map_save_event(bigint,text,text,date,date,text,text,text,double precision,double precision,boolean,boolean,text,text,text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_save_event(bigint,text,text,date,date,text,text,text,double precision,double precision,boolean,boolean,text,text,text,boolean) to public;
grant execute on function public.dating_map_save_event(bigint,text,text,date,date,text,text,text,double precision,double precision,boolean,boolean,text,text,text,boolean) to anon;
grant execute on function public.dating_map_save_event(bigint,text,text,date,date,text,text,text,double precision,double precision,boolean,boolean,text,text,text,boolean) to authenticated;
grant execute on function public.dating_map_save_event(bigint,text,text,date,date,text,text,text,double precision,double precision,boolean,boolean,text,text,text,boolean) to service_role;
revoke all on function public.dating_map_data_version() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_data_version() to anon;
grant execute on function public.dating_map_data_version() to authenticated;
grant execute on function public.dating_map_data_version() to service_role;
revoke all on function public.dating_map_bootstrap_if_changed(text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_bootstrap_if_changed(text) to anon;
grant execute on function public.dating_map_bootstrap_if_changed(text) to authenticated;
grant execute on function public.dating_map_bootstrap_if_changed(text) to service_role;
revoke all on function public.dating_map_feast_react(text,text,text[],text,text[],text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_feast_react(text,text,text[],text,text[],text) to anon;
grant execute on function public.dating_map_feast_react(text,text,text[],text,text[],text) to authenticated;
grant execute on function public.dating_map_feast_react(text,text,text[],text,text[],text) to service_role;
revoke all on function public.dating_map_event_taste_refresh() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_event_taste_refresh() to service_role;
revoke all on function public.dating_map_event_taste_touch() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_event_taste_touch() to service_role;
revoke all on function public.dating_map_bootstrap() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_bootstrap() to anon;
grant execute on function public.dating_map_bootstrap() to authenticated;
grant execute on function public.dating_map_bootstrap() to service_role;
revoke all on function public.dating_map_resolve_region(text,text,double precision,double precision) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_resolve_region(text,text,double precision,double precision) to public;
grant execute on function public.dating_map_resolve_region(text,text,double precision,double precision) to anon;
grant execute on function public.dating_map_resolve_region(text,text,double precision,double precision) to authenticated;
grant execute on function public.dating_map_resolve_region(text,text,double precision,double precision) to service_role;
revoke all on function public.dating_map_places_fill_attrs() from public, anon, authenticated, service_role;
grant execute on function public.dating_map_places_fill_attrs() to public;
grant execute on function public.dating_map_places_fill_attrs() to anon;
grant execute on function public.dating_map_places_fill_attrs() to authenticated;
grant execute on function public.dating_map_places_fill_attrs() to service_role;
revoke all on function public.dating_map_photo_target_name(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_photo_target_name(text,bigint) to service_role;
revoke all on function public.dating_map_set_achievement_note(text,bigint,text,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_set_achievement_note(text,bigint,text,text) to anon;
grant execute on function public.dating_map_set_achievement_note(text,bigint,text,text) to authenticated;
grant execute on function public.dating_map_set_achievement_note(text,bigint,text,text) to service_role;
revoke all on function public.dating_map_log_vitals(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_log_vitals(text,jsonb) to anon;
grant execute on function public.dating_map_log_vitals(text,jsonb) to authenticated;
grant execute on function public.dating_map_log_vitals(text,jsonb) to service_role;
revoke all on function public.dating_map_region_from_text(text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_region_from_text(text) to public;
grant execute on function public.dating_map_region_from_text(text) to anon;
grant execute on function public.dating_map_region_from_text(text) to authenticated;
grant execute on function public.dating_map_region_from_text(text) to service_role;
revoke all on function public.dating_map_photo_usage(text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_photo_usage(text) to anon;
grant execute on function public.dating_map_photo_usage(text) to authenticated;
grant execute on function public.dating_map_photo_usage(text) to service_role;
revoke all on function public.dating_map_photo_add(text,uuid,text,bigint,text,integer,integer,integer,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_photo_add(text,uuid,text,bigint,text,integer,integer,integer,text) to anon;
grant execute on function public.dating_map_photo_add(text,uuid,text,bigint,text,integer,integer,integer,text) to authenticated;
grant execute on function public.dating_map_photo_add(text,uuid,text,bigint,text,integer,integer,integer,text) to service_role;
revoke all on function public.dating_map_photo_add(text,uuid,text,bigint,text,integer,integer,integer,text,timestamp without time zone) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_photo_add(text,uuid,text,bigint,text,integer,integer,integer,text,timestamp without time zone) to anon;
grant execute on function public.dating_map_photo_add(text,uuid,text,bigint,text,integer,integer,integer,text,timestamp without time zone) to authenticated;
grant execute on function public.dating_map_photo_add(text,uuid,text,bigint,text,integer,integer,integer,text,timestamp without time zone) to service_role;
revoke all on function public.dating_map_photo_caption(text,bigint,text) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_photo_caption(text,bigint,text) to anon;
grant execute on function public.dating_map_photo_caption(text,bigint,text) to authenticated;
grant execute on function public.dating_map_photo_caption(text,bigint,text) to service_role;
revoke all on function public.dating_map_photo_move(text,bigint,text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_photo_move(text,bigint,text,bigint) to anon;
grant execute on function public.dating_map_photo_move(text,bigint,text,bigint) to authenticated;
grant execute on function public.dating_map_photo_move(text,bigint,text,bigint) to service_role;
revoke all on function public.dating_map_photo_trash(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_photo_trash(text,bigint) to anon;
grant execute on function public.dating_map_photo_trash(text,bigint) to authenticated;
grant execute on function public.dating_map_photo_trash(text,bigint) to service_role;
revoke all on function public.dating_map_photo_restore(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_photo_restore(text,bigint) to anon;
grant execute on function public.dating_map_photo_restore(text,bigint) to authenticated;
grant execute on function public.dating_map_photo_restore(text,bigint) to service_role;
revoke all on function public.dating_map_photo_purge(text,uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.dating_map_photo_purge(text,uuid[]) to anon;
grant execute on function public.dating_map_photo_purge(text,uuid[]) to authenticated;
grant execute on function public.dating_map_photo_purge(text,uuid[]) to service_role;
alter publication supabase_realtime add table public.dating_map_achievements;
alter publication supabase_realtime add table public.dating_map_sync;
