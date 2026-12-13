# 三組金鑰怎麼申請、放哪裡

金鑰一律放舊專案 `zvomerdcsxvuymnpuvxk` 的 Edge Function secrets（Supabase 後台 → Edge Functions → Secrets），**不要寫進程式或 commit**。沒設的那一組功能會自動跳過，其他照常。

## 1. 中央氣象署（`CWA_API_KEY`）

1. 到 https://opendata.cwa.gov.tw 右上「登入/註冊」，用 email 註冊會員並完成信箱驗證
2. 登入後點「取得授權碼」，複製那串 `CWA-` 開頭的碼
3. secret 名稱 `CWA_API_KEY`

## 2. 環境部空品（`MOENV_API_KEY`）

1. 到 https://data.moenv.gov.tw 右上「登入」→ 註冊會員，完成信箱驗證
2. 登入後到「會員專區」申請 API Key（會寄到信箱）
3. secret 名稱 `MOENV_API_KEY`

## 3. 交通部 TDX（`TDX_CLIENT_ID`、`TDX_CLIENT_SECRET`）

1. 到 https://tdx.transportdata.tw 註冊會員，完成信箱驗證；TDX 會人工審核，通常隔天內開通
2. 開通後到「會員中心 → 資料服務 → API 金鑰」，複製 Client Id 與 Client Secret（一個會員最多 3 組）
3. secret 名稱 `TDX_CLIENT_ID`、`TDX_CLIENT_SECRET`

免費會員有呼叫量上限（超過回 429），一次「即時交通」約打 3–5 次。

## 設好之後

重新部署 line-webhook（`project_id` 用 `zvomerdcsxvuymnpuvxk`），再照 `tasks.md` 2.3 實測。
