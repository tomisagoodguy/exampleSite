/** 公帳的 LINE webhook：部署時要關 verify_jwt，LINE 不帶 JWT，這裡自己驗 x-line-signature */
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { METHOD_LABEL, parseText, todayInTaipei, type Draft, type Method } from './parse.ts';
import { FEEDBACK_OPTIONS, MONTH_PICK_PAGE, dailyMessage, exploreMessage, feedbackAskMessage, foodMenu, goMenu, lightUpMessage, matchMessage, monthPicksMessage, rainPlanMessage, rainStatusText, voteMessage, type FeedbackDueItem, type Message, type OutingStep } from './cards.ts';
import {
  FOOD,
  PRICE_TIER,
  computeMidpoint,
  findFood,
  foodAt,
  foodNearHome,
  getRecentLocations,
  getSavedLocation,
  isValidCoord,
  locationLabel,
  roundCoord,
  setPendingFood,
  setSavedLocation,
  type FoodKind,
  type PriceTier,
} from './food.ts';
import { MEALS, listInfo, type ListPick, type Meal } from './foodrules.ts';
import { DETECTIVE_PERSON, ORIGIN, fetchGuide, isWet, monthPicksFor, suggest, tomorrowDate, weekendDates } from './suggest.ts';
import { displayName } from './taste.ts';
import { DAILY_JOB, dailyRecipients, fetchSaved, newMatches, pushedToday, savedPicks } from './daily.ts';
import { checkRain, decodeKeep, decodeSwap, encodeSwap, decodeUndo, encodeUndo, fetchAreaForecast, keepPlan, needsPlanB, rainRecipients, recordSwap, swapToPlanB, undoSwap, type RainCheck } from './rain.ts';
import { keptLine, runRainMorning, type MorningItem } from './rainauto.ts';
import { runNightCheck, saveNightCheck } from './nightcheck.ts';
import { nightCheckText, type NightCheckResult } from './nightcheck-core.ts';
import { cancelVote, castVote, currentVote, startVote } from './vote.ts';
import { decodeVote, resultText, startFailText, type Choice, type VoteStart, type VoteState } from './vote-core.ts';
import { PICK_USAGE, blindFoodAt, isPickStep, pickMessage, type PickStep } from './pick.ts';
import { accuracyReport } from './accuracy.ts';
import { isOutingStep, isWeeklyPicks, logOuting, outingMessage, weatherTag, weeklyMessage } from './outing.ts';
import { EVENT_REACT_RE, eventReply, isEventStep, reactToEvent, syncEvents, weeklyEventsMessage, type EventStep } from './events.ts';
import { transitReport } from './tdx.ts';
import { finishReminder, parseReminder, runReminder, sendMorning, type ReminderStep } from './remind.ts';
import { isWishStep, runReaction, runWish, wishList, type WishReply, type WishStep } from './wish.ts';
import { isReactionStep, type ReactionStep } from './reactions.ts';
import { extractPlaceNames, isPasteStep, looksLikePastedPost, pasteData, pastePrefix, PASTE_MAX, type PasteStep } from './pasteparse.ts';
import { pasteListText, pasteSavedText, resolvePaste, savePasted } from './paste.ts';
import { isPushJob, pushJobRun, reportJobRun, runFreshnessCheck, runHealthCheck } from './upkeep.ts';
import { lightUpView } from './lightup.ts';
import { exploreView } from './explore.ts';
import { listedNearText } from './foodlists.ts';
import { feastReact, feastReply, isFeastReactStep, isFeastStep, NO_DATE, type FeastReactStep, type FeastStep } from './feast.ts';
import { fetchMealStops } from './mealdb.ts';
import { webFoodReply, webFoodStep } from './webfood.ts';
import { answerDuel, isDuelData, startDuel, tasteReport, type DetectiveReply } from './detective.ts';
import { planDay, planRoute } from './dayplan.ts';
import { dayPlanMessage, routeText } from './dayplan-cards.ts';
import { checkupReply } from './checkup.ts';
import { TRIP_USAGE, planTripReply, tripCommand, type TripRequest } from './tripplan.ts';
import { feedbackView } from './feedback.ts';
import { feedbackHistoryText } from './feedback-core.ts';
import { offlineReply, tripNextReply } from './offline.ts';
import { parseRecall, recallPlace, recallYearAgo } from './recall.ts';
import { travelNews } from './travelnews.ts';
import { extractLinks, hasLink, type LinkCandidate } from './linkparse.ts';
import { isLinkPick, optionLabel, pickData, pickToCandidate, resolveLink, saveCandidate, withBadges, type Resolved } from './linkshare.ts';
import { nearbyText } from './nearby.ts';
import { nearbyFor } from './nearby-db.ts';
import { GROUP_HELP, GROUP_ID_RE, boundGroup, groupStatusText, setGroup } from './group.ts';
import { MENU_NAME, MENU_PREFIX, cleanLiffId, imageUrl, richMenuBody } from './richmenu.ts';
import { balanceThrough, expensesIn, monthlyBudgetFrom, spendByCategory, sumAmount } from './ledger-rules.ts';
import { afterSaveLines, budgetLines, drinkLine } from './ledger-line.ts';
import { toWebReply } from './webview.ts';
import { alertsOn, fetchCwaWarnings, splitArea } from './cwa.ts';
import { MENU_TEXT, UNKNOWN_TEXT, WEB_ASK_TYPES, fillByKey, fillText, isFillStep } from './menu.ts';
import { menuMessage } from './menu-cards.ts';

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

interface LineMessage {
  type: string;
  id: string;
  text?: string;
  title?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
}

interface LineEvent {
  type: string;
  replyToken?: string;
  source?: { type?: string; userId?: string; groupId?: string; roomId?: string };
  message?: LineMessage;
  postback?: { data: string };
}

interface QuickReplyItem {
  type: 'action';
  action:
    | { type: 'postback'; label: string; data: string; displayText: string }
    | { type: 'message'; label: string; text: string }
    | { type: 'uri'; label: string; uri: string }
    | { type: 'location'; label: string };
}

/** 這則訊息從哪來：group 是兩人群組的 ID（私訊為 null）；群組裡只回確定有東西的，不打擾聊天 */
interface Ctx {
  group: string | null;
  /** 一對一私訊（或網頁小幫手）；群組、多人聊天室是 false，看不懂的話不出聲 */
  direct: boolean;
}

const DIRECT: Ctx = { group: null, direct: true };

interface Category {
  key: string;
  label: string;
  emoji: string;
  hidden: boolean;
  /** 分類每月上限（網頁「⚙️ 分類」設的）；null＝不設 */
  monthly_budget: number | null;
}

/** 草稿放在 postback 裡來回傳：s 步驟、m 原訊息 id、w 記帳的人、a 金額、n 備註、d 日期、c 分類、p 付款方式 */
interface Postback {
  s: 'cat' | 'pay' | 'no' | 'undo';
  w: string;
  m?: string;
  a?: number;
  n?: string;
  d?: string;
  c?: string;
  p?: Method;
}

type ExpenseStep = Postback & { m: string; a: number; n: string; d: string };
/** drink 只有表單會帶；沒帶時由 RPC 依分類判斷 */
type CompleteStep = ExpenseStep & { c: string; p: Method; drink?: boolean };

interface LedgerRow {
  kind: string;
  amount: number;
  method: string;
  checked: boolean;
  spent_on: string;
  category: string | null;
  /** 🧋 寶寶的飲料標記（網頁和 LINE 同一個欄位） */
  is_drink: boolean;
}

interface UndoResult {
  status: 'deleted' | 'checked' | 'none';
  note: string | null;
  amount: number | null;
}

const METHOD_EMOJI: Record<Method, string> = { card: '💳', account: '🏦', own: '👛' };
const LABEL_MAX = 20;
const CATEGORY_BUTTONS_MAX = 12;
const QUICK_REPLY_MAX = 13;
const NOTE_MAX = 60;
const AMOUNT_MAX = 9_999_999;
const FORM_ORIGIN = 'https://tomisagoodguy.github.io';
const PAGE = 1000;
/** LINE 單則文字上限 5000 字，留一點餘裕 */
const PUSH_TEXT_MAX = 4500;
const FAILURE_TEXT = '⚠️ 沒有成功，請再試一次或到網頁操作';

const money = (n: number) => `$${n.toLocaleString('en-US')}`;
const shortDate = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

async function verifySignature(body: string, signature: string, secret: string): Promise<boolean> {
  let expected: Uint8Array<ArrayBuffer>;
  try {
    expected = Uint8Array.from(atob(signature), (c) => c.charCodeAt(0));
  } catch {
    return false;
  }
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );
  return crypto.subtle.verify('HMAC', key, expected, encoder.encode(body));
}

function loadUsers(): Record<string, string> {
  try {
    const users: unknown = JSON.parse(Deno.env.get('LINE_USER_MAP') ?? '{}');
    if (users && typeof users === 'object' && !Array.isArray(users)) {
      return users as Record<string, string>;
    }
    console.error('[line-webhook] LINE_USER_MAP 必須是物件');
  } catch {
    console.error('[line-webhook] LINE_USER_MAP 不是合法 JSON');
  }
  return {};
}

function base64Utf8(text: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(text)));
}

function passphrase(): string {
  const value = Deno.env.get('DATING_MAP_PASSPHRASE');
  if (!value) throw new Error('DATING_MAP_PASSPHRASE 未設定');
  return value;
}

/**
 * 破關地圖的資料庫在獨立專案 adventure-map；這支函式仍部署在 my-case-tracker（LINE 的 webhook 網址與 secrets 都在那），
 * 所以不用自動提供的 SUPABASE_URL，改連這裡寫的網址。publishable key 本來就公開在網頁上。
 */
const DB_URL = 'https://ugjqncbaaeghujjpkvnv.supabase.co';
const DB_KEY = 'sb_publishable_9ollFNeSr2qtQy_B1RVUig_aFuGWpk-';

/** 跟前端同一組權限：anon key＋密碼 header；操作者帶進 header，改帳紀錄才記得到人 */
function dbFor(actor: string): SupabaseClient {
  return createClient(DB_URL, DB_KEY, {
    auth: { persistSession: false },
    global: {
      headers: { 'x-dating-map-pass': passphrase(), 'x-dating-map-who': base64Utf8(actor) },
    },
  });
}

/** 臨時想出門或吃東西也從同一排按鈕開始；text 是 parse.ts 的指令 */
const IDEA_BUTTONS: QuickReplyItem[] = [
  { type: 'action', action: { type: 'message', label: '🗺️ 去哪玩', text: '去哪玩' } },
  { type: 'action', action: { type: 'message', label: '🎪 最近活動', text: '最近活動' } },
  { type: 'action', action: { type: 'message', label: '🍴 找吃的', text: '找吃的' } },
  { type: 'action', action: { type: 'message', label: '📝 想做清單', text: '想做清單' } },
];

/** 去哪玩的卡片底下也放一顆，挑行程時順手看清單 */
/** 🌟 本月首選：跟網頁「這個月先去」同一支 monthPicks；Quick Reply 換上個月／下個月 */
async function replyMonthPicks(db: SupabaseClient, replyToken: string, month: number, page = 1): Promise<void> {
  let picks: Awaited<ReturnType<typeof monthPicksFor>>;
  try {
    picks = await monthPicksFor(db, month);
  } catch (err) {
    console.error('[line-webhook] 本月首選失敗', err instanceof Error ? err.message : JSON.stringify(err));
    await reply(replyToken, '本月首選暫時讀不到，等一下再傳一次');
    return;
  }
  const prev = month === 1 ? 12 : month - 1;
  const next = month === 12 ? 1 : month + 1;
  const items: QuickReplyItem[] = [
    { type: 'action', action: { type: 'message', label: `⬅️ ${prev}月`, text: `${prev}月去哪玩` } },
    { type: 'action', action: { type: 'message', label: `${next}月 ➡️`, text: `${next}月去哪玩` } },
    WISH_LIST_BUTTON,
  ];
  if (!picks.length) {
    await reply(replyToken, `${month}月還找不到適合的路線，看看別的月份？`, items);
    return;
  }
  if ((page - 1) * MONTH_PICK_PAGE >= picks.length) {
    await reply(replyToken, `${month}月的 ${picks.length} 條都看完了，看看別的月份？`, items);
    return;
  }
  await replyMessage(replyToken, monthPicksMessage(month, picks, page), items);
}

const WISH_LIST_BUTTON: QuickReplyItem = { type: 'action', action: { type: 'message', label: '📝 想做清單', text: '想做清單' } };

/** 每則回覆都放，不用記關鍵字 */
const MENU_BUTTON: QuickReplyItem = { type: 'action', action: { type: 'message', label: '📋 全部功能', text: MENU_TEXT } };

/** 每則回覆都附表單與全部功能按鈕；Quick Reply 滿了就不加，選單優先。正在選分類或付款方式、卡片自己有按鈕時不加出遊的 */
function withEntryButtons(items: QuickReplyItem[], isCard: boolean): QuickReplyItem[] {
  if (items.length >= QUICK_REPLY_MAX) return items;
  const liffId = Deno.env.get('LINE_LIFF_ID');
  const form: QuickReplyItem[] = liffId
    ? [{ type: 'action', action: { type: 'uri', label: '📝 記一筆', uri: `https://liff.line.me/${liffId}` } }]
    : [];
  return [...items, MENU_BUTTON, ...form, ...(isCard || items.length > 1 ? [] : IDEA_BUTTONS)].slice(0, QUICK_REPLY_MAX);
}

/** /web-ask 進行中的回覆收集處；key 是 web: 開頭的假 replyToken */
const webCaptures = new Map<string, { message: Message; items: QuickReplyItem[] }[]>();

async function reply(replyToken: string, text: string, items?: QuickReplyItem[]): Promise<void> {
  await replyMessage(replyToken, { type: 'text', text }, items);
}

async function replyMessage(replyToken: string, message: Message, items?: QuickReplyItem[], before: Message[] = []): Promise<void> {
  // 網頁 /web-ask 借用同一支處理函式：回覆收起來轉成網頁格式，不送 LINE
  const captured = webCaptures.get(replyToken);
  if (captured) {
    captured.push(...before.map((m) => ({ message: m, items: [] })), { message, items: items ?? [] });
    return;
  }
  const token = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN');
  if (!token) {
    console.error('[line-webhook] LINE_CHANNEL_ACCESS_TOKEN 未設定');
    return;
  }
  const quick = withEntryButtons(items ?? [], message.type === 'flex');
  const res = await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      replyToken,
      // 一次最多 5 則；Quick Reply 只能掛在最後一則
      messages: [...before.slice(0, 4), { ...message, ...(quick.length ? { quickReply: { items: quick } } : {}) }],
    }),
  });
  if (res.ok) return;
  console.error('[line-webhook] reply 失敗', res.status, await res.text());
  // 卡片被 LINE 拒收時 replyToken 還沒用掉，至少回一句話
  if (message.type === 'flex') await reply(replyToken, FAILURE_TEXT);
}

function button(label: string, data: Postback | ReminderStep | OutingStep | EventStep | WishStep | ReactionStep | PasteStep | FeastStep | FeastReactStep): QuickReplyItem {
  const chars = Array.from(label);
  const short = chars.length > LABEL_MAX ? `${chars.slice(0, LABEL_MAX - 1).join('')}…` : label;
  return {
    type: 'action',
    action: { type: 'postback', label: short, data: JSON.stringify(data), displayText: short },
  };
}

const locationButton = (label = '📍 分享目前位置'): QuickReplyItem => ({
  type: 'action',
  action: { type: 'location', label },
});

const messageButton = (label: string, text: string): QuickReplyItem => ({
  type: 'action',
  action: { type: 'message', label, text },
});


function linkPickButton(c: LinkCandidate, url: string): QuickReplyItem {
  const chars = Array.from(optionLabel(c));
  const label = chars.length > LABEL_MAX ? `${chars.slice(0, LABEL_MAX - 1).join('')}…` : chars.join('');
  return { type: 'action', action: { type: 'postback', label, data: JSON.stringify(pickData(c, url)), displayText: label } };
}

/**
 * 同一個 Supabase 專案還跑著別的重查詢，尖峰時連幾十筆的小表都會撞到 anon 的 3 秒 statement timeout（57014）。
 * 只給唯讀查詢用：等一下再查一次，寫入不重試以免重複記帳。
 */
async function retryOnTimeout<T extends { error: { code?: string } | null }>(run: () => PromiseLike<T>): Promise<T> {
  const first = await run();
  if (first.error?.code !== '57014') return first;
  await new Promise((resolve) => setTimeout(resolve, 1500));
  return await run();
}

async function fetchCategories(db: SupabaseClient): Promise<Category[]> {
  const { data, error } = await retryOnTimeout(() =>
    db.from('dating_map_ledger_categories').select('key,label,emoji,hidden,monthly_budget').order('sort_order')
  );
  if (error) throw error;
  // 密碼不對時 RLS 回空陣列而不是錯誤，這裡不擋會變成沒有分類的空選單
  if (!data?.length) throw new Error('讀不到分類，請確認 DATING_MAP_PASSPHRASE');
  return data as Category[];
}

/** 分頁讀完全部流水，超過 PostgREST 單次上限也算得對 */
async function fetchLedger(db: SupabaseClient): Promise<LedgerRow[]> {
  const rows: LedgerRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await retryOnTimeout(() =>
      db
        .from('dating_map_ledger')
        .select('kind,amount,method,checked,spent_on,category,is_drink')
        .order('id')
        .range(from, from + PAGE - 1)
    );
    if (error) throw error;
    rows.push(...((data ?? []) as LedgerRow[]));
    if (!data || data.length < PAGE) return rows;
  }
}

/** 每月總預算（dating_map_settings.ledger_monthly_budget）；讀不到沿用和網頁一樣的備援值 */
async function fetchMonthlyBudget(db: SupabaseClient): Promise<number | null> {
  try {
    const { data, error } = await db.from('dating_map_settings').select('key,value').eq('key', 'ledger_monthly_budget');
    if (error) throw error;
    return monthlyBudgetFrom((data ?? []) as { key: string; value: unknown }[]);
  } catch (err) {
    console.error('[line-webhook] 每月總預算讀取失敗', err instanceof Error ? err.message : 'unknown');
    return monthlyBudgetFrom([]);
  }
}

