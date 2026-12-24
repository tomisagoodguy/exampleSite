## Context

`line-webhook` 部署在舊 Supabase 專案，資料在 adventure-map 專案。函式用 publishable key 加 header `x-dating-map-pass` 存取資料，這組密碼就是兩人共用的網頁密碼。`handleEvent` 依 `LINE_USER_MAP` 認人，文字交給 `parseText`；`記 12/15 買票 500` 這種文字目前會被當成記帳草稿。

2026-12-11 查詢 adventure-map：`pg_cron` 1.6.4 與 `pg_net` 0.20.4 可安裝但未啟用，`supabase_vault` 0.3.2 已安裝。public schema 的新表與新函式預設會授權給 `anon`。

LINE 官方文件：clipboard action 需要 LINE 14.0.0 以上，`clipboardText` 上限 1000 字；push 支援 `X-Line-Retry-Key` 防止重複處理。

## Goals / Non-Goals

**Goals:**

- 主人用一句話記下提醒，到時在早上的訊息看到
- 每天一則推播，附一句能複製後自己修改的話
- 內容只有主人看得到，不進 repo、不上網頁

**Non-Goals:**

- 不自動傳訊息給主人以外的人
- 不用 AI 產生句子，也不分析聊天內容
- 不做晚上或指定時刻的推播，一天只有早上一則
- 不做難過時的小抄；這個功能先用兩週，再決定要不要另開 change
- 不做網頁管理畫面；批次匯入句子直接用 SQL
- 不改記帳、出遊推薦與 `line-webhook/push`
- 不合併 `suggest.ts` 的天氣程式，它挑的是出遊地點的週末天氣

## Decisions

### 指令只在主人的私訊有效

secret `LINE_REMINDER_OWNER` 存主人在 `LINE_USER_MAP` 的名字。事件的 `source.type` 是 `user`、傳訊者是主人，文字才進提醒流程；其他情況一律照原本流程。這樣群組裡不會露出提醒內容，別人的行為也不變。未設定此 secret 時整個功能關閉。

`記` 後面要有空白才算提醒，所以 `記帳` 不受影響。主人私訊的 `記 …` 就算結尾是數字也當提醒。

### 用獨立密鑰，不用網頁密碼

網頁密碼是共用的，拿它保護等於沒有保護。隨機密鑰存在 adventure-map 的 Vault（名稱 `line_reminder_key`），同一個值設成函式的 secret `LINE_REMINDER_KEY`。RPC 是 `SECURITY DEFINER`，內部與 Vault 的值比對，不符就丟錯。三張表開 RLS、不建 policy，並撤回 `anon`、`authenticated` 的權限。

替代方案是把 service role key 放進函式，但外洩時整個資料庫都會失守，這把密鑰只能動提醒。

### 日期用固定規則解析

`remind.ts` 內的純函式解析 `今天`、`明天`、`後天`、`週一`～`週日`、`下週一`～`下週日`、`M/D`。一週從週一開始。`M/D` 取今天或之後最近的一天，跟記帳取過去日期的規則相反，所以不共用 `parse.ts` 的 `resolveMonthDay`。看不懂日期時回用法範例，不猜、不寫入。

### 完成就刪除資料列

按「完成」直接刪掉那一列，資料庫不累積私人紀錄。回覆會帶原文，按錯可以再記一次。每年的提醒按了也是刪除，按鈕用 🗑 區分。

### 一則早上推播涵蓋今天與明天

訊息依序是天氣、今天、明天、還沒做、快到了。明天的事提前一天出現，就不用另外在前一晚推播。一次性的事過期後，連續 7 天列在「還沒做」，之後只留在 `提醒`。每年的日子在 7 天前、1 天前和當天出現。

### 句子只從句庫挑

句庫都是主人自己寫或挑過的。優先從沒用過的隨機挑，都用過就挑 30 天以上沒用的。都不符合就不附句子，改提醒句庫用完，不拿最近用過的頂替。能用的剩不到 5 句時，訊息附一行提醒。

`記 明天 還書｜記得帶書` 在 `｜` 或 `|` 後面可以先寫好要說的話，當天優先用它。沒寫就用句庫，不自動把提醒內容套成句子，因為很容易不通順。

### 複製按鈕用 Flex Message

Quick Reply 在下一則訊息出現後就消失，所以用 Flex 的按鈕加 clipboard action，整天都能按。使用者貼到聊天室、修改後自己送出。句子上限 200 字，遠低於 clipboard 的 1000 字。`altText` 只寫「早安提醒」，鎖定畫面不會顯示內容。

### 排程用 pg_cron 並防止重複推播

`pg_cron` 在 UTC 23:50 與 00:00（台北 7:50、8:00）用 `pg_net` 呼叫 `line-webhook/remind`，密鑰從 Vault 讀。8:00 那次是補送。claude.ai 的雲端排程會晚幾分鐘，所以不用。

