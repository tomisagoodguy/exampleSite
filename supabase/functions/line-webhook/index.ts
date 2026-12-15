/** 公帳的 LINE webhook：部署時要關 verify_jwt，LINE 不帶 JWT，這裡自己驗 x-line-signature */
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { METHOD_LABEL, parseText, todayInTaipei, type Draft, type Method } from './parse.ts';
import { FEEDBACK_OPTIONS, dailyMessage, feedbackAskMessage, foodMenu, goMenu, lightUpMessage, matchMessage, rainPlanMessage, rainStatusText, type FeedbackDueItem, type Message, type OutingStep } from './cards.ts';
import {
  FOOD,
  PRICE_TIER,
  computeMidpoint,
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
import { DETECTIVE_PERSON, ORIGIN, isWet, suggest, tomorrowDate, weekendDates } from './suggest.ts';
import { displayName } from './taste.ts';
import { DAILY_JOB, dailyRecipients, fetchSaved, newMatches, pushedToday, savedPicks } from './daily.ts';
import { checkRain, decodeSwap, fetchAreaForecast, needsPlanB, rainRecipients, swapToPlanB, type RainCheck } from './rain.ts';
import { PICK_USAGE, blindFoodAt, isPickStep, pickMessage, type PickStep } from './pick.ts';
import { accuracyReport } from './accuracy.ts';
import { isOutingStep, isWeeklyPicks, logOuting, outingMessage, weatherTag, weeklyMessage } from './outing.ts';
import { EVENT_REACT_RE, eventReply, isEventStep, reactToEvent, syncEvents, weeklyEventsMessage, type EventStep } from './events.ts';
import { transitReport } from './tdx.ts';
import { finishReminder, parseReminder, runReminder, sendMorning, type ReminderStep } from './remind.ts';
import { isWishStep, runWish, wishList, type WishReply, type WishStep } from './wish.ts';
import { reportJobRun, runFreshnessCheck, runHealthCheck } from './upkeep.ts';
import { lightUpView } from './lightup.ts';
import { listedNearText } from './foodlists.ts';
import { answerDuel, isDuelData, startDuel, tasteReport, type DetectiveReply } from './detective.ts';
import { planDay, planRoute } from './dayplan.ts';
import { dayPlanMessage, routeText } from './dayplan-cards.ts';
import { checkupReply } from './checkup.ts';
import { recallPlace, recallYearAgo } from './recall.ts';
import { travelNews } from './travelnews.ts';
import { extractLinks, type LinkCandidate } from './linkparse.ts';
import { isLinkPick, optionLabel, pickData, pickToCandidate, resolveLink, saveCandidate, withBadges, type Resolved } from './linkshare.ts';
import { nearbyText } from './nearby.ts';
import { nearbyFor } from './nearby-db.ts';
import { photoCheckin, photoHead, readExif } from './photo-checkin.ts';
import { GROUP_HELP, GROUP_ID_RE, GROUP_SILENT_TYPES, boundGroup, groupStatusText, setGroup } from './group.ts';
import { imageUrl, richMenuBody } from './richmenu.ts';

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

interface LineMessage {
  type: string;
  id: string;
  text?: string;
  title?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  contentProvider?: { type?: string };
  imageSet?: { id: string; index: number; total: number };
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
    | { type: 'location'; label: string }
    | { type: 'camera'; label: string }
    | { type: 'cameraRoll'; label: string };
}

/** 這則訊息從哪來：group 是兩人群組的 ID（私訊為 null）；群組裡只回確定有東西的，不打擾聊天 */
interface Ctx {
  group: string | null;
}

const DIRECT: Ctx = { group: null };

interface Category {
  key: string;
  label: string;
  emoji: string;
  hidden: boolean;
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
const WISH_LIST_BUTTON: QuickReplyItem = { type: 'action', action: { type: 'message', label: '📝 想做清單', text: '想做清單' } };

/** 每則回覆都附表單按鈕；Quick Reply 滿了就不加，選單優先。正在選分類或付款方式、卡片自己有按鈕時不加出遊的 */
function withEntryButtons(items: QuickReplyItem[], isCard: boolean): QuickReplyItem[] {
  if (items.length >= QUICK_REPLY_MAX) return items;
  const liffId = Deno.env.get('LINE_LIFF_ID');
  const form: QuickReplyItem[] = liffId
    ? [{ type: 'action', action: { type: 'uri', label: '📝 記一筆', uri: `https://liff.line.me/${liffId}` } }]
    : [];
  return [...items, ...form, ...(isCard || items.length > 1 ? [] : IDEA_BUTTONS)];
}

async function reply(replyToken: string, text: string, items?: QuickReplyItem[]): Promise<void> {
  await replyMessage(replyToken, { type: 'text', text }, items);
}

async function replyMessage(replyToken: string, message: Message, items?: QuickReplyItem[], before: Message[] = []): Promise<void> {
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

function button(label: string, data: Postback | ReminderStep | OutingStep | EventStep | WishStep): QuickReplyItem {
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

const cameraButton: QuickReplyItem = { type: 'action', action: { type: 'camera', label: '📷 拍一張' } };
const cameraRollButton: QuickReplyItem = { type: 'action', action: { type: 'cameraRoll', label: '🖼️ 從相簿選' } };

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
    db.from('dating_map_ledger_categories').select('key,label,emoji,hidden').order('sort_order')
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
        .select('kind,amount,method,checked,spent_on,category')
        .order('id')
        .range(from, from + PAGE - 1)
    );
    if (error) throw error;
    rows.push(...((data ?? []) as LedgerRow[]));
    if (!data || data.length < PAGE) return rows;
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
  await reply(replyToken, summary, [button('↩️ 復原', { s: 'undo', w: step.w, m: step.m })]);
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

/** 規則同 ledger.ts 的 potEffect：未核對的自己付不影響餘額；改規則要兩邊一起改 */
function potEffect(row: LedgerRow): number {
  if (row.kind !== 'expense') return row.amount;
  return row.method === 'own' && !row.checked ? 0 : -row.amount;
}

/** 本月總額與分類小計，金額大的在前 */
function monthSummary(rows: LedgerRow[], categories: Category[], today: string): string {
  const month = today.slice(0, 7);
  const spent = rows.filter((r) => r.kind === 'expense' && r.spent_on.startsWith(month));

  const byCategory = new Map<string, number>();
  for (const row of spent) {
    const key = row.category ?? 'other';
    byCategory.set(key, (byCategory.get(key) ?? 0) + row.amount);
  }

  const lines = [...byCategory.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([key, amount]) => {
      const category = categories.find((c) => c.key === key);
      return `${category ? `${category.emoji} ${category.label}` : key} ${money(amount)}`;
    });
  const total = spent.reduce((sum, r) => sum + r.amount, 0);
  return [`📅 ${Number(month.slice(5))} 月花了 ${money(total)}`, ...lines].join('\n');
}

async function replyBalance(db: SupabaseClient, replyToken: string, today: string): Promise<void> {
  const [rows, categories] = await Promise.all([fetchLedger(db), fetchCategories(db)]);
  const balance = rows.filter((r) => r.spent_on <= today).reduce((sum, r) => sum + potEffect(r), 0);
  await reply(replyToken, `🐷 公帳餘額 ${money(balance)}\n\n${monthSummary(rows, categories, today)}`);
}

async function replyMonth(db: SupabaseClient, replyToken: string, today: string): Promise<void> {
  const [rows, categories] = await Promise.all([fetchLedger(db), fetchCategories(db)]);
  await reply(replyToken, monthSummary(rows, categories, today));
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
  const recent = await getSavedLocation(db, actor);
  const at = recent ?? { lat: ORIGIN.lat, lng: ORIGIN.lng, label: '士林站' };
  const { text } = await listedNearText(db, at, recent ? (recent.label === '目前位置' ? '你' : recent.label) : '士林站');
  const hint = recent ? '' : '\n\n（沒有你的近期位置，先用士林站；分享位置後再打一次「附近名店」）';
  await reply(replyToken, text + hint, [locationButton('📍 分享目前位置'), messageButton('🍴 找吃的', '找吃的')]);
}

async function askFoodLocation(db: SupabaseClient, replyToken: string, actor: string): Promise<void> {
  const recent = await getSavedLocation(db, actor);
  const home = button('🏠 士林站附近', { ...foodNearHome('cafe', 1), s: 'eat' });
  const midBtn = messageButton('🤝 兩人中間', '約中間');
  const blindBtn = messageButton('🎲 隨便盲抽', '隨便吃');
  if (recent) {
    const keep = button(`📍 找${recent.label}`, { ...foodAt('cafe', [recent.lat, recent.lng], recent.label, 1), s: 'eat' });
    await reply(
      replyToken,
      `📍 要找哪裡附近的吃的？\n點下面分享目前位置，或繼續找${recent.label === '目前位置' ? '剛剛的位置' : `「${recent.label}」`}附近`,
      [locationButton('📍 更新目前位置'), keep, midBtn, blindBtn, home]
    );
    return;
  }
  await reply(replyToken, '📍 你現在在哪？\n點下面分享目前位置，我幫你找附近現在有開的店', [
    locationButton('📍 分享目前位置'),
    midBtn,
    blindBtn,
    home,
  ]);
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
  price?: PriceTier
): Promise<void> {
  const recent = await getSavedLocation(db, actor);
  if (recent) {
    const step = blindFoodAt([recent.lat, recent.lng], recent.label, { kind, price });
    const message = await outingMessage(db, step);
    await replyMessage(replyToken, message, [locationButton('📍 換個位置'), messageButton('🤝 找兩人中間', '中間隨便吃')]);
    return;
  }
  await setPendingFood(db, actor, { mode: 'rnd', kind, price });
  const desc = [price ? PRICE_TIER[price].short : '', kind ? FOOD[kind].label : ''].filter(Boolean).join(' ');
  const label = desc ? `「${desc}」` : '吃的';
  const homeBlind = blindFoodAt([ORIGIN.lat, ORIGIN.lng], '士林站', { kind, price, clr: 1 });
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
    const step = blindFoodAt([lat, lng], label, { kind: pending.kind, price: pending.price });
    await replyMessage(replyToken, await outingMessage(db, step), [
      locationButton('📍 換個位置'),
      messageButton('🤝 找兩人中間', '中間隨便吃'),
    ]);
    return;
  }
  if (pending?.mode === 'food' && pending.kind) {
    const message = await outingMessage(db, foodAt(pending.kind, [lat, lng], label, undefined, pending.price));
    await replyMessage(replyToken, message, [locationButton('📍 換個位置'), messageButton('🤝 找兩人中間', '約中間')]);
    return;
  }

  // 沒有待找的吃的：先回這附近有什麼（清單、名單美食、懶人包），再附原本的找吃的選單
  const near = await nearbyMessage(db, { lat, lng }, label);
  await replyMessage(
    replyToken,
    foodMenu({ p: [lat, lng], n: label }),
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

async function onImage(replyToken: string, actor: string, msg: LineMessage, ctx: Ctx): Promise<void> {
  // 一次傳多張只看第一張，避免連回好幾則
  if (msg.imageSet && msg.imageSet.index !== 1) return;
  const token = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN');
  const db = dbFor(actor);
  const head = token && (msg.contentProvider?.type ?? 'line') === 'line' ? await photoHead(msg.id, token) : null;
  const info = head ? readExif(head) : null;
  const res = await photoCheckin(db, passphrase(), actor, info, todayInTaipei());
  // 群組裡大家會傳一般照片，認不出地點就不出聲
  if (ctx.group && !res.found) return;
  await replyWish(replyToken, res.reply);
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

/** 雨天卡片的按鈕：rb:k 照原計畫、rb:s 換成 B 計畫（rain.ts swapToPlanB） */
async function onRainPostback(replyToken: string, actor: string, raw: string): Promise<void> {
  const keep = /^rb:k(?::(\d{1,3}))?$/.exec(raw);
  if (keep) {
    await reply(replyToken, `☀️ 好，照原計畫！${keep[1] ? `明天降雨 ${keep[1]}%，` : ''}記得帶傘，雨大就先躲進附近的店`);
    return;
  }
  const swap = decodeSwap(raw);
  if (!swap) return;
  try {
    await reply(replyToken, await swapToPlanB(dbFor(actor), passphrase(), swap, todayInTaipei()), [messageButton('🍴 找吃的', '找吃的')]);
  } catch (err) {
    console.error('[line-webhook] 換成 B 計畫失敗', err instanceof Error ? err.message : JSON.stringify(err));
    await reply(replyToken, '沒換成功，等一下再按一次，或到網頁行程手動調整');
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

/** 「點亮」：只讀資料算進度與下一塊拼圖；讀失敗回一句話，不讓 bot 沒反應 */
async function replyLightUp(db: SupabaseClient, replyToken: string, today: string): Promise<void> {
  try {
    await replyMessage(replyToken, lightUpMessage(await lightUpView(db, today)), [WISH_LIST_BUTTON]);
  } catch (err) {
    console.error('[line-webhook] 點亮台灣讀取失敗', err instanceof Error ? err.message : JSON.stringify(err));
    await reply(replyToken, '地圖暫時讀不到，等一下再傳一次「點亮」');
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
  if (await onLink(db, replyToken, actor, text, ctx)) return;
  const parsed = parseText(text, today);
  if (!parsed) return;
  // 群組裡不記帳，免得把聊天內容當成一筆
  if (ctx.group && GROUP_SILENT_TYPES.has(parsed.type)) return;

  if (parsed.type === 'outing') await replyMessage(replyToken, await outingMessage(db, parsed.step, actor), [WISH_LIST_BUTTON]);
  if (parsed.type === 'outing_menu') await replyMessage(replyToken, goMenu(), [WISH_LIST_BUTTON]);
  if (parsed.type === 'day_plan') await replyMessage(replyToken, dayPlanMessage(await planDay(db, parsed.req, actor)), [WISH_LIST_BUTTON]);
  if (parsed.type === 'route') await reply(replyToken, routeText(await planRoute(db, parsed.names, actor, today)), [WISH_LIST_BUTTON]);
  if (parsed.type === 'wish_list') await replyWish(replyToken, await wishList(db));
  if (parsed.type === 'light_up') await replyLightUp(db, replyToken, today);
  if (parsed.type === 'rain_check') await replyRainCheck(db, replyToken);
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
  if (parsed.type === 'events') {
    const res = await eventReply(db, parsed.step);
    await replyMessage(replyToken, res.message, res.buttons.map((b) => button(b.label, b.data)));
  }
  if (parsed.type === 'transit') await replyTransit(db, replyToken, actor);
  if (parsed.type === 'food_lists') await replyFoodLists(db, replyToken, actor);
  if (parsed.type === 'food_ask') await askFoodLocation(db, replyToken, actor);
  if (parsed.type === 'food_kind') await handleFoodKind(db, replyToken, actor, parsed.kind, parsed.price);
  if (parsed.type === 'food_blind') await handleBlindFood(db, replyToken, actor, parsed.kind, parsed.price);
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
  if (parsed.type === 'checkin_ask') {
    await reply(replyToken, '📷 傳一張在現場拍的照片，我幫你打卡（點亮台灣也會跟著亮）\n認不出地點時會列出附近或今天行程上的讓你選', [
      cameraButton,
      cameraRollButton,
      locationButton('📍 先分享位置'),
    ]);
  }
  if (parsed.type === 'link_help') {
    await reply(replyToken, '🔗 在 Google 地圖、IG 或部落格按「分享」→ 選 LINE → 傳給我，就會收進想做清單\n美食名單上的店會標出來，兩個人都可以傳');
  }
  if (parsed.type === 'group_bind' || parsed.type === 'group_unbind' || parsed.type === 'group_status') {
    await onGroupCommand(db, replyToken, actor, parsed.type, ctx);
  }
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
  if (isLinkPick(parsedData)) {
    const db = dbFor(actor);
    const [c] = await withBadges(db, [pickToCandidate(parsedData)]);
    const saved = await saveCandidate(db, passphrase(), actor, c, parsedData.u ?? null, 'LINE');
    await reply(replyToken, saved.text, [WISH_LIST_BUTTON]);
    return;
  }
  const data = parsedData as Postback | OutingStep | EventStep | WishStep | PickStep;
  if (isPickStep(data)) {
    await replyMessage(replyToken, pickMessage(data.o, data.x), [messageButton('🎲 附近隨便吃', '隨便吃')]);
    return;
  }
  if (isWishStep(data)) {
    await replyWish(replyToken, await runWish(dbFor(actor), passphrase(), actor, data, todayInTaipei()));
    return;
  }
  if (isEventStep(data)) {
    const res = await eventReply(dbFor(actor), data);
    await replyMessage(replyToken, res.message, res.buttons.map((b) => button(b.label, b.data)));
    return;
  }
  if (isOutingStep(data)) {
    const db = dbFor(actor);
    const isFood = data.s === 'eat' || data.s === 'food' || data.s === 'price' || data.s === 'blind';
    if (isFood && data.clr === 1) await setPendingFood(db, actor, null);
    const message = await outingMessage(db, data, actor);
    await replyMessage(replyToken, message, isFood ? [locationButton('📍 換個位置'), messageButton('🤝 找兩人中間', '約中間')] : [WISH_LIST_BUTTON]);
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
  // 多人聊天室（room）不支援，只認群組和私訊
  if (event.source?.type === 'room') return;
  const ctx: Ctx = { group: groupId };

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
    if (event.type === 'message' && event.message?.type === 'image') await onImage(replyToken, actor, event.message, ctx);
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
 * dryRun 不送出：請 LINE 檢查格式，並回報哪幾站沒開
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

  let body: { to?: unknown; text?: unknown; picks?: unknown; includeEvents?: unknown; dryRun?: unknown };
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
  const { picks, includeEvents } = body;
  if (picks !== undefined && !isWeeklyPicks(picks)) return jsonResponse({ error: 'invalid' }, 400);
  if (includeEvents !== undefined && typeof includeEvents !== 'boolean') return jsonResponse({ error: 'invalid' }, 400);
  let cards: Awaited<ReturnType<typeof weeklyMessage>> | null = null;
  let eventCards: Awaited<ReturnType<typeof weeklyEventsMessage>> = null;
  try {
    const pushDb = dbFor('推播');
    if (picks) cards = await weeklyMessage(pushDb, picks);
    if (includeEvents) eventCards = await weeklyEventsMessage(pushDb);
  } catch (err) {
    const detail = err instanceof Error ? err.message : JSON.stringify(err);
    console.error('[line-webhook] 推薦卡片失敗', detail);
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
async function handleWebMatch(req: Request): Promise<Response> {
  if (req.headers.get('origin') !== FORM_ORIGIN) return new Response('Forbidden', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: webCorsHeaders });
  if (req.method !== 'POST') return webResponse({ error: 'method' }, 405);
  if (!Deno.env.get('DATING_MAP_PASSPHRASE')) return webResponse({ error: 'unavailable' }, 503);
  if (!(await isSameSecret(req.headers.get('x-dating-map-pass') ?? '', passphrase()))) {
    return webResponse({ error: 'forbidden' }, 403);
  }
  const actor = decodeWho(req.headers.get('x-dating-map-who'));
  if (!actor || !Object.values(loadUsers()).includes(actor)) return webResponse({ error: 'who' }, 403);
  let body: { guide_id?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return webResponse({ error: 'invalid' }, 400);
  }
  const guideId = Number(body?.guide_id);
  if (!Number.isInteger(guideId) || guideId <= 0) return webResponse({ error: 'invalid' }, 400);
  await notifyMatches(dbFor(actor), actor, guideId);
  return webResponse({ ok: true });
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
  let body: { action?: unknown; url?: unknown; pick?: unknown };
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
 * 圖文選單：x-reminder-key 保護。預設只驗證（dryRun），body {"apply":true,"ref":"<commit>"} 才建立、上傳圖片、設成所有人的預設。
 * 圖片讀 repo 指定 commit 的 static/adventure-map/line/richmenu.png
 */
async function handleRichMenu(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'method' }, 405);
  const key = Deno.env.get('LINE_REMINDER_KEY');
  const token = Deno.env.get('LINE_CHANNEL_ACCESS_TOKEN');
  if (!key || !token) return jsonResponse({ error: 'unavailable' }, 503);
  if (!(await isSameSecret(req.headers.get('x-reminder-key') ?? '', key))) return jsonResponse({ error: 'forbidden' }, 403);
  let body: { apply?: unknown; ref?: unknown } = {};
  try {
    body = ((await req.json()) ?? {}) as typeof body;
  } catch {
    body = {};
  }
  const auth = { Authorization: `Bearer ${token}` };
  const menu = richMenuBody();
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
  if (body.apply !== true) return jsonResponse({ valid: true, imageBytes: png.length, src, areas: menu.areas.length });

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
  return jsonResponse({ ok: true, richMenuId });
}

Deno.serve(async (req) => {
  const { pathname } = new URL(req.url);
  if (pathname.endsWith('/liff')) return handleForm(req);
  if (pathname.endsWith('/web-match')) return handleWebMatch(req);
  if (pathname.endsWith('/link')) return handleWebLink(req);
  if (pathname.endsWith('/richmenu')) return handleRichMenu(req);
  if (pathname.endsWith('/push')) return handlePush(req);
  if (pathname.endsWith('/remind')) return handleRemind(req);
  if (pathname.endsWith('/events-sync')) return handleEventsSync(req);
  if (pathname.endsWith('/feedback-ask')) return handleFeedbackAsk(req);
  if (pathname.endsWith('/freshness')) return handleFreshness(req);
  if (pathname.endsWith('/health-check')) return handleHealthCheck(req);
  if (pathname.endsWith('/rain-check')) return handleRainCheck(req);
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