async function askCategory(
  db: SupabaseClient,
  replyToken: string,
  actor: string,
  messageId: string,
  draft: Draft
): Promise<void> {
  const categories = (await fetchCategories(db)).filter((c) => !c.hidden);
  const base: Postback = {
    s: 'cat',
    w: actor,
    m: messageId,
    a: draft.amount,
    n: draft.note,
    d: draft.date,
    ...(draft.method ? { p: draft.method } : {}),
  };
  const items = categories
    .slice(0, CATEGORY_BUTTONS_MAX)
    .map((c) => button(`${c.emoji} ${c.label}`, { ...base, c: c.key }));
  items.push(button('取消', { s: 'no', w: actor }));
  await reply(replyToken, `💰 ${draft.note} ${money(draft.amount)}（${shortDate(draft.date)}）\n選分類`, items);
}

async function askMethod(replyToken: string, step: ExpenseStep): Promise<void> {
  const items = (Object.entries(METHOD_LABEL) as [Method, string][]).map(([method, label]) =>
    button(`${METHOD_EMOJI[method]} ${label}`, { ...step, s: 'pay', p: method })
  );
  items.push(button('取消', { s: 'no', w: step.w }));
  await reply(replyToken, `💰 ${step.n} ${money(step.a)}\n選付款方式`, items);
}

/** 寫入並組出摘要；同一個 m 重複送出時 created 為 false */
async function recordExpense(
  db: SupabaseClient,
  step: CompleteStep
): Promise<{ created: boolean; summary: string }> {
  const { data, error } = await db.rpc('dating_map_line_save_expense', {
    p_passphrase: passphrase(),
    p_message_id: step.m,
    p_spent_on: step.d,
    p_amount: step.a,
    p_category: step.c,
    p_method: step.p,
    p_actor: step.w,
    p_note: step.n,
    ...(step.drink === undefined ? {} : { p_is_drink: step.drink }),
  });
  if (error) throw error;

  const created = (data as { created: boolean }[])[0]?.created ?? false;
  const category = (await fetchCategories(db)).find((c) => c.key === step.c);
  const parts = [
    category ? `${category.emoji} ${category.label}` : step.c,
    METHOD_LABEL[step.p],
    step.w,
    shortDate(step.d),
  ];
  return { created, summary: `✅ ${step.n} ${money(step.a)}\n${parts.join('・')}` };
}

async function saveExpense(db: SupabaseClient, replyToken: string, step: CompleteStep): Promise<void> {
  const { created, summary } = await recordExpense(db, step);
  if (!created) {
    await reply(replyToken, '這筆已經記過了');
    return;
  }
  // 預算用到 9 成以上、或這筆是飲料，就在同一則回覆多一兩行（和網頁同一份規則；讀不到就只回原本那行）
  let extra: string[] = [];
  try {
    const [rows, categories, monthlyBudget] = await Promise.all([fetchLedger(db), fetchCategories(db), fetchMonthlyBudget(db)]);
    // 打字記帳沒帶飲料勾選時，RPC 依分類判斷（咖啡甜點＝飲料），這裡用同一條
    const drink = step.drink ?? step.c === 'cafe';
    extra = afterSaveLines(rows, categories, monthlyBudget, todayInTaipei(), { category: step.c, drink, spentOn: step.d });
  } catch (err) {
    console.error('[line-webhook] 記帳後預算讀取失敗', err instanceof Error ? err.message : 'unknown');
  }
  await reply(replyToken, [summary, ...extra].join('\n'), [button('↩️ 復原', { s: 'undo', w: step.w, m: step.m })]);
}

/** 文字 復原 刪最新一筆；按鈕帶 messageId，只刪它顯示的那筆，連點才不會多刪前一筆 */
async function undo(
  db: SupabaseClient,
  replyToken: string,
  actor: string,
  messageId?: string
): Promise<void> {
  const { data, error } = await db.rpc('dating_map_line_undo', {
    p_passphrase: passphrase(),
    p_actor: actor,
    ...(messageId ? { p_message_id: messageId } : {}),
  });
  if (error) throw error;

  const result = (data as UndoResult[])[0];
  if (result?.status === 'deleted') {
    await reply(replyToken, `↩️ 已復原：${result.note ?? '這筆'} ${money(result.amount ?? 0)}`);
  } else if (result?.status === 'checked') {
    await reply(replyToken, '這筆已經核對過，請到網頁修改');
  } else {
    await reply(replyToken, '沒有可以復原的帳');
  }
}

/** 本月總額與分類小計，金額大的在前；算法在 ledger-rules.ts，網頁 💰 公帳用同一份 */
function monthSummary(rows: LedgerRow[], categories: Category[], today: string): string {
  const month = today.slice(0, 7);
  const lines = spendByCategory(rows, month).map(({ key, amount }) => {
    const category = categories.find((c) => c.key === key);
    return `${category ? `${category.emoji} ${category.label}` : key} ${money(amount)}`;
  });
  const total = sumAmount(expensesIn(rows, month));
  return [`📅 ${Number(month.slice(5))} 月花了 ${money(total)}`, ...lines].join('\n');
}

/** 本月小計後面接 🎯 預算和 🧋 寶寶的飲料（和網頁 💰 公帳回顧同一份算法） */
function monthDetail(rows: LedgerRow[], categories: Category[], monthlyBudget: number | null, today: string): string {
  const budget = budgetLines(rows, categories, monthlyBudget, today);
  return [monthSummary(rows, categories, today), ...(budget.length ? ['', ...budget] : []), '', drinkLine(rows, today)].join('\n');
}

async function replyBalance(db: SupabaseClient, replyToken: string, today: string): Promise<void> {
  const [rows, categories, monthlyBudget] = await Promise.all([fetchLedger(db), fetchCategories(db), fetchMonthlyBudget(db)]);
  const balance = balanceThrough(rows, today);
  await reply(replyToken, `🐷 公帳餘額 ${money(balance)}\n\n${monthDetail(rows, categories, monthlyBudget, today)}`);
}

async function replyMonth(db: SupabaseClient, replyToken: string, today: string): Promise<void> {
  const [rows, categories, monthlyBudget] = await Promise.all([fetchLedger(db), fetchCategories(db), fetchMonthlyBudget(db)]);
  await reply(replyToken, monthDetail(rows, categories, monthlyBudget, today));
}

/** 點「找吃的」時請使用者分享 LINE 當下定位；30 分鐘內有定位則順便提供沿用選項 */
/** 「附近交通」：用 30 分鐘內的 LINE 定位查 YouBike 與公車；沒有定位先請對方分享 */
async function replyTransit(db: SupabaseClient, replyToken: string, actor: string): Promise<void> {
  const recent = await getSavedLocation(db, actor);
  if (!recent) {
    await reply(replyToken, '先分享一下目前位置，再打一次「附近交通」，我就查附近的 YouBike 和公車', [locationButton('📍 分享目前位置')]);
    return;
  }
  const text = await transitReport({ lat: recent.lat, lng: recent.lng, name: recent.label });
  await reply(replyToken, text, [locationButton('📍 換個位置'), messageButton('🚌 再查一次', '附近交通')]);
}

/** 「附近名店」：只讀資料庫的美食名單，不用 Google 配額；沒有近期定位就用士林站 */
async function replyFoodLists(db: SupabaseClient, replyToken: string, actor: string): Promise<void> {
  const text = await foodListsText(db, actor, null, '\n\n（沒有你的近期位置，先用士林站；分享位置後再打一次「附近名店」）');
  await reply(replyToken, text, [locationButton('📍 分享目前位置'), messageButton('🍴 找吃的', '找吃的')]);
}

/** 附近名店的文字：有給位置（網頁定位）用那裡，否則用 LINE 存的近期定位，都沒有就用士林站並附上 noLocationHint */
async function foodListsText(
  db: SupabaseClient,
  actor: string,
  given: { lat: number; lng: number } | null,
  noLocationHint: string
): Promise<string> {
  const recent = given ? null : await getSavedLocation(db, actor);
  const at = given ? { ...given, label: '你' } : recent ?? { lat: ORIGIN.lat, lng: ORIGIN.lng, label: '士林站' };
  const label = given ? '你' : recent ? (recent.label === '目前位置' ? '你' : recent.label) : '士林站';
  const { text } = await listedNearText(db, at, label);
  return given || recent ? text : text + noLocationHint;
}

/** 🥂 吃大餐：選類型就列全部（預設平常日、不限預算），日子和預算在下面的按鈕換 */
async function replyFeast(db: SupabaseClient, replyToken: string, actor: string, step: FeastStep): Promise<void> {
  // 30 分鐘內分享過定位就從那裡算距離，否則士林站
  const recent = step.k ? await getSavedLocation(db, actor) : null;
  const origin = recent ? { lat: recent.lat, lng: recent.lng, label: recent.label === '目前位置' ? '你' : recent.label } : undefined;
  const res = await feastReply(db, step, todayInTaipei(), origin);
  const last = res.messages[res.messages.length - 1];
  await replyMessage(replyToken, last, res.buttons.map((b) => button(b.label, b.data)), res.messages.slice(0, -1));
}

async function askFoodLocation(db: SupabaseClient, replyToken: string, actor: string, meal?: Meal): Promise<void> {
  const recent = await getSavedLocation(db, actor);
  const mealWord = meal ? MEALS[meal].short : '吃的';
  const home = button('🏠 士林站附近', { ...foodNearHome('cafe', 1, undefined, undefined, meal), s: 'eat' });
  const midBtn = messageButton('🤝 兩人中間', '約中間');
  const blindBtn = messageButton('🎲 隨便盲抽', meal ? `${MEALS[meal].short}吃什麼` : '隨便吃');
  if (recent) {
    const keep = button(`📍 找${recent.label}`, { ...foodAt('cafe', [recent.lat, recent.lng], recent.label, 1, undefined, undefined, meal), s: 'eat' });
    await reply(
      replyToken,
      `📍 要找哪裡附近的${mealWord}？\n點下面分享目前位置，或繼續找${recent.label === '目前位置' ? '剛剛的位置' : `「${recent.label}」`}附近`,
      [locationButton('📍 更新目前位置'), keep, midBtn, blindBtn, home]
    );
    return;
  }
  await setPendingFood(db, actor, { mode: 'ask', ...(meal ? { meal } : {}) });
  await reply(replyToken, `📍 你現在在哪？\n點下面分享目前位置，我幫你找附近${meal ? `${MEALS[meal].short}時段` : '現在'}有開的店`, [
    locationButton('📍 分享目前位置'),
    midBtn,
    blindBtn,
    home,
  ]);
}

/** 直接點名單（「米其林」「500碗」）：有近期定位直接找附近有開的名單店，否則記下名單並問定位 */
async function handleFoodList(db: SupabaseClient, replyToken: string, actor: string, list: ListPick): Promise<void> {
  const recent = await getSavedLocation(db, actor);
  if (recent) {
    const message = await outingMessage(db, foodAt('cafe', [recent.lat, recent.lng], recent.label, undefined, undefined, list));
    await replyMessage(replyToken, message, [locationButton('📍 換個位置'), messageButton('🏪 附近所有名店', '附近名店')]);
    return;
  }
  await setPendingFood(db, actor, { mode: 'list', list });
  await reply(
    replyToken,
    `📍 要找哪裡附近的「${listInfo(list).short}」？\n點下面分享目前位置，只列現在有開的店`,
    [locationButton('📍 分享目前位置'), button('🏠 士林站附近', foodNearHome('cafe', 1, undefined, list))]
  );
}

/** 直接打食物類型（或從 LIFF 送出）：30 分鐘內有定位直接找，否則記下待找類型並問定位 */
async function handleFoodKind(
  db: SupabaseClient,
  replyToken: string,
  actor: string,
  kind: FoodKind,
  price?: PriceTier
): Promise<void> {
  const recent = await getSavedLocation(db, actor);
  if (recent) {
    const message = await outingMessage(db, foodAt(kind, [recent.lat, recent.lng], recent.label, undefined, price));
    await replyMessage(replyToken, message, [locationButton('📍 換個位置'), messageButton('🤝 找兩人中間', '約中間')]);
    return;
  }
  await setPendingFood(db, actor, { mode: 'food', kind, price });
  const wanted = price ? `${PRICE_TIER[price].short} ${FOOD[kind].label}` : FOOD[kind].label;
  await reply(
    replyToken,
    `📍 要找哪裡附近的「${wanted}」？\n點下面分享目前位置就馬上幫你找`,
    [locationButton('📍 分享目前位置'), button('🏠 士林站附近', foodNearHome(kind, 1, price))]
  );
}

/** 附近美食單家盲抽：30 分鐘內有定位直接抽，否則記下盲抽意圖並問定位 */
async function handleBlindFood(
  db: SupabaseClient,
  replyToken: string,
  actor: string,
  kind?: FoodKind,
  price?: PriceTier,
  meal?: Meal
): Promise<void> {
  const recent = await getSavedLocation(db, actor);
  if (recent) {
    const step = blindFoodAt([recent.lat, recent.lng], recent.label, { kind, price, meal });
    const message = await outingMessage(db, step);
    await replyMessage(replyToken, message, [locationButton('📍 換個位置'), messageButton('🤝 找兩人中間', '中間隨便吃')]);
    return;
  }
  await setPendingFood(db, actor, { mode: 'rnd', kind, price, ...(meal ? { meal } : {}) });
  const desc = [price ? PRICE_TIER[price].short : '', kind ? FOOD[kind].label : ''].filter(Boolean).join(' ');
  const label = desc ? `「${desc}」` : '吃的';
  const homeBlind = blindFoodAt([ORIGIN.lat, ORIGIN.lng], '士林站', { kind, price, clr: 1, meal });
  await reply(
    replyToken,
    `🎲 要幫你在哪裡附近盲抽 1 家${label}？\n點下面分享目前位置就馬上幫你抽`,
    [locationButton('📍 分享目前位置'), button('🏠 士林站附近', homeBlind)]
  );
}

/** 兩人中間點找吃的／盲抽：抓 60 分鐘內雙方定位計算地理中點，缺誰就引導誰分享定位 */
async function handleMidFood(
  db: SupabaseClient,
  replyToken: string,
  actor: string,
  opts: { blind?: boolean; kind?: FoodKind; price?: PriceTier } = {}
): Promise<void> {
  const locations = await getRecentLocations(db);
  const mid = computeMidpoint(actor, locations);
  const pendingMode = opts.blind ? 'midrnd' : 'mid';
  const retryText = (() => {
    const priceWord = opts.price ? PRICE_TIER[opts.price].short : '';
    const kindWord = opts.kind ? FOOD[opts.kind].label.replace(/^\S+\s+/, '') : '';
    if (opts.blind) return `中間${priceWord}隨便吃${kindWord}`;
    if (kindWord) return `中間${priceWord}${kindWord}`;
    return priceWord ? `中間${priceWord}` : '約中間';
  })();

  if (mid.status === 'none') {
    await setPendingFood(db, actor, { mode: pendingMode, kind: opts.kind, price: opts.price });
    await reply(
      replyToken,
      '📍 兩個人在 1 小時內都還沒傳位置喔！\n先點下面分享你的位置，等另一半也分享後，就能直接找兩人中間點吃飯',
      [locationButton('📍 分享目前位置')]
    );
    return;
  }
  if (mid.status === 'need_self') {
    await setPendingFood(db, actor, { mode: pendingMode, kind: opts.kind, price: opts.price });
    await reply(
      replyToken,
      `📍 已收到 ${mid.other.actor} 的位置（${mid.other.label}），還差你的！\n點下面分享目前位置，立刻算兩人中間點`,
      [locationButton('📍 分享目前位置')]
    );
    return;
  }
  if (mid.status === 'need_other') {
    await reply(
      replyToken,
      `📍 已收到你的位置（${mid.mine.label}），還在等另一半分享位置！\n請對方點「分享目前位置」後，再按下方按鈕找兩人中間`,
      [locationButton('📍 更新我的位置'), messageButton('📍 找兩人中間', retryText)]
    );
    return;
  }
  if (mid.status === 'too_far') {
    await reply(
      replyToken,
      `📍 ${mid.mine.actor}（${mid.mine.label}）跟 ${mid.other.actor}（${mid.other.label}）相距約 ${Math.round(mid.km)} 公里，太遠了不適合約中間點喔！`,
      [locationButton('📍 更新我的位置'), messageButton('🍴 找自己附近', '找吃的')]
    );
    return;
  }

  const center: [number, number] = [mid.lat, mid.lng];
  if (opts.blind) {
    const step = blindFoodAt(center, mid.label, { kind: opts.kind, price: opts.price });
    const message = await outingMessage(db, step);
    await replyMessage(replyToken, message, [
      locationButton('📍 更新我的位置'),
      messageButton('📍 兩人中間選單', '約中間'),
    ]);
    return;
  }
  if (opts.kind) {
    const message = await outingMessage(db, foodAt(opts.kind, center, mid.label, undefined, opts.price));
    await replyMessage(replyToken, message, [
      locationButton('📍 更新我的位置'),
      messageButton('📍 兩人中間選單', '約中間'),
    ]);
    return;
  }
  await replyMessage(
    replyToken,
    foodMenu({ p: center, n: mid.label, pr: opts.price }, { subtitle: mid.note, showMidMap: true }),
    [locationButton('📍 更新我的位置')]
  );
}

/** 收到 LINE 位置訊息：存成近期定位；若有 5 分鐘內待找意圖（找吃的／盲抽／兩人中間）直接接續 */
/** 📍 附近有什麼：已有清單、名單美食、懶人包；讀失敗就只回原本的找吃的選單 */
async function nearbyMessage(db: SupabaseClient, at: { lat: number; lng: number }, label: string): Promise<Message | null> {
  try {
    return { type: 'text', text: nearbyText(label, await nearbyFor(db, at)) };
  } catch (err) {
    console.error('[line-webhook] 附近有什麼讀取失敗', err instanceof Error ? err.message : JSON.stringify(err));
    return null;
  }
}

