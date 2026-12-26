-- 定時工作；還原後要先補 vault 的 line_reminder_key 才執行
select cron.schedule('event-taste-refresh', '*/10 * * * *', ' select public.dating_map_event_taste_refresh(); ');
select cron.schedule('food-list-refresh', '0 20 * * 6', ' select public.dating_map_food_relink(); select public.dating_map_food_list_refresh(); ');
select cron.schedule('guide-collect-check', '0 7 1-31/2 * *', '
  select public.dating_map_guide_collect_check();
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/health-check'',
    body := ''{}''::jsonb,
    headers := jsonb_build_object(
      ''Content-Type'', ''application/json'',
      ''x-reminder-key'', (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')
    ),
    timeout_milliseconds := 45000
  );
  ');
select cron.schedule('line-daily-outing', '15 4 * * *', '
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/daily-outing'',
    body := ''{}''::jsonb,
    headers := jsonb_build_object(
      ''Content-Type'', ''application/json'',
      ''x-reminder-key'', (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')
    ),
    timeout_milliseconds := 55000
  );
');
select cron.schedule('line-daily-outing-retry', '15 5 * * *', '
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/daily-outing'',
    body := ''{"retry":true}''::jsonb,
    headers := jsonb_build_object(
      ''Content-Type'', ''application/json'',
      ''x-reminder-key'', (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')
    ),
    timeout_milliseconds := 55000
  );
');
select cron.schedule('line-events-sync', '0 20 * * *', '
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/events-sync'',
    body := ''{}''::jsonb,
    headers := jsonb_build_object(
      ''Content-Type'', ''application/json'',
      ''x-reminder-key'', (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')
    ),
    timeout_milliseconds := 45000
  );
  ');
select cron.schedule('line-health-check', '30 1 * * *', '
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/health-check'',
    body := ''{}''::jsonb,
    headers := jsonb_build_object(
      ''Content-Type'', ''application/json'',
      ''x-reminder-key'', (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')
    ),
    timeout_milliseconds := 45000
  );
  ');
select cron.schedule('line-night-check', '0 12 * * *', '
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/night-check'',
    headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-reminder-key'',
      (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')),
    body := ''{}''::jsonb,
    timeout_milliseconds := 55000
  );
');
select cron.schedule('line-night-check-retry', '0 13 * * *', '
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/night-check'',
    headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-reminder-key'',
      (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')),
    body := ''{"retry":true}''::jsonb,
    timeout_milliseconds := 55000
  );
');
select cron.schedule('line-outing-feedback', '0 2 * * 1-4', '
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/feedback-ask'',
    body := ''{}''::jsonb,
    headers := jsonb_build_object(
      ''Content-Type'', ''application/json'',
      ''x-reminder-key'', (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')
    ),
    timeout_milliseconds := 30000
  );
  ');
select cron.schedule('line-places-freshness', '0 19 * * 2', '
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/freshness'',
    body := ''{}''::jsonb,
    headers := jsonb_build_object(
      ''Content-Type'', ''application/json'',
      ''x-reminder-key'', (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')
    ),
    timeout_milliseconds := 55000
  );
  ');
select cron.schedule('line-rain-check', '30 12 * * *', '
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/rain-check'',
    body := ''{}''::jsonb,
    headers := jsonb_build_object(
      ''Content-Type'', ''application/json'',
      ''x-reminder-key'', (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')
    ),
    timeout_milliseconds := 55000
  );
  ');
select cron.schedule('line-rain-check-retry', '30 13 * * *', '
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/rain-check'',
    body := ''{"retry":true}''::jsonb,
    headers := jsonb_build_object(
      ''Content-Type'', ''application/json'',
      ''x-reminder-key'', (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')
    ),
    timeout_milliseconds := 55000
  );
  ');
select cron.schedule('line-rain-morning', '30 23 * * *', '
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/rain-morning'',
    headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-reminder-key'',
      (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')),
    body := ''{}''::jsonb,
    timeout_milliseconds := 55000
  );
');
select cron.schedule('line-rain-morning-retry', '15 0 * * *', '
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/rain-morning'',
    headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-reminder-key'',
      (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')),
    body := ''{"retry":true}''::jsonb,
    timeout_milliseconds := 55000
  );
');
select cron.schedule('line-reminder-morning', '50 23 * * *', '
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/remind'',
    body := ''{}''::jsonb,
    headers := jsonb_build_object(
      ''Content-Type'', ''application/json'',
      ''x-reminder-key'', (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')
    ),
    timeout_milliseconds := 30000
  );
');
select cron.schedule('line-reminder-morning-retry', '0 0 * * *', '
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/remind'',
    body := ''{}''::jsonb,
    headers := jsonb_build_object(
      ''Content-Type'', ''application/json'',
      ''x-reminder-key'', (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')
    ),
    timeout_milliseconds := 30000
  );
');
select cron.schedule('line-weekend-vote', '15 12 * * 4', '
  select net.http_post(
    url := ''https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook/vote-start'',
    headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-reminder-key'',
      (select decrypted_secret from vault.decrypted_secrets where name = ''line_reminder_key'')),
    body := ''{}''::jsonb,
    timeout_milliseconds := 55000
  );
');
