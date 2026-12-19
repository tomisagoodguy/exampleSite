-- 投票的內部小函式不再對外開放（change: db-vote-helpers-lock）
-- 專案：adventure-map（ugjqncbaaeghujjpkvnv）
-- 問題：dating_map_vote.sql 只寫了 revoke ... from public，但 Supabase 對 public schema 的新函式
--      預設另外給 anon、authenticated 執行權。這 4 支是 SECURITY DEFINER、又沒檢查密碼，
--      拿到網站公開金鑰的人就能直接呼叫，讀到投票題目、誰投了什麼，和每個人 30 天內想去的路線。
-- 做法：只收回 anon、authenticated 的執行權。網頁和 LINE 都是透過有檢查密碼的
--      dating_map_vote_start／cast／current／cancel 間接用到它們（那幾支以擁有者身分執行，不受影響），
--      程式裡沒有直接呼叫這 4 支。

revoke execute on function public.dating_map_vote_people() from anon, authenticated;
revoke execute on function public.dating_map_vote_next_turn() from anon, authenticated;
revoke execute on function public.dating_map_vote_wants(text) from anon, authenticated;
revoke execute on function public.dating_map_vote_json(bigint) from anon, authenticated;

-- 檢查：四支都應該只剩 postgres 與 service_role
-- select p.proname, p.proacl from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--  where n.nspname = 'public' and p.proname in ('dating_map_vote_people','dating_map_vote_next_turn','dating_map_vote_wants','dating_map_vote_json');

-- 還原：grant execute on function ...（同上四支） to anon, authenticated;