async function onLocation(replyToken: string, actor: string, msg: LineMessage): Promise<void> {
  if (!isValidCoord(msg.latitude, msg.longitude)) return;
  const lat = roundCoord(msg.latitude!);
  const lng = roundCoord(msg.longitude!);
  const label = locationLabel(msg.title, msg.address);
  const db = dbFor(actor);
  const { pending } = await setSavedLocation(db, actor, { lat, lng, label });

  if (pending?.mode === 'mid' || pending?.mode === 'midrnd') {
    await handleMidFood(db, replyToken, actor, {
      blind: pending.mode === 'midrnd',
      kind: pending.kind,
      price: pending.price,
    });
    return;
  }
  if (pending?.mode === 'rnd') {
    const step = blindFoodAt([lat, lng], label, { kind: pending.kind, price: pending.price, meal: pending.meal });
    await replyMessage(replyToken, await outingMessage(db, step), [
      locationButton('📍 換個位置'),
      messageButton('🤝 找兩人中間', '中間隨便吃'),
    ]);
    return;
  }
  if (pending?.mode === 'food' && pending.kind) {
    const message = await outingMessage(db, foodAt(pending.kind, [lat, lng], label, undefined, pending.price, undefined, pending.meal));
    await replyMessage(replyToken, message, [locationButton('📍 換個位置'), messageButton('🤝 找兩人中間', '約中間')]);
    return;
  }
  if (pending?.mode === 'list' && pending.list) {
    const message = await outingMessage(db, foodAt('cafe', [lat, lng], label, undefined, undefined, pending.list));
    await replyMessage(replyToken, message, [locationButton('📍 換個位置'), messageButton('🏪 附近所有名店', '附近名店')]);
    return;
  }

  // 沒有待找的吃的：先回這附近有什麼（清單、名單美食、懶人包），再附原本的找吃的選單
  const near = await nearbyMessage(db, { lat, lng }, label);
  await replyMessage(
    replyToken,
    foodMenu({ p: [lat, lng], n: label, ...(pending?.meal ? { m: pending.meal } : {}) }),
    [locationButton('📍 換個位置'), messageButton('🤝 找兩人中間', '約中間')],
    near ? [near] : [],
  );
}

/** 「附近有什麼」：清掉待找的吃的，請對方分享位置（分享後 onLocation 會回附近清單） */
async function askNearby(db: SupabaseClient, replyToken: string, actor: string): Promise<void> {
  await setPendingFood(db, actor, null);
  const recent = await getSavedLocation(db, actor);
  if (recent) {
    const near = await nearbyMessage(db, recent, recent.label);
    if (near && near.type === 'text') {
      await reply(replyToken, `${near.text}\n\n（用的是你 30 分鐘內分享的位置，換地方就再分享一次）`, [
        locationButton('📍 更新目前位置'),
        messageButton('🍴 找吃的', '找吃的'),
      ]);
      return;
    }
  }
  await reply(replyToken, '📍 你現在在哪？分享位置後，我列出附近的想做清單、名單美食和懶人包', [locationButton('📍 分享目前位置')]);
}

/** 轉傳連結：Google 地圖、IG、部落格 → 找到地點就存成提案並 ❤️，配對美食名單；不確定就列候選 */
async function onLink(db: SupabaseClient, replyToken: string, actor: string, text: string, ctx: Ctx): Promise<boolean> {
  const links = extractLinks(text, 1);
  if (!links.length) return false;
  const res: Resolved = await resolveLink(db, links[0]);
  if (res.sure) {
    const saved = await saveCandidate(db, passphrase(), actor, res.sure, res.link.url, 'LINE');
    await reply(replyToken, saved.text, [WISH_LIST_BUTTON, messageButton('📍 附近有什麼', '附近有什麼')]);
    return true;
  }
  if (res.options.length) {
    const head = res.title ? `🔗 「${Array.from(res.title).slice(0, 30).join('')}」` : '🔗 這個連結';
    await reply(replyToken, `${head}可能是這幾個，要收藏哪一個？`, res.options.map((c) => linkPickButton(c, res.link.url)));
    return true;
  }
  // 群組裡大家常丟連結聊天，認不出來就不出聲
  if (ctx.group) return true;
  await reply(replyToken, `🔗 ${res.failure ?? '認不出這個連結在講哪裡'}\n也可以直接打「想去 地點名稱」收藏`);
  return true;
}

/** 一個地點的 📌 按鈕：按了存這個，剩下的下一輪再給按鈕 */
function pasteButtons(names: string[]): QuickReplyItem[] {
  if (!names.length) return [];
  const all = names.length > 1 ? [button(`✅ 全部收藏 ${names.length} 個`, pasteData(names))] : [];
  return [...all, ...names.slice(0, PASTE_MAX).map((n) => button(`📌 ${n}`, pasteData([n], names.filter((x) => x !== n))))];
}

async function onPaste(db: SupabaseClient, replyToken: string, body: string): Promise<void> {
  const names = extractPlaceNames(body);
  if (!names.length) {
    await reply(replyToken, '📋 沒拆出地點名稱\n把部落格、IG 或 ChatGPT 排的行程整段貼在「拆行程」後面，一行一個地點最好認');
    return;
  }
  try {
    const items = await resolvePaste(db, names);
    // 去過的不給按鈕
    const open = items.filter((it) => it.existing?.status !== 'done').map((it) => it.name);
    await reply(replyToken, pasteListText(items), pasteButtons(open));
  } catch (err) {
    console.error('[line-webhook] 拆行程失敗', err instanceof Error ? err.message : JSON.stringify(err));
    await reply(replyToken, '📋 網站暫時讀不到，等一下再貼一次');
  }
}

async function onGroupCommand(db: SupabaseClient, replyToken: string, actor: string, type: string, ctx: Ctx): Promise<void> {
  try {
    if (type === 'group_status') {
      await reply(replyToken, groupStatusText(await boundGroup(db), ctx.group));
      return;
    }
    if (type === 'group_bind') {
      if (!ctx.group || !GROUP_ID_RE.test(ctx.group)) {
        await reply(replyToken, '先把我加進你們兩人的 LINE 群組，在群組裡打「綁定群組」');
        return;
      }
      await setGroup(db, passphrase(), actor, ctx.group);
      await reply(replyToken, '✅ 綁好了！之後兩個人都想去的路線（💞 你們都想去）會推到這個群組\n要改回私訊就打「解除群組」');
      return;
    }
    await setGroup(db, passphrase(), actor, null);
    await reply(replyToken, '已解除群組，💞 你們都想去改回各自私訊');
  } catch (err) {
    console.error('[line-webhook] 群組設定失敗', err instanceof Error ? err.message : JSON.stringify(err));
    await reply(replyToken, '群組設定沒有成功，等一下再試一次');
  }
}

/** 手動打「明天會下雨嗎」／「B計畫」：當場檢查明天排好的出遊，只回給傳訊息的人，不記推播紀錄 */
async function replyRainCheck(db: SupabaseClient, replyToken: string): Promise<void> {
  const date = tomorrowDate(new Date());
  const checks = await checkRain(db, date, todayInTaipei());
  const card = rainPlanMessage(checks);
  if (card) {
    await replyMessage(replyToken, card);
    return;
  }
  const ideas = [messageButton('☔ 室內的', '室內的'), messageButton('🎲 明天隨便挑', '明天隨便挑')];
  if (checks.length) {
    await reply(replyToken, rainStatusText(checks, date), ideas);
    return;
  }
  const area = await fetchAreaForecast(ORIGIN, date);
  const text = area
    ? `明天 ${shortDate(date)} 還沒排出遊。士林一帶 9–18 點降雨 ${area.day.rainChance}%・體感 ${area.day.feelsMin}–${area.day.feelsMax}°C${isWet(area.day) ? '，想出門就挑室內的' : ''}`
    : `明天 ${shortDate(date)} 還沒排出遊，天氣也暫時查不到，晚點再問我`;
  await reply(replyToken, text, ideas);
}

const rawButton = (label: string, data: string): QuickReplyItem => {
  const chars = Array.from(label);
  const short = chars.length > LABEL_MAX ? `${chars.slice(0, LABEL_MAX - 1).join('')}…` : label;
  return { type: 'action', action: { type: 'postback', label: short, data, displayText: short } };
};

/** 雨天卡片的按鈕：rb:k 照原計畫（記下來，當天早上不自動換）、rb:s 換成 B 計畫、rb:u 換回原計畫（rain.ts） */
async function onRainPostback(replyToken: string, actor: string, raw: string): Promise<void> {
  const keep = decodeKeep(raw);
  if (keep) {
    if (keep.date && keep.plan) await keepPlan(dbFor(actor), passphrase(), keep.date, keep.plan, actor);
    const today = keep.date != null && keep.date === todayInTaipei();
    await reply(
      replyToken,
      `☀️ 好，照原計畫！${keep.chance != null ? `${today ? '今天' : '明天'}降雨 ${keep.chance}%，` : ''}記得帶傘，雨大就先躲進附近的店${keep.date && !today ? '\n早上我就不會自動換成室內版了' : ''}`,
    );
    return;
  }
  const undoId = decodeUndo(raw);
  if (undoId != null) {
    try {
      await reply(replyToken, await undoSwap(dbFor(actor), passphrase(), undoId, actor));
    } catch (err) {
      console.error('[line-webhook] 換回原計畫失敗', err instanceof Error ? err.message : JSON.stringify(err));
      await reply(replyToken, '沒換回來，等一下再按一次，或到網頁行程按「↩️ 換回原計畫」');
    }
    return;
  }
  const swap = decodeSwap(raw);
  if (!swap) return;
  try {
    const db = dbFor(actor);
    const pass = passphrase();
    const result = await swapToPlanB(db, pass, swap, todayInTaipei());
    const swapId = swap.plan
      ? await recordSwap(db, pass, { date: swap.date, planKey: swap.plan, planTitle: null, rainChance: null }, result, 'line', actor)
      : null;
    await reply(replyToken, result.text, [
      ...(swapId != null ? [rawButton('↩️ 換回原計畫', encodeUndo(swapId))] : []),
      messageButton('🍴 找吃的', '找吃的'),
    ]);
  } catch (err) {
    console.error('[line-webhook] 換成 B 計畫失敗', err instanceof Error ? err.message : JSON.stringify(err));
    await reply(replyToken, '沒換成功，等一下再按一次，或到網頁行程手動調整');
  }
}

/** 出發前檢查要不要附 B 計畫鈕：有計畫會下雨又戶外為主 */
const nightButtons = (r: NightCheckResult): QuickReplyItem[] => [
  ...(r.plans.some((p) => p.weather?.needsB) ? [messageButton('☔ B計畫', 'B計畫')] : []),
  messageButton('🩺 健檢', '健檢'),
  // 出發前一晚順手存一份文字，山上沒訊號也翻得到（offline.ts）
  messageButton('📴 離線行程', `離線行程 ${Number(r.date.slice(5, 7))}/${Number(r.date.slice(8, 10))}`),
];

/** 手動打「出發前檢查」：先看明天，明天沒排就看最近的週末；結果存起來（網頁行程看得到），只回給傳訊息的人 */
async function replyNightCheck(db: SupabaseClient, replyToken: string, actor: string): Promise<void> {
  try {
    const now = new Date();
    const today = todayInTaipei(now);
    const dates = [...new Set([tomorrowDate(now), ...weekendDates(now)])].filter((d) => d > today);
    let result: NightCheckResult | null = null;
    for (const date of dates) {
      result = await runNightCheck(db, date, today);
      if (result.plans.length) break;
    }
    if (!result || !result.plans.length) {
      await reply(replyToken, '明天和這週末都還沒排出遊，排好了再傳「出發前檢查」', [messageButton('🗺️ 去哪玩', '去哪玩'), messageButton('🗳️ 投票', '投票')]);
      return;
    }
    await saveNightCheck(db, passphrase(), result, actor);
    await reply(replyToken, nightCheckText(result)!, nightButtons(result));
  } catch (err) {
    console.error('[line-webhook] 出發前檢查失敗', err instanceof Error ? err.message : JSON.stringify(err));
    await reply(replyToken, '出發前檢查暫時跑不了，等一下再傳一次');
  }
}

/** 推一則訊息給指定的人（名字 → LINE userId）；回傳推成功的名字 */
async function pushToPeople(names: string[], messages: Message[]): Promise<string[]> {
  const token = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN');
  if (!token || !names.length) return [];
  const { targets } = lineTargets(names);
  const sent: string[] = [];
  for (const t of targets) {
    try {
      const res = await linePost(token, 'push', { to: t.userId, messages });
      if (res.ok) sent.push(t.name);
      else console.error('[line-webhook] 推播失敗', t.name, res.status, await res.text());
    } catch (err) {
      console.error('[line-webhook] 推播例外', t.name, err instanceof Error ? err.message : 'unknown');
    }
  }
  return sent;
}

/** 投票的對象日期：最近的週末第一天 */
function voteTargetDate(now = new Date()): string | null {
  return weekendDates(now)[0] ?? weekendDates(new Date(now.getTime() + 2 * 86400_000))[0] ?? null;
}

/** 開一輪（或拿已經開著的）；新開的推給另一個人。回 [回給自己的訊息, 新開的那輪] */
async function openVote(db: SupabaseClient, actor: string | null, date: string): Promise<{ message: Message; state: VoteState | null; created: boolean; start: VoteStart }> {
  const res = await startVote(db, passphrase(), date, actor);
  if (!res.ok) return { message: { type: 'text', text: startFailText(res, displayName) }, state: null, created: false, start: res };
  const created = res.existing === false;
  if (created) {
    const others = res.people.filter((p) => p !== actor);
    await Promise.all(others.map((p) => pushToPeople([p], [voteMessage(res, displayName, p)])));
  }
  return { message: voteMessage(res, displayName, actor), state: res, created, start: res };
}

/** 「投票」：最近的週末有開著或決定好的就給那張，沒有就開一輪 */
async function replyVote(db: SupabaseClient, replyToken: string, actor: string): Promise<void> {
  try {
    const current = await currentVote(db, passphrase());
    if (current) {
      await replyMessage(replyToken, voteMessage(current, displayName, actor));
      return;
    }
    const date = voteTargetDate();
    if (!date) {
      await reply(replyToken, '找不到可以投票的週末日期');
      return;
    }
    const { message } = await openVote(db, actor, date);
    await replyMessage(replyToken, message, [messageButton('🗺️ 去哪玩', '去哪玩')]);
  } catch (err) {
    console.error('[line-webhook] 投票失敗', err instanceof Error ? err.message : JSON.stringify(err));
    await reply(replyToken, '投票暫時開不了，等一下再傳一次「投票」');
  }
}

/** 投完票：決定了就把結果推給另一個人（自己看回覆） */
async function afterVote(state: VoteState, actor: string | null): Promise<void> {
  if (state.status !== 'decided' || state.already) return;
  const others = state.people.filter((p) => p !== actor);
  await Promise.all(others.map((p) => pushToPeople([p], [voteMessage(state, displayName, p)])));
}

/** 投票卡的按鈕：vt:<id>:<a|b> */
async function onVotePostback(replyToken: string, actor: string, raw: string): Promise<void> {
  const vote = decodeVote(raw);
  if (!vote) return;
  try {
    const state = await castVote(dbFor(actor), passphrase(), vote.id, actor, vote.choice);
    await replyMessage(replyToken, voteMessage(state, displayName, actor));
    await afterVote(state, actor);
  } catch (err) {
    const msg = err instanceof Error ? err.message : JSON.stringify(err);
    console.error('[line-webhook] 投票失敗', msg);
    await reply(replyToken, /只有/.test(msg) ? '這輪只有你們兩個人能投' : '沒投到，等一下再按一次');
  }
}

async function replyDetective(replyToken: string, res: DetectiveReply): Promise<void> {
  await replyMessage(replyToken, res.message, res.say.map((b) => messageButton(b.label, b.text)));
}

async function replyWish(replyToken: string, res: WishReply): Promise<void> {
  await reply(replyToken, res.text, res.buttons.map((b) => button(b.label, b.data)));
}

/** 只讀的文字指令（健檢、回憶、旅遊快訊）：讀失敗回一句話，不讓 bot 沒反應 */
async function replyReadOnly(replyToken: string, label: string, run: () => Promise<string>, items?: QuickReplyItem[]): Promise<void> {
  try {
    await reply(replyToken, await run(), items);
  } catch (err) {
    console.error(`[line-webhook] ${label}失敗`, err instanceof Error ? err.message : JSON.stringify(err));
    await reply(replyToken, `${label}暫時讀不到，等一下再傳一次`);
  }
}

/** 「回饋」：還有沒答的就回週一那張回饋卡（同一組按鈕），都答完了列最近的回饋；只讀、只回覆 */
async function replyFeedback(db: SupabaseClient, replyToken: string, actor: string, today: string): Promise<void> {
  try {
    const { pending, history } = await feedbackView(db, actor, today);
    if (pending.length) await replyMessage(replyToken, feedbackAskMessage(pending));
    else await reply(replyToken, feedbackHistoryText(history), [messageButton('🎯 推薦準不準', '推薦準不準')]);
  } catch (err) {
    console.error('[line-webhook] 回饋讀取失敗', err instanceof Error ? err.message : JSON.stringify(err));
    await reply(replyToken, '回饋暫時讀不到，等一下再傳一次「回饋」');
  }
}

const TRIP_DAY_BUTTONS = [2, 3, 4, 5].map((n) => messageButton(`🧳 ${n} 天`, `連假 ${n}天`));

/**
 * 「連假 3天」：🧳 長假規劃器（和網頁同一份 tripplan-core.ts），只讀。
 * 按鈕：每天的懶人包詳細、下一個方案、換天數；不主動推播
 */
async function replyTripPlan(db: SupabaseClient, replyToken: string, req: TripRequest, today: string): Promise<void> {
  try {
    const { reply: r } = await planTripReply(db, req, today);
    const items: QuickReplyItem[] = [];
    r.option?.days.forEach((d, i) => items.push(button(`📖 Day${i + 1} ${d.info.guide.title}`, { s: 'info', g: d.info.guide.id })));
    if (r.total > 1) {
      const next = r.pick % r.total + 1;
      items.push(messageButton(`➡️ 換方案 ${next}`, tripCommand(req, next)));
    }
    items.push(...TRIP_DAY_BUTTONS.filter((b) => b.action.type === 'message' && b.action.text !== `連假 ${req.days}天`));
    await reply(replyToken, r.text, items.slice(0, 13));
  } catch (err) {
    console.error('[line-webhook] 長假規劃失敗', err instanceof Error ? err.message : JSON.stringify(err));
    await reply(replyToken, '長假規劃暫時讀不到，等一下再傳一次');
  }
}

/** 「點亮」：只讀資料算進度與下一塊拼圖；讀失敗回一句話，不讓 bot 沒反應 */
async function replyLightUp(db: SupabaseClient, replyToken: string, today: string): Promise<void> {
  try {
    await replyMessage(replyToken, lightUpMessage(await lightUpView(db, today)), [WISH_LIST_BUTTON]);
  } catch (err) {
    console.error('[line-webhook] 點亮台灣讀取失敗', err instanceof Error ? err.message : JSON.stringify(err));
    await reply(replyToken, '地圖暫時讀不到，等一下再傳一次「點亮」');
  }
}