`dating_map_reminder_runs` 每天一列，存當天挑到的句子、固定的 retry key 與送出時間。已有送出時間就不再送；逾時等結果不明的情況，補送沿用同一個 retry key，LINE 回 409 視為已送達。

### 天氣失敗不擋推播

向 Open-Meteo 查台北今天的最低、最高溫與降雨機率，8 秒逾時。查不到就省略天氣那行，其他照送。

## Implementation Contract

**指令（主人私訊）：**

| 訊息 | 結果 |
| --- | --- |
| `記 12/15 還書` | 存提醒，回日期、星期與內容，附取消按鈕 |
| `記 明天 還書｜記得帶書` | 同上，另存當天要用的句子 |
| `記 每年 3/1 繳年費` | 存每年的提醒 |
| `記 還書` | 回用法範例，不寫入 |
| `提醒` | 依日期列出最多 12 件，每件一顆按鈕 |
| `句子 早安` | 存進句庫，回能用的句數；重複的不另存 |
| `句子` | 回能用的句數 |

**資料：**

```sql
dating_map_reminders (
  id bigint generated always as identity primary key,
  due_on date not null,          -- 每年的提醒存第一次發生的日期
  yearly boolean not null default false,
  body text not null,            -- 1–100 字
  phrase text,                   -- 1–200 字，可空
  line_message_id text not null unique,
  created_at timestamptz not null default now()
)
dating_map_reminder_phrases (
  id bigint generated always as identity primary key,
  body text not null unique,     -- 1–200 字
  last_used_on date,
  created_at timestamptz not null default now()
)
dating_map_reminder_runs (
  run_on date primary key,
  phrase_id bigint references dating_map_reminder_phrases(id) on delete set null,
  retry_key uuid not null default gen_random_uuid(),
  sent_at timestamptz
)
```

**RPC（第一個參數都是 `p_key`）：** `dating_map_reminder_add`、`dating_map_reminder_list`、`dating_map_reminder_finish`、`dating_map_reminder_add_phrase`、`dating_map_reminder_phrase_stats`、`dating_map_reminder_prepare(p_key, p_today)`（建立或取回當天的 run，選好句子，回傳提醒、句子、retry key、是否已送）、`dating_map_reminder_mark_sent(p_key, p_today)`（寫入送出時間與句子的使用日期）。

`line_message_id` 防止 LINE 重送 webhook 時存成兩筆。

**路由 `POST line-webhook/remind`：** header `x-reminder-key`。

| 狀況 | 狀態碼 | 內容 |
| --- | --- | --- |
| 送出成功，或 LINE 回 409 | 200 | `{"status":"sent"}` |
| 當天已送過 | 200 | `{"status":"already"}` |
| 密鑰錯 | 403 | `{"error":"forbidden"}` |
| secret 缺少，或主人不在 `LINE_USER_MAP` | 503 | `{"error":"unavailable"}` |
| 資料庫或 LINE 失敗 | 502 | `{"error":"failed"}`，不寫送出時間 |

**失敗與隱私：** 指令失敗時回既有的失敗訊息。log 只寫狀態碼與錯誤代碼，不寫提醒、句子或密鑰。repo、migration、測試與文件只用「還書」這類虛構例子。

**驗收：** 每項由 tasks 的驗證步驟確認；記帳、出遊推薦、`/push`、`/liff` 的行為不變。

**範圍內：** 三張表、上述 RPC、排程、`remind.ts`、`index.ts` 的分流與路由、CLAUDE.md。**範圍外：** Goals / Non-Goals 列出的項目。

## Risks / Trade-offs

- [LINE 推播額度不足] → 每月最多多 31 則；上線前到 LINE 後台確認方案額度與目前用量，不夠就不啟用排程
- [LINE 版本低於 14.0.0，複製按鈕不能用] → 句子同時寫在訊息本文，可以長按複製
- [7:50 與 8:00 都失敗] → 當天收不到，`提醒` 指令仍可查；不再加更多重試
- [公開 repo 洩漏內容] → 句子與日期只經由 LINE 或 SQL Editor 進資料庫，不寫進 migration
- [工作目錄有別人未提交的 `suggest.ts`、`hours.ts`] → 只提交本 change 的檔案；部署前確認這兩個檔的狀態，避免把未完成的內容一起部署

## Migration Plan

1. 套用 migration，產生密鑰存入 Vault，並設成函式 secrets
2. 部署函式，排程先不建立
3. 主人試用指令，手動呼叫 `/remind` 收到一則測試
4. 確認後建立兩個 cron job

停用：`cron.unschedule` 兩個 job，或移除 `LINE_REMINDER_OWNER`。資料表保留，不需要刪除。