/** 「探索」：📊 探索等級與 10 類探索度；只讀，讀失敗回一句話 */
async function replyExplore(db: SupabaseClient, replyToken: string, today: string): Promise<void> {
  try {
    await replyMessage(replyToken, exploreMessage(await exploreView(db, today)), [WISH_LIST_BUTTON]);
  } catch (err) {
    console.error('[line-webhook] 探索等級讀取失敗', err instanceof Error ? err.message : JSON.stringify(err));
    await reply(replyToken, '探索等級暫時讀不到，等一下再傳一次「探索」');
  }
}

async function onText(
  replyToken: string,
  actor: string,
  messageId: string,
  text: string,
  ctx: Ctx = DIRECT
): Promise<void> {
  const today = todayInTaipei();
  const db = dbFor(actor);
  // 📋 貼文字變行程：「拆行程 ＋整段文字」任何地方都拆；私訊裡貼一整篇行程（拆得出好幾個地點）也自動拆
  const explicitPaste = pastePrefix(text);
  if (explicitPaste !== null) {
    await onPaste(db, replyToken, explicitPaste);
    return;
  }
  const autoPaste = !ctx.group && looksLikePastedPost(text);
  // 貼文裡夾著連結、但拆得出 3 個以上地點：照貼文拆，不只收連結那一個
  if (autoPaste && hasLink(text) && extractPlaceNames(text).length >= 3) {
    await onPaste(db, replyToken, text);
    return;
  }
  if (await onLink(db, replyToken, actor, text, ctx)) return;
  const parsed = parseText(text, today);
  if (!parsed) {
    if (autoPaste) await onPaste(db, replyToken, text);
    else if (ctx.direct) await reply(replyToken, UNKNOWN_TEXT);
    return;
  }

  if (parsed.type === 'menu') {
    const owner = reminderKey(actor, ctx.direct ? 'user' : 'group') !== null;
    await replyMessage(replyToken, menuMessage({ liffId: cleanLiffId(Deno.env.get('LINE_LIFF_ID')), owner }));
  }

  if (parsed.type === 'outing') await replyMessage(replyToken, await outingMessage(db, parsed.step, actor), [WISH_LIST_BUTTON]);
  if (parsed.type === 'outing_menu') await replyMessage(replyToken, goMenu(), [WISH_LIST_BUTTON]);
  if (parsed.type === 'month_picks') await replyMonthPicks(db, replyToken, parsed.month, parsed.page);
  if (parsed.type === 'day_plan') await replyMessage(replyToken, dayPlanMessage(await planDay(db, parsed.req, actor)), [WISH_LIST_BUTTON]);
  if (parsed.type === 'route') await reply(replyToken, routeText(await planRoute(db, parsed.names, actor, today)), [WISH_LIST_BUTTON]);
  if (parsed.type === 'wish_list') await replyWish(replyToken, await wishList(db));
  if (parsed.type === 'light_up') await replyLightUp(db, replyToken, today);
  if (parsed.type === 'feedback') await replyFeedback(db, replyToken, actor, today);
  if (parsed.type === 'trip_help') await reply(replyToken, TRIP_USAGE, TRIP_DAY_BUTTONS);
  if (parsed.type === 'trip_plan') await replyTripPlan(db, replyToken, parsed.req, today);
  if (parsed.type === 'explore') await replyExplore(db, replyToken, today);
  if (parsed.type === 'rain_check') await replyRainCheck(db, replyToken);
  if (parsed.type === 'night_check') await replyNightCheck(db, replyToken, actor);
  if (parsed.type === 'vote') await replyVote(db, replyToken, actor);
  if (parsed.type === 'tripnext') {
    try {
      const res = await tripNextReply(db, today);
      await reply(replyToken, res.text, [
        ...res.arrive.map((a) => button(`🏁 到了 ${a.name}`, { s: 'wish', a: 'done', id: a.placeId })),
        messageButton('📴 離線行程', '離線行程'),
      ]);
    } catch (err) {
      console.error('[line-webhook] 下一站失敗', err instanceof Error ? err.message : JSON.stringify(err));
      await reply(replyToken, '今天的行程暫時讀不到，等一下再傳一次「下一站」');
    }
    return;
  }
  if (parsed.type === 'offline') await replyReadOnly(replyToken, '離線行程', () => offlineReply(db, parsed.date, today), [messageButton('🌙 出發前檢查', '出發前檢查')]);
  if (parsed.type === 'checkup') await replyReadOnly(replyToken, '行程健檢', () => checkupReply(db, parsed.date, today), [messageButton('☔ B計畫', 'B計畫')]);
  if (parsed.type === 'recall') await replyReadOnly(replyToken, '回憶', () => recallPlace(db, parsed.q), [messageButton('📔 一年前的今天', '一年前的今天')]);
  if (parsed.type === 'year_ago') await replyReadOnly(replyToken, '一年前的今天', () => recallYearAgo(db, today));
  if (parsed.type === 'travel_news') await replyReadOnly(replyToken, '旅遊快訊', () => travelNews());
  if (parsed.type === 'duel') await replyDetective(replyToken, await startDuel(db, actor));
  if (parsed.type === 'saved_guides') await replySavedGuides(db, replyToken, actor);
  if (parsed.type === 'accuracy') await reply(replyToken, await accuracyReport(db), [messageButton('🎲 明天隨便挑', '明天隨便挑')]);
  if (parsed.type === 'taste_report') {
    await replyDetective(replyToken, await tasteReport(db, parsed.who === 'baby' ? DETECTIVE_PERSON : actor, actor));
  }
  if (parsed.type === 'wish') {
    await replyWish(replyToken, await runWish(db, passphrase(), actor, { s: 'wish', a: parsed.a, q: parsed.q }, today));
  }
  if (parsed.type === 'react') {
    await replyWish(replyToken, await runReaction(db, passphrase(), actor, { r: parsed.r, q: parsed.q }, Object.values(loadUsers())));
  }
  if (parsed.type === 'events') {
    const res = await eventReply(db, parsed.step);
    await replyMessage(replyToken, res.message, res.buttons.map((b) => button(b.label, b.data)));
  }
  if (parsed.type === 'transit') await replyTransit(db, replyToken, actor);
  if (parsed.type === 'food_lists') await replyFoodLists(db, replyToken, actor);
  if (parsed.type === 'feast') await replyFeast(db, replyToken, actor, { s: 'ft', o: NO_DATE });
  if (parsed.type === 'food_ask') await askFoodLocation(db, replyToken, actor, parsed.meal);
  if (parsed.type === 'food_list') await handleFoodList(db, replyToken, actor, parsed.list);
  if (parsed.type === 'food_kind') await handleFoodKind(db, replyToken, actor, parsed.kind, parsed.price);
  if (parsed.type === 'food_blind') await handleBlindFood(db, replyToken, actor, parsed.kind, parsed.price, parsed.meal);
  if (parsed.type === 'mid_ask') await handleMidFood(db, replyToken, actor, { price: parsed.price });
  if (parsed.type === 'mid_kind') await handleMidFood(db, replyToken, actor, { kind: parsed.kind, price: parsed.price });
  if (parsed.type === 'mid_blind') await handleMidFood(db, replyToken, actor, { blind: true, kind: parsed.kind, price: parsed.price });
  if (parsed.type === 'pick') await replyMessage(replyToken, pickMessage(parsed.options), [messageButton('🎲 附近隨便吃', '隨便吃')]);
  if (parsed.type === 'pick_help') await reply(replyToken, PICK_USAGE, [messageButton('🎲 附近隨便吃', '隨便吃')]);
  if (parsed.type === 'draft') await askCategory(db, replyToken, actor, messageId, parsed.draft);
  if (parsed.type === 'form' && Deno.env.get('LINE_LIFF_ID')) await reply(replyToken, '點下面的按鈕記一筆 👇');
  if (parsed.type === 'undo') await undo(db, replyToken, actor);
  if (parsed.type === 'month') await replyMonth(db, replyToken, today);
  if (parsed.type === 'balance') await replyBalance(db, replyToken, today);
  if (parsed.type === 'nearby') await askNearby(db, replyToken, actor);
  if (parsed.type === 'link_help') {
    await reply(replyToken, '🔗 在 Google 地圖、IG 或部落格按「分享」→ 選 LINE → 傳給我，就會收進想做清單\n美食名單上的店會標出來，兩個人都可以傳');
  }
  if (parsed.type === 'group_bind' || parsed.type === 'group_unbind' || parsed.type === 'group_status') {
    await onGroupCommand(db, replyToken, actor, parsed.type, ctx);
  }
}

const RECALL_BUTTONS = 8;

/** 選單裡要補內容的那幾顆：手機會同時打開鍵盤，這裡回範例與不用打字的選項；回憶列最近去過的地方 */
async function replyFill(db: SupabaseClient, replyToken: string, key: string): Promise<void> {
  const item = fillByKey(key);
  if (!item?.fill) {
    await reply(replyToken, UNKNOWN_TEXT);
    return;
  }
  const texts = [...(item.fill.ready ?? [])];
  if (key === 'recall') {
    const { data, error } = await db
      .from('dating_map_places')
      .select('name')
      .eq('status', 'done')
      .not('visit_date', 'is', null)
      .order('visit_date', { ascending: false })
      .limit(RECALL_BUTTONS);
    if (error) console.error('[line-webhook] 讀去過的地點失敗', error.message);
    const names = ((data ?? []) as { name: string }[]).map((p) => p.name).filter((n) => parseRecall(`回憶 ${n}`));
    texts.unshift(...[...new Set(names)].map((n) => `回憶 ${n}`));
  }
  const items = texts.map((t) => {
    const chars = Array.from(t);
    return messageButton(chars.length > LABEL_MAX ? `${chars.slice(0, LABEL_MAX - 1).join('')}…` : t, t);
  });
  await reply(replyToken, fillText(item), items);
}

function isExpenseStep(data: Postback): data is ExpenseStep {
  return (
    typeof data.m === 'string' &&
    typeof data.a === 'number' &&
    typeof data.n === 'string' &&
    typeof data.d === 'string'
  );
}

async function onPostback(replyToken: string, actor: string, raw: string): Promise<void> {
  if (raw.startsWith('rb:')) {
    await onRainPostback(replyToken, actor, raw);
    return;
  }
  if (raw.startsWith('vt:')) {
    await onVotePostback(replyToken, actor, raw);
    return;
  }
  if (raw.startsWith('fb:')) {
    const match = /^fb:(\d+):(loved|ok|meh|skipped)$/.exec(raw);
    if (!match) return;
    const logId = Number(match[1]);
    const rating = match[2] as 'loved' | 'ok' | 'meh' | 'skipped';
    try {
      const { data: title, error } = await dbFor(actor).rpc('dating_map_outing_feedback', {
        p_passphrase: passphrase(),
        p_log_id: logId,
        p_rating: rating,
        p_person: actor,
      });
      if (error) throw error;
      const emoji = FEEDBACK_OPTIONS.find((o) => o.rating === rating)?.emoji ?? '';
      await reply(replyToken, `記下了：${title || '這條懶人包'} ${emoji}`.trim());
    } catch (err) {
      console.error('[line-webhook] 寫入回饋失敗', err instanceof Error ? err.message : JSON.stringify(err));
      await reply(replyToken, '沒記到，等一下再按一次');
    }
    return;
  }
  if (raw.startsWith('evr:')) {
    const match = EVENT_REACT_RE.exec(raw);
    if (!match) return;
    try {
      const text = await reactToEvent(dbFor(actor), passphrase(), actor, Number(match[1]), match[2] as 'w' | 'k');
      await reply(replyToken, text, [messageButton('🎪 再看活動', '最近活動')]);
    } catch (err) {
      console.error('[line-webhook] 記活動反應失敗', err instanceof Error ? err.message : JSON.stringify(err));
      await reply(replyToken, '沒記到，等一下再按一次');
    }
    return;
  }
  if (isDuelData(raw)) {
    const res = await answerDuel(dbFor(actor), passphrase(), actor, raw);
    if (res) await replyDetective(replyToken, res);
    return;
  }
  const parsedData: unknown = JSON.parse(raw);
  if (isFillStep(parsedData)) {
    await replyFill(dbFor(actor), replyToken, parsedData.k);
    return;
  }
  if (isLinkPick(parsedData)) {
    const db = dbFor(actor);
    const [c] = await withBadges(db, [pickToCandidate(parsedData)]);
    const saved = await saveCandidate(db, passphrase(), actor, c, parsedData.u ?? null, 'LINE');
    await reply(replyToken, saved.text, [WISH_LIST_BUTTON]);
    return;
  }
  const data = parsedData as Postback | OutingStep | EventStep | WishStep | PickStep | ReactionStep | PasteStep;
  if (isPickStep(data)) {
    await replyMessage(replyToken, pickMessage(data.o, data.x), [messageButton('🎲 附近隨便吃', '隨便吃')]);
    return;
  }
  if (isPasteStep(data)) {
    const res = await savePasted(dbFor(actor), passphrase(), actor, data.n, 'LINE');
    await reply(replyToken, pasteSavedText(res), [...pasteButtons(data.r ?? []).slice(0, 12), WISH_LIST_BUTTON]);
    return;
  }
  if (isReactionStep(data)) {
    try {
      await replyWish(replyToken, await runReaction(dbFor(actor), passphrase(), actor, data, Object.values(loadUsers())));
    } catch (err) {
      console.error('[line-webhook] 投表情失敗', err instanceof Error ? err.message : JSON.stringify(err));
      await reply(replyToken, '沒記到，等一下再按一次');
    }
    return;
  }
  if (isWishStep(data)) {
    const res = await runWish(dbFor(actor), passphrase(), actor, data, todayInTaipei());
    // 打完卡（包括旅途中「🏁 到了」）順手給「下一站」，出遊中不用再打字
    const tail = data.a === 'done' ? [messageButton('🎒 下一站', '下一站')] : [];
    await reply(replyToken, res.text, [...res.buttons.map((b) => button(b.label, b.data)), ...tail]);
    return;
  }
  if (isFeastReactStep(parsedData)) {
    try {
      const res = await feastReact(dbFor(actor), passphrase(), actor, parsedData);
      await reply(replyToken, res.text, [...res.buttons.map((b) => button(b.label, b.data)), button('🥂 再看大餐', { s: 'ft', o: NO_DATE, k: 'all' })]);
    } catch (err) {
      console.error('[line-webhook] 記大餐回饋失敗', err instanceof Error ? err.message : JSON.stringify(err));
      await reply(replyToken, '沒記到，等一下再按一次');
    }
    return;
  }
  if (isFeastStep(parsedData)) {
    await replyFeast(dbFor(actor), replyToken, actor, parsedData);
    return;
  }
  if (isEventStep(data)) {
    const res = await eventReply(dbFor(actor), data);
    await replyMessage(replyToken, res.message, res.buttons.map((b) => button(b.label, b.data)));
    return;
  }
  if (isOutingStep(data)) {
    const db = dbFor(actor);
    const isFood = data.s === 'eat' || data.s === 'food' || data.s === 'price' || data.s === 'blind' || data.s === 'lists';
    if (isFood && data.clr === 1) await setPendingFood(db, actor, null);
    const message = await outingMessage(db, data, actor);
    if (data.s === 'share' && message.type === 'text' && message.text.startsWith('🗺️')) {
      // 說明另外一則，下面那則只有路線，長按轉傳給朋友就是乾淨的
      const hint: Message = {
        type: 'text',
        text: message.text.includes('🔗')
          ? '👇 長按下面那則 →「分享」就能傳給朋友。連結只看得到這條路線（住宿那站不列），看不到帳本、收藏和投票'
          : '👇 長按下面那則 →「分享」就能傳給朋友（分享連結暫時開不了，先傳文字）',
      };
      await replyMessage(replyToken, message, [button('🔒 關掉分享連結', { s: 'unshare', g: data.g }), WISH_LIST_BUTTON], [hint]);
      return;
    }
    const shareItems = data.s === 'info' || data.s === 'story' ? [button('📤 傳給朋友', { s: 'share', g: data.g })] : [];
    await replyMessage(replyToken, message, isFood ? [locationButton('📍 換個位置'), messageButton('🤝 找兩人中間', '約中間')] : [...shareItems, WISH_LIST_BUTTON]);
    if (data.s === 'like' || data.s === 'save') await notifyMatches(db, actor, data.g);
    return;
  }
  if (data.w !== actor) return;

  if (data.s === 'no') {
    await reply(replyToken, '已取消');
    return;
  }
  if (data.s === 'undo') {
    await undo(dbFor(actor), replyToken, actor, data.m);
    return;
  }
  if (!isExpenseStep(data) || !data.c) return;

  if (data.p) {
    await saveExpense(dbFor(actor), replyToken, { ...data, c: data.c, p: data.p });
  } else {
    await askMethod(replyToken, data);
  }
}

/** 只有主人在私訊才拿得到密鑰；少設任何一個 secret 就等於沒有這個功能 */
function reminderKey(actor: string, sourceType?: string): string | null {
  if (sourceType !== 'user' || actor !== Deno.env.get('LINE_REMINDER_OWNER')) return null;
  return Deno.env.get('LINE_REMINDER_KEY') || null;
}

/** 處理掉就回 true；不是提醒的訊息回 false，照原本流程走 */
async function handleReminder(
  event: LineEvent,
  replyToken: string,
  actor: string,
  key: string,
  text?: string
): Promise<boolean> {
  if (text && event.message) {
    const today = todayInTaipei();
    const command = parseReminder(text, today);
    if (!command) return false;
    const result = await runReminder(dbFor(actor), key, command, event.message.id, today);
    await reply(replyToken, result.text, result.buttons.map((b) => button(b.label, b.data)));
    return true;
  }
  if (event.type === 'postback' && event.postback) {
    if (!event.postback.data.startsWith('{')) return false;
    const data = JSON.parse(event.postback.data) as ReminderStep | Postback | OutingStep;
    if (data.s !== 'rem' || !Number.isInteger(data.id)) return false;
    await reply(replyToken, await finishReminder(dbFor(actor), key, data.id));
    return true;
  }
  return false;
}

async function handleEvent(event: LineEvent, users: Record<string, string>): Promise<void> {
  const { replyToken } = event;
  const groupId = event.source?.type === 'group' ? event.source.groupId ?? null : null;
  // 被拉進群組：打招呼說怎麼綁定（join 事件沒有 userId）
  if (event.type === 'join' && replyToken && groupId) {
    await reply(replyToken, GROUP_HELP);
    return;
  }
  // 被踢出綁定的群組：解除綁定，通知改回私訊
  if (event.type === 'leave' && groupId) {
    try {
      const db = dbFor('LINE');
      const bound = await boundGroup(db);
      if (bound?.id === groupId) await setGroup(db, passphrase(), 'LINE', null);
    } catch (err) {
      console.error('[line-webhook] 解除群組失敗', err instanceof Error ? err.message : JSON.stringify(err));
    }
    return;
  }
  const userId = event.source?.userId;
  if (!replyToken || !userId) return;
  const ctx: Ctx = { group: groupId, direct: event.source?.type === 'user' };

  const text = event.type === 'message' && event.message?.type === 'text' ? event.message.text?.trim() : undefined;

  if (text === '我的ID' && Deno.env.get('LINE_SETUP_MODE') === '1') {
    await reply(replyToken, userId);
    return;
  }

  const actor = Object.hasOwn(users, userId) ? users[userId] : undefined;
  if (!actor) return;

  try {
    const key = reminderKey(actor, event.source?.type);
    if (key && (await handleReminder(event, replyToken, actor, key, text))) return;
    if (text && event.message) await onText(replyToken, actor, event.message.id, text, ctx);
    if (event.type === 'message' && event.message?.type === 'location') {
      await onLocation(replyToken, actor, event.message);
    }
    if (event.type === 'postback' && event.postback) await onPostback(replyToken, actor, event.postback.data);
  } catch (err) {
    console.error('[line-webhook] 處理失敗', err instanceof Error ? err.message : JSON.stringify(err));
    await reply(replyToken, FAILURE_TEXT);
  }
}

const corsHeaders = {
  'Access-Control-Allow-Origin': FORM_ORIGIN,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  Vary: 'Origin',
};

const formResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

/** 向 LINE 驗 ID token，回傳 LINE userId；無效回 null */
async function verifyIdToken(idToken: string, channelId: string): Promise<string | null> {
  const res = await fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'POST',
    body: new URLSearchParams({ id_token: idToken, client_id: channelId }),
  });
  if (!res.ok) return null;
  const { sub } = (await res.json()) as { sub?: string };
  return sub ?? null;
}

function isValidDate(date: unknown): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
}

function isValidRequestId(id: unknown): id is string {
  return typeof id === 'string' && /^liff:[\w-]{8,64}$/.test(id);
}

function isValidAmount(amount: unknown): amount is number {
  return typeof amount === 'number' && Number.isInteger(amount) && amount >= 1 && amount <= AMOUNT_MAX;
}

interface FormRequest {
  action?: string;
  idToken?: string;
  requestId?: unknown;
  date?: unknown;
  amount?: unknown;
  category?: unknown;
  method?: unknown;
  note?: unknown;
  isDrink?: unknown;
  lat?: unknown;
  lng?: unknown;
  label?: unknown;
}

async function saveFromForm(db: SupabaseClient, actor: string, form: FormRequest): Promise<Response> {
  const { requestId, date, amount, category, method, isDrink } = form;
  const note = typeof form.note === 'string' ? form.note.trim() : '';
  const key = typeof method === 'string' && Object.hasOwn(METHOD_LABEL, method) ? (method as Method) : null;
  const visible = (await fetchCategories(db)).filter((c) => !c.hidden);
  const picked = visible.find((c) => c.key === category);

  if (
    !isValidRequestId(requestId) ||
    !isValidDate(date) ||
    !isValidAmount(amount) ||
    !key ||
    !picked ||
    typeof isDrink !== 'boolean' ||
    Array.from(note).length > NOTE_MAX
  ) {
    return formResponse({ error: 'invalid' }, 400);
  }

  const result = await recordExpense(db, {
    s: 'pay',
    w: actor,
    m: requestId,
    a: amount,
    n: note || picked.label,
    d: date,
    c: picked.key,
    p: key,
    drink: isDrink,
  });
  return formResponse(result);
}

/** 入金只記本人：actor 來自驗過的 ID token，不看請求內容 */
async function saveDepositFromForm(db: SupabaseClient, actor: string, form: FormRequest): Promise<Response> {
  const { requestId, date, amount } = form;
  const note = typeof form.note === 'string' ? form.note.trim() : '';

  if (
    !isValidRequestId(requestId) ||
    !isValidDate(date) ||
    !isValidAmount(amount) ||
    Array.from(note).length > NOTE_MAX
  ) {
    return formResponse({ error: 'invalid' }, 400);
  }

  const { data, error } = await db.rpc('dating_map_line_save_deposit', {
    p_passphrase: passphrase(),
    p_message_id: requestId,
    p_spent_on: date,
    p_amount: amount,
    p_actor: actor,
    p_note: note,
  });
  if (error) throw error;

  const created = (data as { created: boolean }[])[0]?.created ?? false;
  return formResponse({
    created,
    summary: `✅ ${note || '入金'} ${money(amount)}\n💰 入金・${actor}・${shortDate(date)}`,
  });
}

/** 記一筆頁面的「找吃的」分頁先送目前座標，接著送出食物文字指令就能直接以該定位找店 */
async function saveLocationFromForm(db: SupabaseClient, actor: string, form: FormRequest): Promise<Response> {
  const { lat, lng, label } = form;
  if (
    !isValidCoord(lat, lng) ||
    (label !== undefined && (typeof label !== 'string' || Array.from(label.trim()).length > 40))
  ) {
    return formResponse({ error: 'invalid' }, 400);
  }
  const { ok } = await setSavedLocation(db, actor, {
    lat: lat as number,
    lng: lng as number,
    label: typeof label === 'string' && label.trim() ? label.trim() : '目前位置',
  });
  return ok ? formResponse({ ok: true }) : formResponse({ error: 'failed' }, 500);
}

/** 記帳表單的 API：身分靠 LIFF ID token，頁面不經手網頁密碼 */
async function handleForm(req: Request): Promise<Response> {
  if (req.headers.get('origin') !== FORM_ORIGIN) return new Response('Forbidden', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'POST') return formResponse({ error: 'method' }, 405);

  const channelId = Deno.env.get('LINE_LOGIN_CHANNEL_ID');
  if (!channelId) {
    console.error('[line-webhook] LINE_LOGIN_CHANNEL_ID 未設定');
    return formResponse({ error: 'unavailable' }, 503);
  }

  let form: FormRequest;
  try {
    form = (await req.json()) as FormRequest;
  } catch {
    return formResponse({ error: 'invalid' }, 400);
  }

  try {
    const userId = form.idToken ? await verifyIdToken(form.idToken, channelId) : null;
    const users = loadUsers();
    const actor = userId && Object.hasOwn(users, userId) ? users[userId] : undefined;
    if (!actor) return formResponse({ error: 'forbidden' }, 403);

    // 帳本用完整網頁：驗過身分才交出網頁密碼，由 LINE 內的瀏覽器存進 localStorage
    if (form.action === 'session') return formResponse({ name: actor, passphrase: passphrase() });

    const db = dbFor(actor);
    if (form.action === 'save') return await saveFromForm(db, actor, form);
    if (form.action === 'deposit') return await saveDepositFromForm(db, actor, form);
    if (form.action === 'location') return await saveLocationFromForm(db, actor, form);

    const categories = (await fetchCategories(db))
      .filter((c) => !c.hidden)
      .map(({ key, label, emoji }) => ({ key, label, emoji }));
    return formResponse({ name: actor, categories });
  } catch (err) {
    console.error('[line-webhook] 表單處理失敗', err instanceof Error ? err.message : JSON.stringify(err));
    return formResponse({ error: 'failed' }, 500);
  }
}

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** 先雜湊再比，長度與內容都不會從回應時間看出來 */
async function isSameSecret(given: string, expected: string): Promise<boolean> {
  const digest = async (text: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0;
}

/**
 * 雲端排程用的推播：密碼同網頁，收件人只能是 LINE_USER_MAP 裡的名字，不接受任意 userId。
 * 帶 picks（哪條懶人包、哪天、為什麼）就在文字後面接推薦卡片。
 * dryRun 不送出：請 LINE 檢查格式，並回報哪幾站沒開。
 * job 是雲端排程的名稱：正式送出後代它寫一筆執行紀錄給每日健康檢查看
 */
async function handlePush(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'method' }, 405);
  const token = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN');
  if (!token || !Deno.env.get('DATING_MAP_PASSPHRASE')) {
    console.error('[line-webhook] 推播所需的 secret 未設定');
    return jsonResponse({ error: 'unavailable' }, 503);
  }
  if (!(await isSameSecret(req.headers.get('x-dating-map-pass') ?? '', passphrase()))) {
    return jsonResponse({ error: 'forbidden' }, 403);
  }

  let body: { to?: unknown; text?: unknown; picks?: unknown; includeEvents?: unknown; dryRun?: unknown; job?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'invalid' }, 400);
  }
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  const names = Array.isArray(body?.to) ? [...new Set(body.to as unknown[])] : [];
  const members = Object.entries(loadUsers());
  const targets = members.filter(([, name]) => names.includes(name));
  if (!text || text.length > PUSH_TEXT_MAX || !names.length || targets.length !== names.length) {
    return jsonResponse({ error: 'invalid' }, 400);
  }
  const { picks, includeEvents, job } = body;
  if (picks !== undefined && !isWeeklyPicks(picks)) return jsonResponse({ error: 'invalid' }, 400);
  if (includeEvents !== undefined && typeof includeEvents !== 'boolean') return jsonResponse({ error: 'invalid' }, 400);
  if (job !== undefined && !isPushJob(job)) return jsonResponse({ error: 'invalid' }, 400);
  let cards: Awaited<ReturnType<typeof weeklyMessage>> | null = null;
  let eventCards: Awaited<ReturnType<typeof weeklyEventsMessage>> = null;
  try {
    const pushDb = dbFor('推播');
    if (picks) cards = await weeklyMessage(pushDb, picks);
    if (includeEvents) eventCards = await weeklyEventsMessage(pushDb);
  } catch (err) {
    const detail = err instanceof Error ? err.message : JSON.stringify(err);
    console.error('[line-webhook] 推薦卡片失敗', detail);
    // 排程接著會改送純文字，成功時那一筆會蓋過這筆
    if (job && body.dryRun !== true) await reportJobRun(dbFor('推播'), passphrase(), job, false, `推薦卡片失敗：${detail}`);
    return jsonResponse({ error: 'cards', detail }, 422);
  }
  const messages: Message[] = [
    { type: 'text', text },
    ...(cards ? [cards.message] : []),
    ...(eventCards ? [eventCards.message] : []),
  ];
  const send = (path: string, payload: unknown) =>
    fetch(`https://api.line.me/v2/bot/message/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });

  if (body.dryRun === true) {
    const res = await send('validate/push', { messages });
    return jsonResponse({
      valid: res.ok,
      detail: res.ok ? null : await res.text(),
      picks: cards?.report ?? [],
      events: eventCards?.summary ?? [],
    });
  }

  const results = await Promise.all(
    targets.map(async ([userId, name]) => {
      try {
        const res = await send('push', { to: userId, messages });
        if (!res.ok) console.error('[line-webhook] push 失敗', res.status, await res.text());
        return { name, ok: res.ok, status: res.status };
      } catch (err) {
        console.error('[line-webhook] push 失敗', err instanceof Error ? err.message : 'unknown');
        return { name, ok: false, status: 0 };
      }
    })
  );
  if (picks && picks.length) {
    const logDb = dbFor('推播');
    const okNames = results.filter((r) => r.ok).map((r) => r.name);
    await Promise.all(
      okNames.flatMap((name) =>
        picks.map((pick) =>
          logOuting(
            logDb,
            {
              kind: 'weekly',
              guideId: pick.guide,
              targetDate: pick.date,
              person: name,
              weather: weatherTag(cards?.report.find((r) => r.guide === pick.guide && r.date === pick.date)?.weather),
            },
            passphrase()
          )
        )
      )
    );
  }
  if (job) {
    const run = pushJobRun(results, cards?.report.length ?? 0);
    await reportJobRun(dbFor('推播'), passphrase(), job, run.ok, run.detail);
  }
  return jsonResponse(
    { results, picks: cards?.report ?? [], events: eventCards?.summary ?? [] },
    results.every((r) => r.ok) ? 200 : 502
  );
}

/**
 * 每週一 10:00 台灣時間由 pg_cron 呼叫：詢問上週末推薦的回饋，沒待問的人不送。
 * 週二到週四同一時間再呼叫一次當補問：推出成功的會標記 asked_at，只有上次沒推出去的（例如 LINE 用量用完）才會再送
 */
async function handleFeedbackAsk(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'method' }, 405);
  const key = Deno.env.get('LINE_REMINDER_KEY');
  const token = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN');
  if (!key || !token || !Deno.env.get('DATING_MAP_PASSPHRASE')) {
    console.error('[line-webhook] 回饋推播所需的 secret 未設定');
    return jsonResponse({ error: 'unavailable' }, 503);
  }
  if (!(await isSameSecret(req.headers.get('x-reminder-key') ?? '', key))) {
    return jsonResponse({ error: 'forbidden' }, 403);
  }

  const pass = passphrase();
  const feedbackDb = dbFor('週一回饋');
  const { data, error } = await feedbackDb.rpc('dating_map_outing_feedback_due', {
    p_passphrase: pass,
    p_today: todayInTaipei(),
  });
  if (error) {
    console.error('[line-webhook] 查詢待問回饋失敗', error.message);
    await reportJobRun(feedbackDb, pass, 'line-outing-feedback', false, `查詢待問失敗：${error.message}`);
    return jsonResponse({ error: 'query', detail: error.message }, 502);
  }

  const rows = (data ?? []) as (FeedbackDueItem & { person: string })[];
  if (!rows.length) {
    await reportJobRun(feedbackDb, pass, 'line-outing-feedback', true, '無待問回饋');
    return jsonResponse({ sent: 0, people: [] });
  }

  const byPerson = new Map<string, FeedbackDueItem[]>();
  for (const row of rows) {
    const list = byPerson.get(row.person) ?? [];
    list.push({
      log_id: row.log_id,
      guide_id: row.guide_id,
      title: row.title,
      target_date: row.target_date,
      kind: row.kind,
    });
    byPerson.set(row.person, list);
  }

  const userIdByName = new Map(Object.entries(loadUsers()).map(([uid, name]) => [name, uid]));
  const sentPeople: string[] = [];
  const failed: { person: string; reason: string }[] = [];

  for (const [person, items] of byPerson.entries()) {
    const userId = userIdByName.get(person);
    if (!userId) {
      console.error('[line-webhook] 回饋推播找不到收件人 userId', person);
      failed.push({ person, reason: 'unknown_person' });
      continue;
    }
    try {
      const res = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ to: userId, messages: [feedbackAskMessage(items)] }),
      });
      if (!res.ok) {
        const detail = await res.text();
        console.error('[line-webhook] 回饋推播失敗', person, res.status, detail);
        failed.push({ person, reason: `HTTP ${res.status}` });
      } else {
        sentPeople.push(person);
        await markFeedbackAsked(feedbackDb, pass, items.map((i) => i.log_id));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'unknown';
      console.error('[line-webhook] 回饋推播例外', person, msg);
      failed.push({ person, reason: msg });
    }
  }

  if (failed.length) {
    await reportJobRun(
      feedbackDb,
      pass,
      'line-outing-feedback',
      false,
      `${failed.map((f) => `${f.person}:${f.reason}`).join('、')}（明天 10:00 補問，週四為止）`
    );
    return jsonResponse({ sent: sentPeople.length, people: sentPeople, failed }, 502);
  }
  await reportJobRun(feedbackDb, pass, 'line-outing-feedback', true, `已通知 ${sentPeople.join('、')}`);
  return jsonResponse({ sent: sentPeople.length, people: sentPeople });
}

/** 標記已推出的回饋詢問；失敗只記 log（最壞是隔天補問時再問一次） */
async function markFeedbackAsked(db: SupabaseClient, pass: string, logIds: number[]): Promise<void> {
  try {
    const { error } = await db.rpc('dating_map_outing_feedback_asked', { p_passphrase: pass, p_log_ids: logIds });
    if (error) console.error('[line-webhook] 標記已問回饋失敗', error.message);
  } catch (err) {
    console.error('[line-webhook] 標記已問回饋例外', err instanceof Error ? err.message : 'unknown');
  }
}

const RAIN_JOB = 'line-rain-check';

/** 推播後記下「這天、這個計畫、這個人」推過了；失敗只記 log（最壞是補跑時再推一次） */
async function recordRainCheck(db: SupabaseClient, pass: string, r: RainCheck, person: string): Promise<void> {
  try {
    const { error } = await db.rpc('dating_map_rain_check_record', {
      p_passphrase: pass,
      p_target_date: r.plan.date,
      p_plan_key: r.plan.key,
      p_person: person,
      p_rain_chance: r.forecast?.day.rainChance ?? null,
      p_b_guide_id: r.b?.kind === 'guide' ? r.b.candidate.guide.id : null,
    });
    if (error) console.error('[line-webhook] 雨天推播紀錄失敗', error.message);
  } catch (err) {
    console.error('[line-webhook] 雨天推播紀錄例外', err instanceof Error ? err.message : 'unknown');
  }
}

const rainSummary = (r: RainCheck) => ({
  plan: r.plan.key,
  title: r.plan.title,
  rainChance: r.forecast?.day.rainChance ?? null,
  wet: r.wet,
  mostlyOutdoor: r.mostlyOutdoor,
  dry: r.dry,
  b: r.b?.kind === 'guide' ? r.b.candidate.guide.title : r.b?.places.map((p) => p.place.name) ?? null,
});

/**
 * 每天 20:30（台北）由 pg_cron 呼叫：明天有排出遊、會下雨又戶外為主，就推 B 計畫給 rain_check_recipients（沒設只推阿康）。
 * 同一天、同一個計畫、同一個人只推一次（dating_map_rain_checks）。21:30 帶 retry: true 再呼叫一次：今晚第一次成功就直接結束。
 * dryRun: true 不推也不記，只請 LINE 驗卡片格式
 */
async function handleRainCheck(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'method' }, 405);
  const key = Deno.env.get('LINE_REMINDER_KEY');
  const token = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN');
  if (!key || !token || !Deno.env.get('DATING_MAP_PASSPHRASE')) {
    console.error('[line-webhook] 雨天檢查所需的 secret 未設定');
    return jsonResponse({ error: 'unavailable' }, 503);
  }
  if (!(await isSameSecret(req.headers.get('x-reminder-key') ?? '', key))) {
    return jsonResponse({ error: 'forbidden' }, 403);
  }
  let body: { retry?: unknown; dryRun?: unknown } = {};
  try {
    body = ((await req.json()) ?? {}) as typeof body;
  } catch {
    body = {};
  }

  const pass = passphrase();
  const db = dbFor('雨天檢查');
  const now = new Date();
  const today = todayInTaipei(now);
  const date = tomorrowDate(now);

  if (body.retry === true) {
    const since = new Date(`${today}T00:00:00+08:00`).toISOString();
    const { data, error } = await db
      .from('dating_map_job_runs')
      .select('ok')
      .eq('job', RAIN_JOB)
      .gte('ran_at', since)
      .order('ran_at', { ascending: false })
      .limit(1);
    if (error) console.error('[line-webhook] 讀雨天檢查紀錄失敗', error.message);
    if ((data as { ok: boolean }[] | null)?.[0]?.ok === true) return jsonResponse({ skipped: 'already-done' });
  }

  try {
    const { data: doneRows, error: doneError } = await db
      .from('dating_map_rain_checks')
      .select('plan_key,person')
      .eq('target_date', date);
    // 讀不到推播紀錄就不推，免得重複推
    if (doneError) throw doneError;
    const done = new Set(((doneRows ?? []) as { plan_key: string; person: string }[]).map((r) => `${r.plan_key}|${r.person}`));

    const checks = await checkRain(db, date, today);
    const wet = checks.filter(needsPlanB);
    // 天氣查不到的計畫算失敗，21:30 補跑時再查一次
    const noWeather = checks.filter((r) => !r.forecast).map((r) => `「${r.plan.title}」天氣查不到`);
    const names = await rainRecipients(db);
    const members = Object.entries(loadUsers());
    const targets = names.flatMap((name) => {
      const userId = members.find(([, n]) => n === name)?.[0];
      return userId ? [{ name, userId }] : [];
    });
    const failed = [...noWeather, ...names.filter((n) => !targets.some((t) => t.name === n)).map((n) => `${n}:不在 LINE_USER_MAP`)];
    const send = (path: string, payload: unknown) =>
      fetch(`https://api.line.me/v2/bot/message/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });

    if (body.dryRun === true) {
      const message = rainPlanMessage(wet);
      const res = message ? await send('validate/push', { messages: [message] }) : null;
      return jsonResponse({
        date,
        plans: checks.map(rainSummary),
        valid: res ? res.ok : null,
        detail: res && !res.ok ? await res.text() : null,
      });
    }

    const sent: string[] = [];
    for (const target of targets) {
      const todo = wet.filter((r) => !done.has(`${r.plan.key}|${target.name}`));
      const message = rainPlanMessage(todo);
      if (!message) continue;
      try {
        const res = await send('push', { to: target.userId, messages: [message] });
        if (!res.ok) {
          console.error('[line-webhook] 雨天推播失敗', target.name, res.status, await res.text());
          failed.push(`${target.name}:HTTP ${res.status}`);
          continue;
        }
        sent.push(target.name);
        for (const r of todo) await recordRainCheck(db, pass, r, target.name);
      } catch (err) {
        failed.push(`${target.name}:${err instanceof Error ? err.message : 'unknown'}`);
      }
    }

    const day = shortDate(date);
    const detail = failed.length
      ? `${failed.join('、')}（21:30 補推）`
      : !checks.length
        ? `${day} 沒有排出遊`
        : !wet.length
          ? `${day} ${checks.length} 個計畫不用 B 計畫`
          : sent.length
            ? `${day} ${wet.length} 個計畫會下雨，已推給 ${sent.join('、')}`
            : `${day} ${wet.length} 個計畫會下雨，之前已推過`;
    await reportJobRun(db, pass, RAIN_JOB, !failed.length, detail);
    return jsonResponse({ date, plans: checks.map(rainSummary), sent, failed }, failed.length ? 502 : 200);
  } catch (err) {
    const msg = err instanceof Error ? err.message : JSON.stringify(err);
    console.error('[line-webhook] 雨天檢查失敗', msg);
    await reportJobRun(db, pass, RAIN_JOB, false, msg);
    return jsonResponse({ error: 'failed' }, 502);
  }
}

/** 共用：收件人名字 → LINE userId（不在 LINE_USER_MAP 的放 missing） */
function lineTargets(names: string[]): { targets: { name: string; userId: string }[]; missing: string[] } {
  const members = Object.entries(loadUsers());
  const targets = names.flatMap((name) => {
    const userId = members.find(([, n]) => n === name)?.[0];
    return userId ? [{ name, userId }] : [];
  });
  return { targets, missing: names.filter((n) => !targets.some((t) => t.name === n)) };
}

function linePost(token: string, path: string, payload: unknown): Promise<Response> {
  return fetch(`https://api.line.me/v2/bot/message/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
}

/** 排程端點共用的檢查：POST、secret 都設了、x-reminder-key 對；不過就回錯誤 Response */
async function cronGate(req: Request, label: string): Promise<{ token: string; body: Record<string, unknown> } | Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'method' }, 405);
  const key = Deno.env.get('LINE_REMINDER_KEY');
  const token = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN');
  if (!key || !token || !Deno.env.get('DATING_MAP_PASSPHRASE')) {
    console.error(`[line-webhook] ${label}所需的 secret 未設定`);
    return jsonResponse({ error: 'unavailable' }, 503);
  }
  if (!(await isSameSecret(req.headers.get('x-reminder-key') ?? '', key))) {
    return jsonResponse({ error: 'forbidden' }, 403);
  }
  let body: Record<string, unknown> = {};
  try {
    const parsed = await req.json();
    body = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    body = {};
  }
  return { token, body };
}

/** retry: true 時看今天這個 job 第一次有沒有成功；成功就不用再跑 */
async function alreadyDoneToday(db: SupabaseClient, job: string, today: string): Promise<boolean> {
  const since = new Date(`${today}T00:00:00+08:00`).toISOString();
  const { data, error } = await db
    .from('dating_map_job_runs')
    .select('ok')
    .eq('job', job)
    .gte('ran_at', since)
    .order('ran_at', { ascending: false })
    .limit(1);
  if (error) console.error('[line-webhook] 讀排程紀錄失敗', job, error.message);
  return (data as { ok: boolean }[] | null)?.[0]?.ok === true;
}

const RAIN_MORNING_JOB = 'line-rain-morning';

const morningSummary = (i: MorningItem) => ({ ...rainSummary(i.check), action: i.action, swapId: i.swapId });

/**
 * 每天 07:30（台北）由 pg_cron 呼叫：今天排好的出遊會下雨又戶外為主，整天沒有雨停空檔就直接換成 B 計畫（rainauto.ts），
 * 推給 rain_auto_recipients（沒設只推阿康），卡片上有「↩️ 換回原計畫」；有雨停空檔的只推 B 計畫讓你們選；前一晚選了照原計畫的只提醒帶傘。
 * 同一個人、同一個計畫當天只推一次（dating_map_rain_checks，plan_key 加 am: 前綴）。08:15 帶 retry: true 補跑。
 * dryRun: true 只判斷、不換不推不記
 */
async function handleRainMorning(req: Request): Promise<Response> {
  const gate = await cronGate(req, '下雨早上自動換');
  if (gate instanceof Response) return gate;
  const { token, body } = gate;
  const pass = passphrase();
  const db = dbFor('下雨自動換');
  const today = todayInTaipei();
  const dryRun = body.dryRun === true;

  if (body.retry === true && (await alreadyDoneToday(db, RAIN_MORNING_JOB, today))) return jsonResponse({ skipped: 'already-done' });

  try {
    const { data: doneRows, error: doneError } = await db.from('dating_map_rain_checks').select('plan_key,person').eq('target_date', today);
    if (doneError) throw doneError;
    const done = new Set(((doneRows ?? []) as { plan_key: string; person: string }[]).map((r) => `${r.plan_key}|${r.person}`));

    const items = await runRainMorning(db, pass, today, today, dryRun);
    const cardItems = items.filter((i) => i.action === 'swapped' || i.action === 'choose');
    const swapIds = new Map(items.flatMap((i) => (i.swapId != null ? [[i.check.plan.key, i.swapId] as [string, number]] : [])));
    const noWeather = items.filter((i) => !i.check.forecast).map((i) => `「${i.check.plan.title}」天氣查不到`);

    if (dryRun) {
      const message = rainPlanMessage(cardItems.map((i) => i.check), { when: '今天', swapIds });
      const res = message ? await linePost(token, 'validate/push', { messages: [message] }) : null;
      return jsonResponse({ date: today, plans: items.map(morningSummary), valid: res ? res.ok : null, detail: res && !res.ok ? await res.text() : null });
    }

    const { targets, missing } = lineTargets(await rainRecipients(db, 'rain_auto_recipients'));
    const failed = [...noWeather, ...missing.map((n) => `${n}:不在 LINE_USER_MAP`)];
    const sent: string[] = [];
    for (const target of targets) {
      const fresh = items.filter((i) => (i.action === 'swapped' || i.action === 'choose' || i.action === 'kept') && !done.has(`am:${i.check.plan.key}|${target.name}`));
      const card = rainPlanMessage(fresh.filter((i) => i.action !== 'kept').map((i) => i.check), { when: '今天', swapIds });
      const kept = keptLine(fresh);
      const messages = [...(card ? [card] : []), ...(kept ? [{ type: 'text', text: kept }] : [])];
      if (!messages.length) continue;
      try {
        const res = await linePost(token, 'push', { to: target.userId, messages });
        if (!res.ok) {
          console.error('[line-webhook] 下雨早上推播失敗', target.name, res.status, await res.text());
          failed.push(`${target.name}:HTTP ${res.status}`);
          continue;
        }
        sent.push(target.name);
        for (const i of fresh) {
          await recordRainCheck(db, pass, { ...i.check, plan: { ...i.check.plan, key: `am:${i.check.plan.key}` } }, target.name);
        }
      } catch (err) {
        failed.push(`${target.name}:${err instanceof Error ? err.message : 'unknown'}`);
      }
    }

    const swapped = items.filter((i) => i.action === 'swapped');
    const day = shortDate(today);
    const detail = failed.length
      ? `${failed.join('、')}（08:15 補跑）`
      : !items.length
        ? `${day} 沒有排出遊`
        : !cardItems.length && !items.some((i) => i.action === 'kept')
          ? `${day} ${items.length} 個計畫不用換`
          : `${day} 自動換 ${swapped.length} 個、讓你們選 ${cardItems.length - swapped.length} 個${sent.length ? `，已推給 ${sent.join('、')}` : '，之前已推過'}`;
    await reportJobRun(db, pass, RAIN_MORNING_JOB, !failed.length, detail);
    return jsonResponse({ date: today, plans: items.map(morningSummary), sent, failed }, failed.length ? 502 : 200);
  } catch (err) {
    const msg = err instanceof Error ? err.message : JSON.stringify(err);
    console.error('[line-webhook] 下雨早上自動換失敗', msg);
    if (!dryRun) await reportJobRun(db, pass, RAIN_MORNING_JOB, false, msg);
    return jsonResponse({ error: 'failed' }, 502);
  }
}

const NIGHT_JOB = 'line-night-check';

/**
 * 每天 20:00（台北）由 pg_cron 呼叫：明天有排出遊就跑出發前檢查（nightcheck.ts），存起來給網頁，推給 night_check_recipients（沒設只推阿康）。
 * 同一個計畫、同一個人只推一次（dating_map_night_checks.pushed_to）；21:00 帶 retry: true 補跑。dryRun: true 只檢查不存不推
 */
async function handleNightCheck(req: Request): Promise<Response> {
  const gate = await cronGate(req, '出發前檢查');
  if (gate instanceof Response) return gate;
  const { token, body } = gate;
  const pass = passphrase();
  const db = dbFor('出發前檢查');
  const now = new Date();
  const today = todayInTaipei(now);
  const date = tomorrowDate(now);
  const dryRun = body.dryRun === true;

  if (body.retry === true && (await alreadyDoneToday(db, NIGHT_JOB, today))) return jsonResponse({ skipped: 'already-done' });

  try {
    const result = await runNightCheck(db, date, today);
    if (dryRun) return jsonResponse({ result, text: nightCheckText(result) });
    if (!result.plans.length) {
      await saveNightCheck(db, pass, result, null);
      await reportJobRun(db, pass, NIGHT_JOB, true, `${shortDate(date)} 沒有排出遊`);
      return jsonResponse({ date, plans: 0 });
    }
    if (!(await saveNightCheck(db, pass, result, '出發前檢查'))) throw new Error('存檔失敗');

    const { data: rows, error } = await db.from('dating_map_night_checks').select('plan_key,pushed_to').eq('target_date', date);
    if (error) throw error;
    const pushed = new Map(((rows ?? []) as { plan_key: string; pushed_to: string[] }[]).map((r) => [r.plan_key, new Set(r.pushed_to)]));
    const { targets, missing } = lineTargets(await rainRecipients(db, 'night_check_recipients'));
    const failed = missing.map((n) => `${n}:不在 LINE_USER_MAP`);
    const sent: string[] = [];
    for (const target of targets) {
      const todo = result.plans.filter((p) => !pushed.get(p.key)?.has(target.name));
      const text = nightCheckText({ ...result, plans: todo });
      if (!text) continue;
      const items = nightButtons({ ...result, plans: todo });
      try {
        const res = await linePost(token, 'push', { to: target.userId, messages: [{ type: 'text', text, quickReply: { items } }] });
        if (!res.ok) {
          console.error('[line-webhook] 出發前檢查推播失敗', target.name, res.status, await res.text());
          failed.push(`${target.name}:HTTP ${res.status}`);
          continue;
        }
        sent.push(target.name);
        for (const p of todo) {
          const { error: markError } = await db.rpc('dating_map_night_check_pushed', { p_passphrase: pass, p_target_date: date, p_plan_key: p.key, p_person: target.name });
          if (markError) console.error('[line-webhook] 出發前檢查推播紀錄失敗', markError.message);
        }
      } catch (err) {
        failed.push(`${target.name}:${err instanceof Error ? err.message : 'unknown'}`);
      }
    }
    const detail = failed.length
      ? `${failed.join('、')}（21:00 補推）`
      : `${shortDate(date)} ${result.plans.length} 個計畫${sent.length ? `，已推給 ${sent.join('、')}` : '，之前已推過'}`;
    await reportJobRun(db, pass, NIGHT_JOB, !failed.length, detail);
    return jsonResponse({ date, plans: result.plans.length, sent, failed }, failed.length ? 502 : 200);
  } catch (err) {
    const msg = err instanceof Error ? err.message : JSON.stringify(err);
    console.error('[line-webhook] 出發前檢查失敗', msg);
    if (!dryRun) await reportJobRun(db, pass, NIGHT_JOB, false, msg);
    return jsonResponse({ error: 'failed' }, 502);
  }
}

const VOTE_JOB = 'line-weekend-vote';

/**
 * 每週四 20:15（台北）由 pg_cron 呼叫：這週末還沒人選好去哪（沒有 👍 就去這條），兩人最近想去的又不一樣，就開一輪投票推給兩個人。
 * 兩人有同一條都想去（交給 💞 你們都想去）、有人還沒按過路線、或已經開過，就不開
 */
async function handleVoteStart(req: Request): Promise<Response> {
  const gate = await cronGate(req, '週末投票');
  if (gate instanceof Response) return gate;
  const { body } = gate;
  const pass = passphrase();
  const db = dbFor('週末投票');
  const dates = weekendDates(new Date());
  const date = dates[0];
  try {
    if (!date) return jsonResponse({ skipped: 'no-weekend' });
    const { data: picked, error } = await db
      .from('dating_map_outing_log')
      .select('id')
      .in('target_date', dates)
      .not('picked_at', 'is', null)
      .limit(1);
    if (error) throw error;
    const { data: planned, error: plannedError } = await db
      .from('dating_map_places')
      .select('id')
      .eq('status', 'confirmed')
      .in('visit_date', dates)
      .limit(1);
    if (plannedError) throw plannedError;
    if (picked?.length || planned?.length) {
      await reportJobRun(db, pass, VOTE_JOB, true, `${shortDate(date)} 已經排好去哪，不用投票`);
      return jsonResponse({ date, skipped: 'planned' });
    }
    if (body.dryRun === true) return jsonResponse({ date, wouldStart: true });
    const res = await startVote(db, pass, date, null);
    if (!res.ok) {
      await reportJobRun(db, pass, VOTE_JOB, true, `${shortDate(date)} 不用投票：${res.reason === 'both_want' ? `都想去「${res.title}」` : `${res.missing.join('、')}還沒按過路線`}`);
      return jsonResponse({ date, skipped: res.reason });
    }
    if (res.existing) {
      await reportJobRun(db, pass, VOTE_JOB, true, `${shortDate(date)} 已經開過投票`);
      return jsonResponse({ date, skipped: 'existing' });
    }
    const sent = (await Promise.all(res.people.map((p) => pushToPeople([p], [voteMessage(res, displayName, p)])))).flat();
    const ok = sent.length === res.people.length;
    await reportJobRun(db, pass, VOTE_JOB, ok, `${shortDate(date)} 開了一輪「${res.a_title}」對「${res.b_title}」，推給 ${sent.join('、') || '沒有人'}`);
    return jsonResponse({ date, vote: res.id, sent }, ok ? 200 : 502);
  } catch (err) {
    const msg = err instanceof Error ? err.message : JSON.stringify(err);
    console.error('[line-webhook] 週末投票失敗', msg);
    await reportJobRun(db, pass, VOTE_JOB, false, msg);
    return jsonResponse({ error: 'failed' }, 502);
  }
}

interface WebRequest {
  passphrase?: unknown;
  who?: unknown;
  action?: unknown;
  date?: unknown;
  id?: unknown;
  choice?: unknown;
  plan?: unknown;
  swap?: unknown;
}

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isId = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0;

/**
 * 網頁的按鈕走這裡，跟 LINE 跑同一份程式：出發前檢查（重新檢查）、投票、換成／換回 B 計畫、照原計畫。
 * 只收 GitHub Pages 網頁來的請求，body 帶網頁密碼與身分（小黃／阿康，要在 LINE_USER_MAP 裡）
 */
async function handleWeb(req: Request): Promise<Response> {
  if (req.headers.get('origin') !== FORM_ORIGIN) return new Response('Forbidden', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'POST') return formResponse({ error: 'method' }, 405);
  let body: WebRequest;
  try {
    body = (await req.json()) as WebRequest;
  } catch {
    return formResponse({ error: 'invalid' }, 400);
  }
  let pass: string;
  try {
    pass = passphrase();
  } catch {
    return formResponse({ error: 'unavailable' }, 503);
  }
  if (typeof body.passphrase !== 'string' || !(await isSameSecret(body.passphrase, pass))) return formResponse({ error: 'forbidden' }, 403);
  const people = new Set(Object.values(loadUsers()));
  const who = typeof body.who === 'string' && people.has(body.who) ? body.who : null;
  if (!who) return formResponse({ error: 'who' }, 400);

  const db = dbFor(who);
  const now = new Date();
  const today = todayInTaipei(now);
  try {
    switch (body.action) {
      case 'night-check': {
        const date = isDate(body.date) ? body.date : tomorrowDate(now);
        if (date < today || date > new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86400_000).toISOString().slice(0, 10)) {
          return formResponse({ error: 'date' }, 400);
        }
        const result = await runNightCheck(db, date, today);
        await saveNightCheck(db, pass, result, who);
        return formResponse({ result, text: nightCheckText(result) });
      }
      case 'vote-current':
        return formResponse({ vote: await currentVote(db, pass) });
      case 'vote-start': {
        const date = isDate(body.date) ? body.date : voteTargetDate(now);
        if (!date || date < today) return formResponse({ error: 'date' }, 400);
        const opened = await openVote(db, who, date);
        if (opened.state) return formResponse({ vote: opened.state });
        const res = opened.start;
        return formResponse({ vote: null, text: res.ok ? null : startFailText(res, (x) => x) });
      }
      case 'vote-cast': {
        if (!isId(body.id) || (body.choice !== 'a' && body.choice !== 'b')) return formResponse({ error: 'invalid' }, 400);
        const state = await castVote(db, pass, body.id, who, body.choice as Choice);
        await afterVote(state, who);
        return formResponse({ vote: state, text: resultText(state, (x) => x) });
      }
      case 'vote-cancel': {
        if (!isId(body.id)) return formResponse({ error: 'invalid' }, 400);
        return formResponse({ cancelled: await cancelVote(db, pass, body.id) });
      }
      case 'rain-swap': {
        // 用 LINE 卡片同一套編碼驗一次，格式不對就不換
        const swap = body.swap && typeof body.swap === 'object' ? decodeSwap(encodeSwap(body.swap as Parameters<typeof encodeSwap>[0])) : null;
        if (!swap || !swap.plan) return formResponse({ error: 'invalid' }, 400);
        const result = await swapToPlanB(db, pass, swap, today);
        const swapId = await recordSwap(db, pass, { date: swap.date, planKey: swap.plan, planTitle: typeof body.plan === 'string' ? body.plan.slice(0, 200) : null, rainChance: null }, result, 'web', who);
        return formResponse({ text: result.text, swapId });
      }
      case 'rain-undo': {
        if (!isId(body.id)) return formResponse({ error: 'invalid' }, 400);
        return formResponse({ text: await undoSwap(db, pass, body.id, who) });
      }
      case 'rain-keep': {
        if (!isDate(body.date) || typeof body.plan !== 'string') return formResponse({ error: 'invalid' }, 400);
        await keepPlan(db, pass, body.date, body.plan.slice(0, 40), who);
        return formResponse({ ok: true });
      }
      default:
        return formResponse({ error: 'action' }, 400);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : JSON.stringify(err);
    console.error('[line-webhook] 網頁動作失敗', body.action, msg);
    return formResponse({ error: 'failed' }, 500);
  }
}

/**
 * 「你們都想去」：按完 ❤️／📌 後，另一個人 30 天內也按過同一條（第一次配對）就各推一則，問要不要這週末就去。
 * 只在配對成功時通知，不是每按一次就通知對方；失敗只記 log，不影響剛剛的「記下了」
 */
async function notifyMatches(db: SupabaseClient, actor: string, guideId: number): Promise<void> {
  const token = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN');
  if (!token) return;
  try {
    const matches = await newMatches(db, actor, guideId);
    if (!matches.length) return;
    const date = weekendDates(new Date())[0];
    if (!date) return;
    const userIdByName = new Map(Object.entries(loadUsers()).map(([uid, name]) => [name, uid]));
    const push = (to: string, message: Message) =>
      fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ to, messages: [message] }),
      });
    // 綁了兩人群組就推一則到群組；推失敗再各自私訊
    const group = await boundGroup(db);
    for (const { partner, title } of matches) {
      if (group) {
        const pair: [string, string] = [displayName(actor), displayName(partner)];
        const res = await push(group.id, matchMessage({ title, guide: guideId, pair, date }));
        if (res.ok) continue;
        console.error('[line-webhook] 群組配對通知失敗，改私訊', res.status, await res.text());
      }
      for (const [to, other] of [[actor, partner], [partner, actor]]) {
        const userId = userIdByName.get(to);
        if (!userId) {
          console.error('[line-webhook] 配對通知找不到收件人', to);
          continue;
        }
        const res = await push(userId, matchMessage({ title, guide: guideId, partner: displayName(other), date }));
        if (!res.ok) console.error('[line-webhook] 配對通知失敗', to, res.status, await res.text());
      }
    }
  } catch (err) {
    console.error('[line-webhook] 配對通知例外', err instanceof Error ? err.message : JSON.stringify(err));
  }
}

const webCorsHeaders = {
  'Access-Control-Allow-Origin': FORM_ORIGIN,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, x-dating-map-pass, x-dating-map-who',
  Vary: 'Origin',
};

const webResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...webCorsHeaders, 'Content-Type': 'application/json' } });

/** x-dating-map-who 是網頁用 base64 包的 UTF-8 名字；解不開回空字串 */
function decodeWho(raw: string | null): string {
  try {
    const bytes = Uint8Array.from(atob(raw ?? ''), (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes).trim();
  } catch {
    return '';
  }
}

/**
 * 網頁在懶人包按 ❤️ 喜歡、📌 收藏後呼叫：跟 LINE 按鈕一樣檢查兩人是不是都想去，第一次配對就各推「💞 你們都想去」。
 * 喜歡、收藏本身網頁直接寫 RPC，這裡只負責 LINE 推播；同一條、同一對人只會通知一次（dating_map_outing_matches）
 */
/** 網頁呼叫共用的檢查：限網站來源、POST、密碼 header 與身分；通過回 { actor, body }，否則回要送出的 Response */
async function webAuth(req: Request): Promise<{ actor: string; body: Record<string, unknown> } | Response> {
  if (req.headers.get('origin') !== FORM_ORIGIN) return new Response('Forbidden', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: webCorsHeaders });
  if (req.method !== 'POST') return webResponse({ error: 'method' }, 405);
  if (!Deno.env.get('DATING_MAP_PASSPHRASE')) return webResponse({ error: 'unavailable' }, 503);
  if (!(await isSameSecret(req.headers.get('x-dating-map-pass') ?? '', passphrase()))) {
    return webResponse({ error: 'forbidden' }, 403);
  }
  const actor = decodeWho(req.headers.get('x-dating-map-who'));
  if (!actor || !Object.values(loadUsers()).includes(actor)) return webResponse({ error: 'who' }, 403);
  try {
    const body = (await req.json()) as unknown;
    if (!body || typeof body !== 'object') return webResponse({ error: 'invalid' }, 400);
    return { actor, body: body as Record<string, unknown> };
  } catch {
    return webResponse({ error: 'invalid' }, 400);
  }
}

/** 網頁展開懶人包時的吃飯站：跟 LINE 卡片同一套，但只用快取的營業時間，不花 Google 額度。body { guide } */
async function handleWebMeal(req: Request): Promise<Response> {
  const auth = await webAuth(req);
  if (auth instanceof Response) return auth;
  const guideId = Number(auth.body.guide);
  if (!Number.isInteger(guideId) || guideId <= 0) return webResponse({ error: 'invalid' }, 400);
  try {
    const db = dbFor(auth.actor);
    const guide = await fetchGuide(db, guideId);
    const now = new Date();
    return webResponse({ meals: guide ? await fetchMealStops(db, guide, weekendDates(now)[0], { lookups: 0, now }) : [] });
  } catch (err) {
    console.error('[line-webhook] 網頁吃飯站失敗', err instanceof Error ? err.message : 'unknown');
    return webResponse({ error: 'failed' }, 500);
  }
}

async function handleWebMatch(req: Request): Promise<Response> {
  const auth = await webAuth(req);
  if (auth instanceof Response) return auth;
  const { actor, body } = auth;
  const guideId = Number(body?.guide_id);
  if (!Number.isInteger(guideId) || guideId <= 0) return webResponse({ error: 'invalid' }, 400);
  await notifyMatches(dbFor(actor), actor, guideId);
  return webResponse({ ok: true });
}

/** 網頁「去哪吃」：跟 LINE 同一套找店、營業時間與名單邏輯，回 JSON。驗證方式同 /web-match */
async function handleWebFood(req: Request): Promise<Response> {
  if (req.headers.get('origin') !== FORM_ORIGIN) return new Response('Forbidden', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: webCorsHeaders });
  if (req.method !== 'POST') return webResponse({ error: 'method' }, 405);
  if (!Deno.env.get('DATING_MAP_PASSPHRASE')) return webResponse({ error: 'unavailable' }, 503);
  if (!(await isSameSecret(req.headers.get('x-dating-map-pass') ?? '', passphrase()))) {
    return webResponse({ error: 'forbidden' }, 403);
  }
  const actor = decodeWho(req.headers.get('x-dating-map-who'));
  if (!actor || !Object.values(loadUsers()).includes(actor)) return webResponse({ error: 'who' }, 403);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return webResponse({ error: 'invalid' }, 400);
  }
  const step = webFoodStep(body);
  if (!step) return webResponse({ error: 'invalid' }, 400);
  try {
    const result = await findFood(dbFor(actor), step, new Date());
    if ('failure' in result) return webResponse({ failure: result.failure });
    return webResponse(webFoodReply(step, result));
  } catch (err) {
    console.error('[line-webhook] 網頁找吃的失敗', err instanceof Error ? err.message : 'unknown');
    return webResponse({ failure: '暫時找不到，晚點再試' }, 500);
  }
}

/** 網頁「🤖 小幫手」能問的只讀指令，回 LINE 同一段文字 */
const WEB_TEXT_KINDS = ['travel_news', 'accuracy', 'year_ago', 'recall', 'checkup', 'food_lists'] as const;
type WebTextKind = (typeof WEB_TEXT_KINDS)[number];
const WEB_TEXT_LABEL: Record<WebTextKind, string> = {
  travel_news: '旅遊快訊',
  accuracy: '推薦準不準',
  year_ago: '一年前的今天',
  recall: '回憶',
  checkup: '行程健檢',
  food_lists: '附近名店',
};

/**
 * 網頁的旅遊快訊、推薦準不準、一年前的今天、回憶、行程健檢、附近名店：跑跟 LINE 同一支函式、回同一段文字，
 * 兩邊不會各算一套。body { kind, q?（回憶的地點）, date?（健檢日期 YYYY-MM-DD）, lat?, lng?（附近名店的網頁定位） }
 */
async function handleWebText(req: Request): Promise<Response> {
  const auth = await webAuth(req);
  if (auth instanceof Response) return auth;
  const { actor, body } = auth;
  const kind = String(body.kind ?? '') as WebTextKind;
  if (!WEB_TEXT_KINDS.includes(kind)) return webResponse({ error: 'invalid' }, 400);
  const db = dbFor(actor);
  const today = todayInTaipei();
  try {
    let text: string;
    if (kind === 'travel_news') text = await travelNews();
    else if (kind === 'accuracy') text = await accuracyReport(db);
    else if (kind === 'year_ago') text = await recallYearAgo(db, today);
    else if (kind === 'recall') {
      const q = parseRecall(`回憶 ${String(body.q ?? '').trim()}`);
      if (!q) return webResponse({ error: 'invalid' }, 400);
      text = await recallPlace(db, q);
    } else if (kind === 'checkup') {
      const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
      text = await checkupReply(db, date, today);
    } else {
      const lat = Number(body.lat);
      const lng = Number(body.lng);
      const given =
        body.lat != null && body.lng != null && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
          ? { lat, lng }
          : null;
      text = await foodListsText(db, actor, given, '\n\n（沒拿到你的位置，先用士林站；允許網頁讀位置後再按一次）');
    }
    return webResponse({ text });
  } catch (err) {
    console.error(`[line-webhook] 網頁${WEB_TEXT_LABEL[kind]}失敗`, err instanceof Error ? err.message : JSON.stringify(err));
    return webResponse({ text: `${WEB_TEXT_LABEL[kind]}暫時讀不到，等一下再按一次` });
  }
}

const WEB_ASK_TEXT_MAX = 120;

function webTextOk(text: string): boolean {
  if (!text || Array.from(text).length > WEB_ASK_TEXT_MAX || /https?:\/\//i.test(text)) return false;
  const parsed = parseText(text, todayInTaipei());
  return parsed != null && WEB_ASK_TYPES.has(parsed.type);
}

/** 卡片上的按鈕：二選一的作答、去哪玩／找吃的那幾步、抽籤再抽一次 */
function webDataOk(data: string): boolean {
  if (data.length > 300) return false;
  if (isDuelData(data)) return true;
  try {
    const parsed: unknown = JSON.parse(data);
    return isOutingStep(parsed) || isPickStep(parsed);
  } catch {
    return false;
  }
}

const WEB_FILTER = { text: webTextOk, data: webDataOk };

/**
 * 網頁小幫手：body { text } 等於在 LINE 打這句、{ data } 等於按卡片按鈕，lat/lng 是網頁定位（先存成近期定位，跟 LINE 分享位置一樣）。
 * 直接呼叫 LINE 的 onText／onPostback，回覆收起來轉成 { replies: [{ text, buttons }] }，兩邊不會各算一套
 */
async function handleWebAsk(req: Request): Promise<Response> {
  const auth = await webAuth(req);
  if (auth instanceof Response) return auth;
  const { actor, body } = auth;
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  const data = typeof body.data === 'string' ? body.data : '';
  // 打了網頁不收的話：說清楚，不要讓網頁顯示成連線失敗
  if (text && !webTextOk(text)) {
    return webResponse({ replies: [{ text: '這句我看不懂，或是只能在 LINE 用。按上面的按鈕選，黃色的可以再補幾個詞', buttons: [] }] });
  }
  if (!text && !(data && webDataOk(data))) return webResponse({ error: 'invalid' }, 400);

  const token = `web:${crypto.randomUUID()}`;
  const captured: { message: Message; items: QuickReplyItem[] }[] = [];
  webCaptures.set(token, captured);
  try {
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (body.lat != null && body.lng != null && isValidCoord(lat, lng)) {
      await setSavedLocation(dbFor(actor), actor, { lat: roundCoord(lat), lng: roundCoord(lng), label: '目前位置' });
    }
    if (text) await onText(token, actor, 'web', text);
    else await onPostback(token, actor, data);
  } catch (err) {
    console.error('[line-webhook] 網頁小幫手失敗', err instanceof Error ? err.message : JSON.stringify(err));
    return webResponse({ replies: [{ text: '暫時找不到，等一下再試', buttons: [] }] });
  } finally {
    webCaptures.delete(token);
  }
  const replies = captured.map((c) => toWebReply(c.message, c.items, WEB_FILTER)).filter((r) => r.text || r.buttons.length);
  return webResponse({ replies: replies.length ? replies : [{ text: '這句我沒聽懂，換個說法試試', buttons: [] }] });
}

/**
 * 網頁行程的天氣小標也看氣象署特報（大雨、豪雨、颱風），會下雨的判斷跟 LINE 一樣用 weather-rules.ts 的 isWet。
 * body { spots: [{ date, area }] } → { alerts: string[][] }，順序同 spots；沒金鑰或查不到回空陣列
 */
async function handleWebWeather(req: Request): Promise<Response> {
  const auth = await webAuth(req);
  if (auth instanceof Response) return auth;
  const spots = Array.isArray(auth.body.spots) ? (auth.body.spots as unknown[]).slice(0, 14) : null;
  if (!spots) return webResponse({ error: 'invalid' }, 400);
  const clean = spots.map((raw) => {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const date = typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : null;
    const area = typeof r.area === 'string' ? r.area.slice(0, 40) : null;
    return { date, area };
  });
  const warnings = await fetchCwaWarnings();
  const today = todayInTaipei();
  const alerts = clean.map(({ date, area }) => {
    const county = splitArea(area)?.county;
    if (!date || !county || !warnings) return [];
    return alertsOn(warnings.get(county) ?? [], date, today);
  });
  return webResponse({ alerts });
}

/** 「我的收藏」：最近收藏的路線排成這週末的卡片（左右滑）；沒有就說怎麼收藏 */
async function replySavedGuides(db: SupabaseClient, replyToken: string, actor: string): Promise<void> {
  const tryAgain = [messageButton('🎲 明天隨便挑', '明天隨便挑')];
  try {
    const picks = savedPicks(await fetchSaved(db), actor, new Date(), displayName);
    if (!picks.length) {
      await reply(replyToken, '📌 還沒有收藏的路線。每日推播看到喜歡的按「📌 收藏」就會存在這裡', tryAgain);
      return;
    }
    const { message } = await weeklyMessage(db, picks);
    await replyMessage(replyToken, message, [WISH_LIST_BUTTON]);
  } catch (err) {
    console.error('[line-webhook] 讀收藏失敗', err instanceof Error ? err.message : JSON.stringify(err));
    await reply(replyToken, '收藏暫時讀不到，晚點再試', tryAgain);
  }
}

/** 推播送不出去時收回剛寫的每日紀錄，補跑才會再推；失敗只記 log */
async function discardDailyLog(db: SupabaseClient, pass: string, logId: number): Promise<void> {
  try {
    const { error } = await db.rpc('dating_map_outing_log_discard', { p_passphrase: pass, p_log_id: logId });
    if (error) console.error('[line-webhook] 收回每日紀錄失敗', error.message);
  } catch (err) {
    console.error('[line-webhook] 收回每日紀錄例外', err instanceof Error ? err.message : 'unknown');
  }
}

/**
 * 每天台北 12:15 由 pg_cron 呼叫：每個收件人（daily_outing_recipients，沒設只推阿康）推一張這週末的路線，
 * 按 ❤️ 喜歡、📌 收藏、👍 就去這條都會回饋喜好。同一人同一天只推一次；13:15 帶 retry: true 補推還沒推到的人。
 * dryRun: true 不推不記，只請 LINE 驗卡片格式並回報會推哪條
 */
async function handleDailyOuting(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'method' }, 405);
  const key = Deno.env.get('LINE_REMINDER_KEY');
  const token = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN');
  if (!key || !token || !Deno.env.get('DATING_MAP_PASSPHRASE')) {
    console.error('[line-webhook] 每日推播所需的 secret 未設定');
    return jsonResponse({ error: 'unavailable' }, 503);
  }
  if (!(await isSameSecret(req.headers.get('x-reminder-key') ?? '', key))) {
    return jsonResponse({ error: 'forbidden' }, 403);
  }
  let body: { retry?: unknown; dryRun?: unknown } = {};
  try {
    body = ((await req.json()) ?? {}) as typeof body;
  } catch {
    body = {};
  }

  const pass = passphrase();
  const db = dbFor('每日推播');
  const now = new Date();
  const today = todayInTaipei(now);
  const dryRun = body.dryRun === true;
  const send = (path: string, payload: unknown) =>
    fetch(`https://api.line.me/v2/bot/message/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });

  try {
    const names = await dailyRecipients(db);
    const members = Object.entries(loadUsers());
    const failed: string[] = names.filter((n) => !members.some(([, m]) => m === n)).map((n) => `${n}:不在 LINE_USER_MAP`);
    const done = dryRun ? new Set<string>() : await pushedToday(db, today);
    const sent: { name: string; guide: string; date: string }[] = [];
    const checked: { name: string; guide: string; date: string; valid: boolean; detail: string | null }[] = [];

    for (const [userId, name] of members) {
      if (!names.includes(name) || done.has(name)) continue;
      try {
        const plan = await suggest(db, { kind: 'any', shown: [], when: 'wknd', person: name }, now);
        const { guide } = plan.pick.candidate;
        if (dryRun) {
          const res = await send('validate/push', { messages: [dailyMessage(plan)] });
          checked.push({ name, guide: guide.title, date: plan.pick.date, valid: res.ok, detail: res.ok ? null : await res.text() });
          continue;
        }
        const logId = await logOuting(
          db,
          { kind: 'daily', guideId: guide.id, targetDate: plan.pick.date, person: name, weather: weatherTag(plan.pick.weather) },
          pass
        );
        // 沒寫到紀錄就不推：補跑時分不出推過了沒，會重複推
        if (!logId) {
          failed.push(`${name}:寫推薦紀錄失敗`);
          continue;
        }
        const res = await send('push', { to: userId, messages: [dailyMessage(plan, logId)] });
        if (!res.ok) {
          console.error('[line-webhook] 每日推播失敗', name, res.status, await res.text());
          failed.push(`${name}:HTTP ${res.status}`);
          await discardDailyLog(db, pass, logId);
          continue;
        }
        sent.push({ name, guide: guide.title, date: plan.pick.date });
      } catch (err) {
        failed.push(`${name}:${err instanceof Error ? err.message : 'unknown'}`);
      }
    }

    if (dryRun) return jsonResponse({ today, checked, failed });
    const detail = failed.length
      ? `${failed.join('、')}${body.retry === true ? '' : '（13:15 補推）'}`
      : sent.length
        ? `已推給 ${sent.map((s) => `${s.name}「${s.guide}」`).join('、')}`
        : '今天都推過了';
    await reportJobRun(db, pass, DAILY_JOB, !failed.length, detail);
    return jsonResponse({ today, sent, failed }, failed.length ? 502 : 200);
  } catch (err) {
    const msg = err instanceof Error ? err.message : JSON.stringify(err);
    console.error('[line-webhook] 每日推播失敗', msg);
    if (!dryRun) await reportJobRun(db, pass, DAILY_JOB, false, msg);
    return jsonResponse({ error: 'failed' }, 502);
  }
}

/** 每天早上由 pg_cron 呼叫；密鑰跟網頁密碼分開，收件人固定是提醒的主人 */
async function handleRemind(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'method' }, 405);
  const key = Deno.env.get('LINE_REMINDER_KEY');
  const owner = Deno.env.get('LINE_REMINDER_OWNER');
  const token = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN');
  const userId = Object.entries(loadUsers()).find(([, name]) => name === owner)?.[0];
  if (!key || !owner || !token || !userId || !Deno.env.get('DATING_MAP_PASSPHRASE')) {
    console.error('[line-webhook] 早上推播所需的 secret 未設定');
    return jsonResponse({ error: 'unavailable' }, 503);
  }
  if (!(await isSameSecret(req.headers.get('x-reminder-key') ?? '', key))) {
    return jsonResponse({ error: 'forbidden' }, 403);
  }
  const db = dbFor(owner);
  try {
    const status = await sendMorning(db, { key, userId, token, today: todayInTaipei() });
    await reportJobRun(
      db,
      passphrase(),
      'line-reminder-morning',
      true,
      status === 'already' ? '已完成，略過' : '已推播'
    );
    return jsonResponse({ status });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'unknown';
    console.error('[line-webhook] 早上推播失敗', msg);
    await reportJobRun(db, passphrase(), 'line-reminder-morning', false, msg);
    return jsonResponse({ error: 'failed' }, 502);
  }
}

/** 每日凌晨由 pg_cron（或手動排程）呼叫：同步文化部、觀光署、新北文化局的雙北／北北基開放資料至 dating_map_events */
async function handleEventsSync(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'method' }, 405);
  const remKey = Deno.env.get('LINE_REMINDER_KEY');
  const pass = Deno.env.get('DATING_MAP_PASSPHRASE');
  if (!pass) return jsonResponse({ error: 'unavailable' }, 503);

  const givenRem = req.headers.get('x-reminder-key') ?? '';
  const givenPass = req.headers.get('x-dating-map-pass') ?? '';
  const okByRem = Boolean(remKey && givenRem && (await isSameSecret(givenRem, remKey)));
  const okByPass = Boolean(givenPass && (await isSameSecret(givenPass, pass)));
  if (!okByRem && !okByPass) return jsonResponse({ error: 'forbidden' }, 403);

  const db = dbFor('活動同步');
  try {
    const stats = await syncEvents(db);
    const hasData = stats.upserted > 0;
    const perSource = Object.entries(stats.bySource)
      .map(([src, v]) => `${src} ${v.upserted}${v.ok ? '' : '⚠'}`)
      .join('、');
    const detail = hasData
      ? `同步 ${stats.upserted} 筆（${perSource}；補座標 ${stats.geocoded}、去重 ${stats.duplicates}）`
      : `未寫入活動資料（${perSource}）`;
    await reportJobRun(db, pass, 'line-events-sync', hasData, detail);
    return jsonResponse({ ok: true, ...stats });
  } catch (err) {
    const msg = err instanceof Error ? err.message : JSON.stringify(err);
    console.error('[line-webhook] 活動同步失敗', msg);
    await reportJobRun(db, pass, 'line-events-sync', false, msg);
    return jsonResponse({ error: 'failed' }, 502);
  }
}

/** 每週三 03:00（UTC 週二 19:00）由 pg_cron 呼叫：檢查展期結束與最多 15 筆商家 Google 營業狀態 */
async function handleFreshness(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'method' }, 405);
  const key = Deno.env.get('LINE_REMINDER_KEY');
  const pass = Deno.env.get('DATING_MAP_PASSPHRASE');
  if (!key || !pass) {
    console.error('[line-webhook] 歇業檢查所需的 secret 未設定');
    return jsonResponse({ error: 'unavailable' }, 503);
  }
  if (!(await isSameSecret(req.headers.get('x-reminder-key') ?? '', key))) {
    return jsonResponse({ error: 'forbidden' }, 403);
  }

  const db = dbFor('歇業檢查');
  try {
    const result = await runFreshnessCheck(db, pass, todayInTaipei());
    return jsonResponse(result, result.ok ? 200 : 502);
  } catch (err) {
    const msg = err instanceof Error ? err.message : JSON.stringify(err);
    console.error('[line-webhook] 歇業檢查失敗', msg);
    await reportJobRun(db, pass, 'line-places-freshness', false, msg);
    return jsonResponse({ ok: false, error: 'failed' }, 502);
  }
}

/** 每日 09:30（UTC 01:30）由 pg_cron 呼叫：檢查排程健康狀態，異常時 LINE 通知主人（72 小時去重） */
async function handleHealthCheck(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'method' }, 405);
  const key = Deno.env.get('LINE_REMINDER_KEY');
  const owner = Deno.env.get('LINE_REMINDER_OWNER');
  const token = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN');
  const pass = Deno.env.get('DATING_MAP_PASSPHRASE');
  const userId = Object.entries(loadUsers()).find(([, name]) => name === owner)?.[0];
  if (!key || !owner || !token || !userId || !pass) {
    console.error('[line-webhook] 排程健康檢查所需的 secret 未設定');
    return jsonResponse({ error: 'unavailable' }, 503);
  }
  if (!(await isSameSecret(req.headers.get('x-reminder-key') ?? '', key))) {
    return jsonResponse({ error: 'forbidden' }, 403);
  }

  const db = dbFor('健康檢查');
  try {
    const result = await runHealthCheck(db, pass, { userId, token });
    return jsonResponse(result);
  } catch (err) {
    console.error('[line-webhook] 排程健康檢查失敗', err instanceof Error ? err.message : JSON.stringify(err));
    return jsonResponse({ ok: false, error: 'failed' }, 502);
  }
}

/**
 * 網頁的「🔗 貼連結收藏」：跟 LINE 轉傳同一套解析與存法。
 * action=resolve 回解析結果；action=save 存使用者選的那一個（pick 是 resolve 回來的候選，格式同 LINE 按鈕）
 */
async function handleWebLink(req: Request): Promise<Response> {
  if (req.headers.get('origin') !== FORM_ORIGIN) return new Response('Forbidden', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: webCorsHeaders });
  if (req.method !== 'POST') return webResponse({ error: 'method' }, 405);
  if (!Deno.env.get('DATING_MAP_PASSPHRASE')) return webResponse({ error: 'unavailable' }, 503);
  if (!(await isSameSecret(req.headers.get('x-dating-map-pass') ?? '', passphrase()))) {
    return webResponse({ error: 'forbidden' }, 403);
  }
  const actor = decodeWho(req.headers.get('x-dating-map-who'));
  if (!actor || !Object.values(loadUsers()).includes(actor)) return webResponse({ error: 'who' }, 403);
  let body: { action?: unknown; url?: unknown; pick?: unknown; text?: unknown; names?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return webResponse({ error: 'invalid' }, 400);
  }
  const db = dbFor(actor);
  try {
    if (body?.action === 'resolve') {
      const links = typeof body.url === 'string' && body.url.length <= 2000 ? extractLinks(body.url, 1) : [];
      if (!links.length) return webResponse({ error: 'not-a-link' }, 400);
      const res = await resolveLink(db, links[0]);
      return webResponse({
        title: res.title,
        failure: res.failure,
        url: res.link.url,
        sure: res.sure ? pickData(res.sure, res.link.url) : null,
        options: res.options.map((c) => ({ label: optionLabel(c), address: c.address, badges: c.badges, pick: pickData(c, res.link.url) })),
      });
    }
    // 📋 貼文字變行程：拆名稱、對網站上的地點（不查 Google）
    if (body?.action === 'paste') {
      if (typeof body.text !== 'string' || body.text.length > 8000) return webResponse({ error: 'invalid' }, 400);
      const names = extractPlaceNames(body.text);
      return webResponse({ items: names.length ? await resolvePaste(db, names) : [] });
    }
    if (body?.action === 'paste-save') {
      const step = { s: 'ps', n: body.names };
      if (!isPasteStep(step)) return webResponse({ error: 'invalid' }, 400);
      const res = await savePasted(db, passphrase(), actor, step.n, '網頁');
      return webResponse({ ...res, text: pasteSavedText(res) });
    }
    if (body?.action === 'save' && isLinkPick(body.pick)) {
      const [c] = await withBadges(db, [pickToCandidate(body.pick)]);
      const saved = await saveCandidate(db, passphrase(), actor, c, body.pick.u ?? null, '網頁');
      return webResponse(saved);
    }
    return webResponse({ error: 'invalid' }, 400);
  } catch (err) {
    console.error('[line-webhook] 網頁連結收藏失敗', err instanceof Error ? err.message : JSON.stringify(err));
    return webResponse({ error: 'failed' }, 502);
  }
}

/**
 * 圖文選單：x-reminder-key 保護。預設只驗證，body {"apply":true,"ref":"<commit>"} 才建立、上傳圖片、設成所有人的預設，
 * 成功後刪掉其他 poguan-main-* 舊選單；{"remove":true} 拿掉 API 預設選單，退回 OA Manager 手動設的選單。
 * 圖片讀 repo 指定 commit 的 static/adventure-map/line/richmenu.png
 */
async function handleRichMenu(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'method' }, 405);
  const key = Deno.env.get('LINE_REMINDER_KEY');
  const token = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN');
  const rawLiff = Deno.env.get('LINE_LIFF_ID');
  const liffId = cleanLiffId(rawLiff);
  if (!key || !token) return jsonResponse({ error: 'unavailable' }, 503);
  if (!(await isSameSecret(req.headers.get('x-reminder-key') ?? '', key))) return jsonResponse({ error: 'forbidden' }, 403);
  let body: { apply?: unknown; ref?: unknown; remove?: unknown } = {};
  try {
    body = ((await req.json()) ?? {}) as typeof body;
  } catch {
    body = {};
  }
  const auth = { Authorization: `Bearer ${token}` };
  if (body.remove === true) {
    const del = await fetch('https://api.line.me/v2/bot/user/all/richmenu', { method: 'DELETE', headers: auth });
    if (!del.ok) return jsonResponse({ step: 'remove', status: del.status, detail: await del.text() }, 502);
    return jsonResponse({ ok: true, removed: true });
  }
  // 記一筆、帳本要開 LIFF；沒設 LIFF 就不建選單，免得蓋掉原本的
  if (!liffId) return jsonResponse({ error: 'liff', rawLength: rawLiff?.length ?? 0 }, 503);
  const menu = richMenuBody(liffId);
  const check = await fetch('https://api.line.me/v2/bot/richmenu/validate', {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify(menu),
  });
  if (!check.ok) return jsonResponse({ step: 'validate', status: check.status, detail: await check.text() }, 502);
  const src = imageUrl(typeof body.ref === 'string' ? body.ref : 'main');
  if (!src) return jsonResponse({ error: 'ref' }, 400);
  const image = await fetch(src);
  if (!image.ok) return jsonResponse({ step: 'image', status: image.status, src }, 502);
  const png = new Uint8Array(await image.arrayBuffer());
  if (body.apply !== true) return jsonResponse({ valid: true, imageBytes: png.length, src, areas: menu.areas.length, name: MENU_NAME });

  const created = await fetch('https://api.line.me/v2/bot/richmenu', {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify(menu),
  });
  if (!created.ok) return jsonResponse({ step: 'create', status: created.status, detail: await created.text() }, 502);
  const { richMenuId } = (await created.json()) as { richMenuId: string };
  const upload = await fetch(`https://api-data.line.me/v2/bot/richmenu/${richMenuId}/content`, {
    method: 'POST',
    headers: { ...auth, 'Content-Type': 'image/png' },
    body: png,
  });
  if (!upload.ok) return jsonResponse({ step: 'upload', richMenuId, status: upload.status, detail: await upload.text() }, 502);
  const def = await fetch(`https://api.line.me/v2/bot/user/all/richmenu/${richMenuId}`, { method: 'POST', headers: auth });
  if (!def.ok) return jsonResponse({ step: 'default', richMenuId, status: def.status, detail: await def.text() }, 502);
  // 刪掉這支建過的舊選單（只刪 poguan-main-* 開頭的，不碰別人建的）
  const removed: string[] = [];
  const list = await fetch('https://api.line.me/v2/bot/richmenu/list', { headers: auth });
  if (list.ok) {
    const { richmenus } = (await list.json()) as { richmenus?: { richMenuId: string; name: string }[] };
    for (const m of richmenus ?? []) {
      if (m.richMenuId === richMenuId || !m.name.startsWith(MENU_PREFIX)) continue;
      const del = await fetch(`https://api.line.me/v2/bot/richmenu/${m.richMenuId}`, { method: 'DELETE', headers: auth });
      if (del.ok) removed.push(m.name);
    }
  }
  return jsonResponse({ ok: true, richMenuId, removed });
}

Deno.serve(async (req) => {
  const { pathname } = new URL(req.url);
  if (pathname.endsWith('/liff')) return handleForm(req);
  if (pathname.endsWith('/web-match')) return handleWebMatch(req);
  if (pathname.endsWith('/web-food')) return handleWebFood(req);
  if (pathname.endsWith('/web-meal')) return handleWebMeal(req);
  if (pathname.endsWith('/web-text')) return handleWebText(req);
  if (pathname.endsWith('/web-ask')) return handleWebAsk(req);
  if (pathname.endsWith('/web-weather')) return handleWebWeather(req);
  if (pathname.endsWith('/link')) return handleWebLink(req);
  if (pathname.endsWith('/richmenu')) return handleRichMenu(req);
  if (pathname.endsWith('/push')) return handlePush(req);
  if (pathname.endsWith('/remind')) return handleRemind(req);
  if (pathname.endsWith('/events-sync')) return handleEventsSync(req);
  if (pathname.endsWith('/feedback-ask')) return handleFeedbackAsk(req);
  if (pathname.endsWith('/freshness')) return handleFreshness(req);
  if (pathname.endsWith('/health-check')) return handleHealthCheck(req);
  if (pathname.endsWith('/rain-check')) return handleRainCheck(req);
  if (pathname.endsWith('/rain-morning')) return handleRainMorning(req);
  if (pathname.endsWith('/night-check')) return handleNightCheck(req);
  if (pathname.endsWith('/vote-start')) return handleVoteStart(req);
  if (pathname.endsWith('/web')) return handleWeb(req);
  if (pathname.endsWith('/daily-outing')) return handleDailyOuting(req);
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  const secret = Deno.env.get('LINE_CHANNEL_SECRET');
  if (!secret) {
    console.error('[line-webhook] LINE_CHANNEL_SECRET 未設定');
    return new Response('Service unavailable', { status: 503 });
  }

  const body = await req.text();
  const signature = req.headers.get('x-line-signature') ?? '';
  if (!(await verifySignature(body, signature, secret))) {
    return new Response('Invalid signature', { status: 403 });
  }

  let events: LineEvent[];
  try {
    events = (JSON.parse(body) as { events?: LineEvent[] }).events ?? [];
  } catch {
    return new Response('Bad request', { status: 400 });
  }

  const users = loadUsers();
  EdgeRuntime.waitUntil(Promise.all(events.map((event) => handleEvent(event, users))));
  return new Response('ok');
});
