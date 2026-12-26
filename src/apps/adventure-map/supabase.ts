import type { WebReply } from '../../../supabase/functions/line-webhook/webview';
import type { MealStop } from '../../../supabase/functions/line-webhook/mealstop';
import type { SavedRow } from '../../../supabase/functions/line-webhook/saved';
import { FEEDBACK_HISTORY_DAYS, FEEDBACK_LOG_COLUMNS, type FeedbackLogRow, type FeedbackRating } from '../../../supabase/functions/line-webhook/feedback-core';
// 只用到讀寫資料（PostgREST）和即時同步，不用整包 supabase-js（登入、檔案儲存、Edge Functions 都沒用到）
import { PostgrestClient } from '@supabase/postgrest-js';
import { RealtimeClient, type RealtimeChannel } from '@supabase/realtime-js';
import { BankBalance, BankTx, PersonalSpend, PlaceEntry, PlaceStatus, Region } from '../../shared/types';
import type { AchievementCategory, LedgerCategory } from './data';
import { readAllPages } from './paging';
import type { TasteBundle } from './pairtaste';
import type { PhotoRecord } from './photos';
import type { PhotoUploadItem } from './photo-upload';
import { normalizeContextRows, normalizeRows, type ContextRow } from '../../../supabase/functions/line-webhook/taste';
import { buildEventTaste, EMPTY_TASTE, type EventTaste } from '../../../supabase/functions/line-webhook/event-rank';
import { isNoped, type Reaction } from '../../../supabase/functions/line-webhook/reactions';
import {
  FEAST_AREA_FILTER,
  FEAST_LIST_COLUMNS,
  FEAST_REACTION_COLUMNS,
  FEAST_SHOP_COLUMNS,
  FEAST_TASTE_COLUMNS,
  type FeastLearned,
  type FeastListed,
  type FeastPick,
  type FeastReaction,
  type FeastReactionRow,
  type FeastShop,
  type FeastTasteRow,
  type SavedFeastDate,
} from '../../../supabase/functions/line-webhook/feast-rules';
import { PLAN_LOG_COLUMNS, type OfflineLogRow } from '../../../supabase/functions/line-webhook/offline-core';

const url = (window as any).DATING_MAP_SUPABASE_URL as string;
const key = (window as any).DATING_MAP_SUPABASE_KEY as string;

/** 讀取也要密碼：RLS 依 x-dating-map-pass header 判斷，登入前查詢一律拿到空結果 */
let readPassphrase: string | null = null;

export function setReadPassphrase(value: string | null) {
  readPassphrase = value;
}

/** header 只能放 ASCII，中文名字轉成 UTF-8 的 base64 */
function base64Utf8(s: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(s)));
}

/**
 * ⚡ 先顯示上次的資料：進站那一批讀取（GET /rest/v1/…）的回應在這支手機另存一份（IndexedDB），
 * 下次進站先用存的畫一次畫面，網路讀回來再重畫。
 * - 'read'：只從存的拿，沒存過就當讀取失敗（各處本來就會處理讀不到），不碰網路
 * - 'write'：照常讀網路，成功的回應順便存起來
 * 模式是整個模組共用的，所以 init 先把「讀存的」整批跑完，才開始「讀網路並存」，兩批不會交錯。
 * 密碼錯（clearStoredPassphrase）時整份清掉。
 */
type DataCacheMode = 'off' | 'read' | 'write';
type CachedResponse = { body: string; range: string | null };
const DATA_CACHE_DB = 'adv-data-cache';
const DATA_CACHE_STORE = 'resp';
/** localStorage 只記「有沒有存過」，讓 init 不用先打開 IndexedDB 才知道 */
const DATA_CACHE_FLAG = 'adv-data-cache-at';
const DATA_VERSION_KEY = 'adv-data-version';
const BOOTSTRAP_CACHE_KEY = 'rpc:dating_map_bootstrap';
let pendingDataVersion: string | null = null;

export function getDataVersion(): string | null {
  try {
    return localStorage.getItem(DATA_VERSION_KEY);
  } catch {
    return null;
  }
}
let dataCacheMode: DataCacheMode = 'off';
let dataCacheWritten: Set<string> | null = null;
let dataCachePending: Promise<unknown>[] = [];
let dataCacheDb: Promise<IDBDatabase> | null = null;

function openDataCache(): Promise<IDBDatabase> {
  if (!dataCacheDb) {
    dataCacheDb = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DATA_CACHE_DB, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(DATA_CACHE_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dataCacheDb.catch(() => {
      dataCacheDb = null;
    });
  }
  return dataCacheDb;
}

async function dataCacheGet(cacheKey: string): Promise<CachedResponse | undefined> {
  const db = await openDataCache();
  return new Promise((resolve, reject) => {
    const req = db.transaction(DATA_CACHE_STORE, 'readonly').objectStore(DATA_CACHE_STORE).get(cacheKey);
    req.onsuccess = () => resolve(req.result as CachedResponse | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function dataCacheTx(run: (store: IDBObjectStore) => void): Promise<void> {
  const db = await openDataCache();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(DATA_CACHE_STORE, 'readwrite');
    run(tx.objectStore(DATA_CACHE_STORE));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function hasDataCache(): boolean {
  try {
    return localStorage.getItem(DATA_CACHE_FLAG) != null && typeof indexedDB !== 'undefined';
  } catch {
    return false;
  }
}

/** 開始「讀存的」那一批（init 用，整批 await 完再呼叫 endDataCacheRead） */
export function beginDataCacheRead() {
  dataCacheMode = 'read';
}

export function endDataCacheRead() {
  dataCacheMode = 'off';
}

/** 開始「讀網路並存起來」那一批 */
export function beginDataCacheWrite() {
  dataCacheMode = 'write';
  dataCacheWritten = new Set();
  dataCachePending = [];
}

/**
 * 結束存資料。keep＝密碼第一次就驗過，這批是真的資料：等寫完，再刪掉這次沒讀到的舊項目
 * （查詢條件帶日期，換一天網址就不同）；不是就整份清掉
 */
export async function endDataCacheWrite(keep: boolean): Promise<void> {
  dataCacheMode = 'off';
  const written = dataCacheWritten;
  const pending = dataCachePending;
  const ver = pendingDataVersion;
  dataCacheWritten = null;
  dataCachePending = [];
  pendingDataVersion = null;
  await Promise.allSettled(pending);
  if (!keep || !written) {
    await clearDataCache();
    return;
  }
  // 這次一筆都沒存成（例如整批連不上）就留著上一份，不要清光
  if (!written.size) return;
  try {
    const db = await openDataCache();
    const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const req = db.transaction(DATA_CACHE_STORE, 'readonly').objectStore(DATA_CACHE_STORE).getAllKeys();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const stale = keys.filter((k) => !written.has(String(k)));
    if (stale.length) await dataCacheTx((store) => stale.forEach((k) => store.delete(k)));
    localStorage.setItem(DATA_CACHE_FLAG, new Date().toISOString());
    if (ver) localStorage.setItem(DATA_VERSION_KEY, ver);
  } catch (err) {
    console.warn('整理存在手機的資料失敗', err);
  }
}

/** 不存了，但也不動手機裡原本那份（例如連不上改開離線版，或遠端資料未變動時） */
export function abandonDataCacheWrite() {
  dataCacheMode = 'off';
  dataCacheWritten = null;
  dataCachePending = [];
  pendingDataVersion = null;
}

export async function clearDataCache(): Promise<void> {
  try {
    localStorage.removeItem(DATA_CACHE_FLAG);
    localStorage.removeItem(DATA_VERSION_KEY);
  } catch {
    // ignore
  }
  try {
    await dataCacheTx((store) => store.clear());
  } catch {
    // 沒開過或瀏覽器不給用就算了
  }
}

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

async function appFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (readPassphrase) headers.set('x-dating-map-pass', readPassphrase);
  // 公帳改帳紀錄由 trigger 從這個 header 記下是誰改的，不用每支 RPC 多帶參數
  const who = getStoredIdentity();
  if (who) headers.set('x-dating-map-who', base64Utf8(who));

  const mode = dataCacheMode;
  const reqUrl = requestUrl(input);
  const method = (init?.method ?? 'GET').toUpperCase();
  // 進站一次讀完的 RPC 雖然是 POST，但沒有參數、只讀，一樣存起來
  const isBootRpc = method === 'POST' && /\/rpc\/dating_map_bootstrap$/.test(reqUrl);
  const cacheable = mode !== 'off' && reqUrl.includes('/rest/v1/') && (method === 'GET' || isBootRpc);
  // 同一個網址 Accept／Prefer 不同時回傳格式不同（單筆、計數），一起當鍵；bootstrap 用固定鍵讓 if_changed 共用
  const cacheKey = cacheable ? (isBootRpc ? BOOTSTRAP_CACHE_KEY : `${headers.get('accept') ?? ''}|${headers.get('prefer') ?? ''}|${reqUrl}`) : '';

  if (cacheable && mode === 'read') {
    const hit = await dataCacheGet(cacheKey).catch(() => undefined);
    if (!hit) {
      // 名稱要是 AbortError：postgrest-js 對其他連線錯誤會隔 1、2、4 秒重試三次，存的沒有就該馬上當讀不到
      const miss = new Error('這筆資料手機裡沒有存');
      miss.name = 'AbortError';
      throw miss;
    }
    const resHeaders: Record<string, string> = { 'content-type': 'application/json; charset=utf-8' };
    if (hit.range) resHeaders['content-range'] = hit.range;
    return new Response(hit.body, { status: 200, headers: resHeaders });
  }

  const res = await fetch(input, { ...init, headers });
  const written = dataCacheWritten;
  if (cacheable && mode === 'write' && res.ok && written) {
    const range = res.headers.get('content-range');
    const job = res
      .clone()
      .text()
      .then((body) => {
        const value: CachedResponse = { body, range };
        return dataCacheTx((store) => store.put(value, cacheKey));
      })
      .then(() => written.add(cacheKey))
      .catch((err) => console.warn('存資料到手機失敗', err));
    dataCachePending.push(job);
  }
  return res;
}

const baseUrl = url.replace(/\/+$/, '');

/** 跟 supabase-js 送的一樣：apikey，加上沒登入時用公開金鑰當 Bearer */
function restFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (!headers.has('apikey')) headers.set('apikey', key);
  if (!headers.has('Authorization')) headers.set('Authorization', `Bearer ${key}`);
  return appFetch(input, { ...init, headers });
}

const rest = new PostgrestClient(`${baseUrl}/rest/v1`, { fetch: restFetch, schema: 'public' });

/** 📈 一筆速度紀錄（dating_map_log_vitals 的 p_rows 元素） */
export interface VitalRow {
  page_id: string;
  metric: string;
  value: number;
  rating: string | null;
  device: 'mobile' | 'desktop';
  conn: string | null;
  version: string | null;
  note: string | null;
}

/**
 * 離開頁面時送速度紀錄：要用 fetch keepalive（頁面關掉也送得出去），不能走 PostgrestClient。
 * 送不出去只記 console.warn、不重試，回傳有沒有送成。
 */
export async function sendVitals(rows: VitalRow[]): Promise<boolean> {
  if (!rows.length || !readPassphrase) return false;
  const headers: Record<string, string> = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
  };
  const who = getStoredIdentity();
  if (who) headers['x-dating-map-who'] = base64Utf8(who);
  try {
    const res = await fetch(`${baseUrl}/rest/v1/rpc/dating_map_log_vitals`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ p_passphrase: readPassphrase, p_rows: rows }),
      keepalive: true,
    });
    if (!res.ok) {
      console.warn('速度紀錄沒送成', res.status);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('速度紀錄沒送成', err);
    return false;
  }
}

/** 即時同步：設定同 supabase-js（params 帶 apikey、沒登入時 token 就是公開金鑰） */
const realtime = new RealtimeClient(`${baseUrl.replace(/^http/, 'ws')}/realtime/v1`, {
  params: { apikey: key },
  accessToken: async () => key,
});

/** 用法跟原本的 supabase-js client 一樣：supabase.from／rpc／channel／removeChannel */
export const supabase = Object.assign(rest, {
  channel: (name: string): RealtimeChannel => realtime.channel(name),
  removeChannel: (channel: RealtimeChannel) => realtime.removeChannel(channel),
});

/**
 * ⚡ 進站一次讀完：RPC dating_map_bootstrap（supabase/sql/dating_map_bootstrap.sql）把進站要的 19 個查詢包成一個請求。
 * 讀到就先放在這裡，各 fetch 函式開頭用 takePreloaded 拿走自己那份（拿一次就沒了，之後重讀照常查資料表）。
 * RPC 還沒建（PGRST202）就一天內不再試；讀不到時各 fetch 照原本一個一個讀。
 * SQL 裡每一段要跟下面對應 fetch 函式的欄位、排序、篩選一致，改一邊要兩邊一起改。
 */
type BootKey =
  | 'categories'
  | 'places'
  | 'events'
  | 'event_taste'
  | 'event_signals'
  | 'guides'
  | 'occasions'
  | 'settings_feast'
  | 'place_stories'
  | 'guide_stories'
  | 'achievements'
  | 'trips'
  | 'county_stamps'
  | 'ledger'
  | 'ledger_balances'
  | 'ledger_categories'
  | 'settings'
  | 'personal_spend'
  | 'bank_tx'
  | 'bank_balances';
const BOOTSTRAP_RPC = 'dating_map_bootstrap';
const BOOTSTRAP_IF_CHANGED_RPC = 'dating_map_bootstrap_if_changed';
const NO_BOOTSTRAP_KEY = 'adv-no-bootstrap';
let preloaded: Partial<Record<BootKey, unknown>> | null = null;

export async function preloadBootstrap(knownVersion?: string | null): Promise<'loaded' | 'unchanged' | 'none'> {
  preloaded = null;
  try {
    const skippedAt = Number(localStorage.getItem(NO_BOOTSTRAP_KEY) || 0);
    if (skippedAt && Date.now() - skippedAt < 24 * 60 * 60 * 1000) return 'none';
  } catch {
    // ignore
  }

  // ⚡ 網路模式優先走指紋比對 RPC：資料庫沒變動時只回傳 ~77 bytes，直接跳過 2 MB+ 下載與重畫
  if (dataCacheMode !== 'read') {
    const { data: vData, error: vErr } = await supabase.rpc(BOOTSTRAP_IF_CHANGED_RPC, {
      p_version: knownVersion ?? null,
    });
    if (!vErr && vData && typeof vData === 'object' && !Array.isArray(vData)) {
      const res = vData as { ok?: boolean; unchanged?: boolean; version?: string; data?: unknown };
      if (res.ok === false) return 'none';
      if (res.version) pendingDataVersion = res.version;
      if (res.unchanged) return 'unchanged';
      if (res.data && typeof res.data === 'object' && !Array.isArray(res.data)) {
        preloaded = res.data as Partial<Record<BootKey, unknown>>;
        const written = dataCacheWritten;
        if (dataCacheMode === 'write' && written) {
          const job = dataCacheTx((store) => store.put({ body: JSON.stringify(res.data), range: null } satisfies CachedResponse, BOOTSTRAP_CACHE_KEY))
            .then(() => written.add(BOOTSTRAP_CACHE_KEY))
            .catch((err) => console.warn('存 bootstrap 資料到手機失敗', err));
          dataCachePending.push(job);
        }
        return 'loaded';
      }
    }
  }

  const { data, error } = await supabase.rpc(BOOTSTRAP_RPC);
  if (error) {
    if (error.code === 'PGRST202') {
      try {
        localStorage.setItem(NO_BOOTSTRAP_KEY, String(Date.now()));
      } catch {
        // ignore
      }
    }
    return 'none';
  }
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    preloaded = data as Partial<Record<BootKey, unknown>>;
    return 'loaded';
  }
  return 'none';
}

/** 進站那批 fetch 都開始後就清掉，之後的重讀不會拿到舊的 */
export function clearPreloaded() {
  preloaded = null;
}

function takePreloaded(name: BootKey): unknown[] | undefined {
  if (!preloaded) return undefined;
  const value = preloaded[name];
  delete preloaded[name];
  return Array.isArray(value) ? value : undefined;
}

export async function verifyPassphrase(passphrase: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('dating_map_check_passphrase', { p_passphrase: passphrase });
  if (error) throw error;
  return data === true;
}

export const IDENTITIES = ['小黃', '阿康'] as const;
export type Identity = (typeof IDENTITIES)[number];

const PASSPHRASE_KEY = 'dating_map_passphrase';
const IDENTITY_KEY = 'dating_map_identity';

export function getStoredIdentity(): Identity | null {
  try {
    const v = localStorage.getItem(IDENTITY_KEY);
    return (IDENTITIES as readonly string[]).includes(v || '') ? (v as Identity) : null;
  } catch {
    return null;
  }
}

export function storeIdentity(value: Identity) {
  try {
    localStorage.setItem(IDENTITY_KEY, value);
  } catch {
    // ignore
  }
}

export function getStoredPassphrase(): string | null {
  try {
    return localStorage.getItem(PASSPHRASE_KEY);
  } catch {
    return null;
  }
}

export function storePassphrase(value: string) {
  try {
    localStorage.setItem(PASSPHRASE_KEY, value);
  } catch {
    // ignore
  }
}

export function clearStoredPassphrase() {
  try {
    localStorage.removeItem(PASSPHRASE_KEY);
  } catch {
    // ignore
  }
  // 密碼不對了，存在手機的資料也一起清掉，下次不會先顯示出來
  void clearDataCache();
  try {
    localStorage.removeItem(PHOTO_SESSION_KEY);
  } catch {
    // ignore
  }
}

// ─── 回憶照片：清單在 Supabase，圖檔由 Cloudflare Worker（workers/photo-store/）提供 ───

/** 看照片的通行碼；同一週內都一樣，存起來下次進站不用等就能顯示 */
const PHOTO_SESSION_KEY = 'adv-photo-session';
const photoApi = () => window.DATING_MAP_PHOTO_API || '';

export function storedPhotoToken(): string | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(PHOTO_SESSION_KEY) || 'null');
    if (!saved || typeof saved !== 'object' || !('token' in saved) || !('expiresAt' in saved)) return null;
    const { token, expiresAt } = saved;
    return typeof token === 'string' && typeof expiresAt === 'number' && expiresAt > Date.now() ? token : null;
  } catch {
    return null;
  }
}

/** 向 Worker 換通行碼；伺服器同時會在背景清掉垃圾桶裡滿 30 天的照片，所以每次進站都要呼叫 */
export async function fetchPhotoSession(passphrase: string): Promise<string> {
  const res = await fetch(`${photoApi()}/session`, {
    method: 'POST',
    headers: { 'x-dating-map-pass': passphrase },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`換照片通行碼失敗（${res.status}）`);
  const session = (await res.json()) as { token: string; expiresAt: number };
  try {
    localStorage.setItem(PHOTO_SESSION_KEY, JSON.stringify(session));
  } catch {
    // 存不了就每次重換
  }
  return session.token;
}

/** 上傳一張；失敗時丟出可直接顯示的中文。同一個 item.id 重送不會變成兩張 */
export async function uploadPhoto(
  passphrase: string,
  identity: Identity,
  target: { kind: PhotoRecord['target_kind']; id: number },
  item: PhotoUploadItem
): Promise<void> {
  const form = new FormData();
  form.set('id', item.id);
  form.set('full', item.full, 'full.jpg');
  form.set('thumb', item.thumb, 'thumb.jpg');
  form.set('targetKind', target.kind);
  form.set('targetId', String(target.id));
  form.set('caption', item.caption);
  form.set('width', String(item.width));
  form.set('height', String(item.height));
  if (item.takenAt) form.set('takenAt', item.takenAt);
  let res: Response;
  try {
    res = await fetch(`${photoApi()}/photos`, {
      method: 'POST',
      headers: { 'x-dating-map-pass': passphrase, 'x-dating-map-who': base64Utf8(identity) },
      body: form,
      signal: AbortSignal.timeout(90_000),
    });
  } catch (err) {
    console.error('照片上傳連線失敗', err);
    throw new Error('連線中斷，請再試一次');
  }
  if (res.ok) return;
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  throw new Error(body?.error || `上傳失敗（${res.status}），請再試一次`);
}

async function photoRpc(name: string, args: Record<string, unknown>): Promise<PhotoRecord> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as PhotoRecord;
}

export const setPhotoCaption = (passphrase: string, id: number, caption: string) =>
  photoRpc('dating_map_photo_caption', { p_passphrase: passphrase, p_id: id, p_caption: caption });

export const movePhoto = (passphrase: string, id: number, target: { kind: PhotoRecord['target_kind']; id: number }) =>
  photoRpc('dating_map_photo_move', { p_passphrase: passphrase, p_id: id, p_target_kind: target.kind, p_target_id: target.id });

/** 丟進垃圾桶，30 天內可用 restorePhoto 救回 */
export const trashPhoto = (passphrase: string, id: number) =>
  photoRpc('dating_map_photo_trash', { p_passphrase: passphrase, p_id: id });

export const restorePhoto = (passphrase: string, id: number) =>
  photoRpc('dating_map_photo_restore', { p_passphrase: passphrase, p_id: id });

/** 全部照片紀錄，含垃圾桶裡的 */
export function fetchPhotos(): Promise<PhotoRecord[]> {
  return readAllPages(async (afterId, limit) => {
    const { data, error } = await supabase
      .from('dating_map_photos')
      .select('*')
      .gt('id', afterId)
      .order('id', { ascending: true })
      .limit(limit);
    if (error) throw error;
    return (data || []) as PhotoRecord[];
  });
}

/**
 * 已超過 PostgREST 單次上限 1000 筆，不分頁會漏掉最新加入的地點。
 * 前兩頁同時讀（目前約 1400 筆，兩頁剛好讀完），省掉一輪等待；超過 2000 筆才一頁頁往下讀
 */
export async function fetchPlaces(): Promise<PlaceEntry[]> {
  const pre = takePreloaded('places');
  if (pre) return pre as PlaceEntry[];
  const PAGE = 1000;
  const page = async (from: number): Promise<PlaceEntry[]> => {
    const { data, error } = await supabase
      .from('dating_map_places')
      .select('*')
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);

    if (error) throw error;
    return (data || []) as PlaceEntry[];
  };

  const [first, second] = await Promise.all([page(0), page(PAGE)]);
  const rows: PlaceEntry[] = [...first];
  if (first.length < PAGE) return rows;
  rows.push(...second);
  for (let from = 2 * PAGE, last = second; last.length === PAGE; from += PAGE) {
    last = await page(from);
    rows.push(...last);
  }
  return rows;
}

/** 懶人包的一站；place_id 指向單一座標的地點，null 代表「約在捷運站」這類沒有固定地點的步驟 */
export interface GuideStop {
  id: number;
  seq: number;
  place_id: number | null;
  label: string;
  time_text: string | null;
  transit: string | null;
  tip: string | null;
  /** 這站必點／必做，只填來源有寫的 */
  must_try: string | null;
  /** 大約花費，文字（例如「湯屋約 400 元」） */
  cost: string | null;
}

/** 別人排好的行程懶人包（例如 Threads 上分享的約會路線） */
export interface Guide {
  id: number;
  title: string;
  summary: string | null;
  region: string | null;
  source: string | null;
  source_url: string | null;
  tags: string[];
  /** 適合的季節，空陣列代表全年皆宜 */
  seasons: Season[];
  /** 場景，可複選；空陣列代表都不算（例如農遊） */
  scenes: Scene[];
  duration: GuideDuration | null;
  /** 同一趟多日旅行的各天共用同一個 key，篩選時整趟一起出現 */
  trip_key: string | null;
  /** 從網頁提案的人；SQL 匯入的為 null */
  proposed_by: string | null;
  /** 寫入時間（ISO），用來標「🆕 新的」 */
  created_at: string;
  /** 適合的節慶，元素是 dating_map_occasions.key；空陣列代表沒有節慶限定 */
  occasions: string[];
  stops: GuideStop[];
}

/** 節慶時令表的一列：一個節慶的某一年；推薦期間＝start_date − lead_days 到 end_date */
export interface Occasion {
  key: string;
  label: string;
  emoji: string;
  kind: 'festival' | 'bloom';
  start_date: string;
  end_date: string;
  lead_days: number;
}

export async function fetchOccasions(): Promise<Occasion[]> {
  const pre = takePreloaded('occasions');
  if (pre) return pre as Occasion[];
  const { data, error } = await supabase
    .from('dating_map_occasions')
    .select('key,label,emoji,kind,start_date,end_date,lead_days')
    .order('start_date', { ascending: true });

  if (error) throw error;
  return (data || []) as Occasion[];
}

/** 🕵️ 偏好偵探：view dating_map_taste_person 的一列（某人 × 一個喜好 key） */
export interface TastePersonRow {
  key: string;
  kind: string;
  raw: number;
  weight: number;
  recent: number;
  evidence_n: number;
  /** 來源（vote／like／proposal／feedback／swap）→ [正向筆數, 負向筆數] */
  evidence: Record<string, [number, number]>;
  person_events: number;
  person_sources: Record<string, number>;
  confidence: number;
}

/** 一次讀完兩人的個人喜好與情境喜好（懶人包排序、長假規劃器、偵探卡共用）；個人喜好讀不到就丟錯（呼叫端當作沒有資料），情境讀不到只用整體 */
export async function fetchTasteBundle(): Promise<TasteBundle> {
  const { data, error } = await supabase
    .from('dating_map_taste_person')
    .select('person,key,kind,raw,weight,recent,evidence_n,evidence,person_events,person_sources,confidence');
  if (error) throw error;
  const byPerson = new Map<string, TastePersonRow[]>();
  for (const r of (data ?? []) as Record<string, unknown>[]) {
    const person = String(r.person ?? '');
    // normalizeRows 把 PostgREST 回的 numeric 字串轉成數字，不認得的 key 丟掉
    if (person) byPerson.set(person, [...(byPerson.get(person) ?? []), ...normalizeRows([r])]);
  }

  let ctx: ContextRow[] = [];
  try {
    const res = await supabase.from('dating_map_taste_context').select('person,dim,ctx,key,weight');
    if (res.error) console.warn('讀取情境喜好失敗', res.error.message);
    else ctx = normalizeContextRows(res.data);
  } catch (err) {
    console.warn('讀取情境喜好失敗', err);
  }
  // 兩人合計的喜好：個人線索不足時 LINE 用它排，網頁也一樣
  const group = new Map<string, number>();
  try {
    const res = await supabase.from('dating_map_taste').select('key,weight');
    if (res.error) console.warn('讀取喜好分數失敗', res.error.message);
    for (const r of (res.data ?? []) as { key: string; weight: number | string }[]) {
      const w = Number(r.weight);
      if (r.key && Number.isFinite(w)) group.set(r.key, w);
    }
  } catch (err) {
    console.warn('讀取喜好分數失敗', err);
  }
  return { byPerson, ctx, group, saved: await fetchSavedPlaceIds() };
}

/** 對得上自己 Google 收藏的鍵（跟 LINE 讀同一個 view）：place 是地點 id，feast 是吃大餐店鍵；讀不到回空陣列，排序照舊 */
async function savedRefs(kind: 'place' | 'feast'): Promise<string[]> {
  try {
    const res = await supabase.from('dating_map_saved_matches').select('ref').eq('kind', kind);
    if (res.error) {
      console.warn('讀取收藏比對失敗', res.error.message);
      return [];
    }
    return ((res.data ?? []) as { ref: string }[]).map((r) => String(r.ref));
  } catch (err) {
    console.warn('讀取收藏比對失敗', err);
    return [];
  }
}

/** 對得上收藏的地點 id */
export async function fetchSavedPlaceIds(): Promise<Set<number>> {
  return new Set((await savedRefs('place')).map(Number).filter(Number.isFinite));
}

/** 本月是否進入省錢模式（跟 LINE 同一支 RPC）；沒密語或讀不到時當非省錢 */
/** 懶人包的 ❤️ 喜歡／📌 收藏：跟 LINE 每日推薦的按鈕同一支 RPC（記在推薦紀錄，喜好學習與「你們都想去」都看這裡）；回懶人包標題 */
export async function reactGuide(passphrase: string, person: string, guideId: number, targetDate: string, reaction: 'like' | 'save'): Promise<string> {
  const { data, error } = await supabase.rpc('dating_map_outing_react', {
    p_passphrase: passphrase,
    p_person: person,
    p_guide_id: guideId,
    p_target_date: targetDate,
    p_reaction: reaction,
    p_log_id: null,
  });
  if (error) throw error;
  return String(data || '');
}

/** 👍 就去這條：跟 LINE 按鈕同一支 RPC，記成這天選了這條（喜好學習用，玩完隔週一會問回饋） */
export async function pickGuide(passphrase: string, person: string, guideId: number, targetDate: string): Promise<string> {
  const { data, error } = await supabase.rpc('dating_map_outing_pick', {
    p_passphrase: passphrase,
    p_person: person,
    p_guide_id: guideId,
    p_target_date: targetDate,
    p_log_id: null,
  });
  if (error) throw error;
  return String(data || '');
}

/** 📝 出遊回饋要用的出遊紀錄（最近 FEEDBACK_HISTORY_DAYS 天），欄位跟 LINE「回饋」讀的一樣 */
export async function fetchFeedbackLogs(today: string): Promise<FeedbackLogRow[]> {
  const from = new Date(`${today}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - FEEDBACK_HISTORY_DAYS);
  const { data, error } = await supabase
    .from('dating_map_outing_log')
    .select(FEEDBACK_LOG_COLUMNS)
    .gte('target_date', from.toISOString().slice(0, 10))
    .lte('target_date', today)
    .order('id')
    .limit(1000);
  if (error) throw error;
  return (data ?? []) as unknown as FeedbackLogRow[];
}

/** 回答出遊回饋：跟 LINE 週一推播的按鈕同一支 RPC，同一個週末同一條一起記；回懶人包標題 */
export async function answerFeedback(passphrase: string, logId: number, rating: FeedbackRating, person: string): Promise<string> {
  const { data, error } = await supabase.rpc('dating_map_outing_feedback', {
    p_passphrase: passphrase,
    p_log_id: logId,
    p_rating: rating,
    p_person: person,
  });
  if (error) throw error;
  return String(data || '');
}

/** 兩人收藏的懶人包（LINE「我的收藏」同一個 view）：懶人包 id → 收藏的人；讀不到回空 */
/** 兩人的收藏：byGuide 給卡片標誰收藏了；rows 新到舊（每人每條最近一次），給「📌 我的收藏」排序，跟 LINE fetchSaved 同一個 view */
export async function fetchSavedGuides(): Promise<{ byGuide: Map<number, Set<string>>; rows: SavedRow[] }> {
  const byGuide = new Map<number, Set<string>>();
  const rows: SavedRow[] = [];
  try {
    const { data, error } = await supabase
      .from('dating_map_outing_saved')
      .select('person,guide_id,saved_at')
      .order('saved_at', { ascending: false });
    if (error) throw error;
    for (const r of (data ?? []) as SavedRow[]) {
      const id = Number(r.guide_id);
      if (!Number.isFinite(id) || !r.person) continue;
      byGuide.set(id, (byGuide.get(id) ?? new Set()).add(r.person));
      rows.push(r);
    }
  } catch (err) {
    console.warn('讀取收藏失敗', err);
  }
  return { byGuide, rows };
}

/** 📴 離線版與旅途中首頁要看的那幾天的出遊紀錄；哪些算計畫由 offline-core.ts plannedLogs 判斷 */
export async function fetchOutingLogsRange(from: string, to: string): Promise<OfflineLogRow[]> {
  const { data, error } = await supabase
    .from('dating_map_outing_log')
    .select(PLAN_LOG_COLUMNS)
    .gte('target_date', from)
    .lte('target_date', to);
  if (error) throw error;
  return (data ?? []) as unknown as OfflineLogRow[];
}

/** LINE bot 的網址（舊專案）；網頁按完喜歡／收藏請它檢查「你們都想去」並推 LINE */
const LINE_WEBHOOK_URL = 'https://zvomerdcsxvuymnpuvxk.supabase.co/functions/v1/line-webhook';

/** 請 LINE bot 檢查兩人是不是都想去這條（第一次配對才推）；bot 還沒更新或失敗都只寫 console */
export async function notifyGuideMatch(passphrase: string, person: string, guideId: number): Promise<void> {
  try {
    const headers = new Headers({ 'Content-Type': 'application/json' });
    headers.set('x-dating-map-pass', passphrase);
    headers.set('x-dating-map-who', base64Utf8(person));
    const res = await fetch(`${LINE_WEBHOOK_URL}/web-match`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ guide_id: guideId }),
    });
    if (!res.ok) console.warn('通知「你們都想去」失敗', res.status);
  } catch (err) {
    console.warn('通知「你們都想去」失敗', err);
  }
}

/** 網頁「去哪吃」的一家店；欄位跟 LINE bot /web-food 回的一樣 */
export interface WebFoodItem {
  name: string;
  type: string | null;
  price: string | null;
  rating: number | null;
  reviews: number;
  km: number;
  hours: string;
  fit: 'open' | 'closing' | 'unknown' | 'no';
  badges: string[];
  saved: boolean;
  url: string;
}

export interface WebFoodReply {
  when: string;
  meal: string | null;
  label: string;
  /** 專家推薦（六份一起）沒有單一整理頁，url 是 null */
  list: { key: string; label: string; url: string | null } | null;
  items: WebFoodItem[];
  /** 附近 1 公里內、上面沒列到的專家名單店；舊版 LINE bot 沒有這個欄位 */
  nearListed?: { name: string; badge: string; km: number; hours: string | null; url: string }[];
  next: number;
  total: number;
  notice: string | null;
}

export interface WebFoodQuery {
  lat: number;
  lng: number;
  label: string;
  kind?: string;
  meal?: string;
  list?: string;
  price?: string;
  offset?: number;
}

/**
 * 請 LINE bot 用同一套找店邏輯（營業時間、早午晚餐、米其林等名單）找附近的店。
 * 密碼錯誤丟「密碼錯誤」讓 withPassphrase 重問；其他失敗回 { failure }
 */
export async function findWebFood(
  passphrase: string,
  person: string,
  query: WebFoodQuery
): Promise<WebFoodReply | { failure: string }> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  headers.set('x-dating-map-pass', passphrase);
  headers.set('x-dating-map-who', base64Utf8(person));
  let res: Response;
  try {
    res = await fetch(`${LINE_WEBHOOK_URL}/web-food`, { method: 'POST', headers, body: JSON.stringify(query) });
  } catch {
    return { failure: '連不到找店服務，晚點再試' };
  }
  if (res.status === 403) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (body?.error === 'forbidden') throw new Error('密碼錯誤');
    return { failure: '這個身分還不能用找吃的' };
  }
  const body = (await res.json().catch(() => null)) as WebFoodReply | { failure?: string; error?: string } | null;
  if (!body) return { failure: '暫時找不到，晚點再試' };
  if ('failure' in body && body.failure) return { failure: body.failure };
  if ('items' in body) return body;
  return { failure: '暫時找不到，晚點再試' };
}

/** LINE bot「轉傳就收藏」的候選（pick 原樣送回 save） */
export interface WebLinkPick {
  s: 'lk';
  n: string;
  p: [number, number];
  a?: string;
  c: string;
  u?: string;
}

export interface WebLinkOption {
  label: string;
  address: string | null;
  badges: string[];
  pick: WebLinkPick;
}

export interface WebLinkResolved {
  title: string | null;
  failure: string | null;
  url: string;
  sure: WebLinkPick | null;
  options: WebLinkOption[];
}

/** 📋 貼文字拆出來的名稱；existing 是網站上已經有的同名地點 */
export interface WebPasteItem {
  name: string;
  existing: { id: number; name: string; status: string } | null;
}

/** 🔗 貼連結收藏：請 LINE bot 用同一套解析（resolve）與存法（save）；失敗丟錯 */
export async function webLink(passphrase: string, person: string, body: { action: 'resolve'; url: string }): Promise<WebLinkResolved>;
export async function webLink(passphrase: string, person: string, body: { action: 'save'; pick: WebLinkPick }): Promise<{ text: string; placeId: number | null; created: boolean }>;
export async function webLink(passphrase: string, person: string, body: { action: 'paste'; text: string }): Promise<{ items: WebPasteItem[] }>;
export async function webLink(passphrase: string, person: string, body: { action: 'paste-save'; names: string[] }): Promise<{ text: string; lines: string[]; saved: number; nameOnly: number }>;
export async function webLink(passphrase: string, person: string, body: unknown): Promise<any> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  headers.set('x-dating-map-pass', passphrase);
  headers.set('x-dating-map-who', base64Utf8(person));
  const res = await fetch(`${LINE_WEBHOOK_URL}/link`, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`link ${res.status}`);
  return res.json();
}

type Box = { south: number; north: number; west: number; east: number };

/** 📍 附近有什麼要的三份資料（名單美食、地點、經過的懶人包），欄位同 LINE 的 nearby-db.ts */
export async function fetchNearbyData(foodBox: Box, placeBox: Box): Promise<{ listed: unknown[]; places: unknown[]; guides: unknown[] }> {
  const [listedRes, placesRes] = await Promise.all([
    supabase
      .from('dating_map_food_list_spots')
      .select('name,lat,lng,address,area,badges,dishes,rank,food_kinds')
      .not('lat', 'is', null)
      .gte('lat', foodBox.south).lte('lat', foodBox.north)
      .gte('lng', foodBox.west).lte('lng', foodBox.east)
      .order('rank', { ascending: false })
      .limit(300),
    supabase
      .from('dating_map_places')
      .select('id,name,category,lat,lng,status,address,liked_by,reactions')
      .gte('lat', placeBox.south).lte('lat', placeBox.north)
      .gte('lng', placeBox.west).lte('lng', placeBox.east)
      .limit(800),
  ]);
  if (placesRes.error) throw placesRes.error;
  const listed = ((listedRes.data ?? []) as { badges: string[] | null }[]).map((r) => ({ ...r, badges: r.badges ?? [] }));
  // 有人按 👎 的不推（跟 LINE nearby-db.ts 一樣）
  const places = ((placesRes.data ?? []) as { id: number; lat: number | null; lng: number | null; reactions?: unknown }[]).filter((p) => !isNoped(p));
  const byId = new Map(places.map((p) => [p.id, p]));
  const guides = new Map<number, { id: number; title: string; duration: string; stops: { lat: number | null; lng: number | null }[] }>();
  if (places.length) {
    const { data } = await supabase
      .from('dating_map_guide_stops')
      .select('guide_id,place_id,guide:dating_map_guides(id,title,duration)')
      .in('place_id', places.map((p) => p.id).slice(0, 300));
    for (const row of (data ?? []) as unknown as { place_id: number; guide: { id: number; title: string; duration: string } | null }[]) {
      const p = byId.get(row.place_id);
      if (!row.guide || !p) continue;
      const g = guides.get(row.guide.id) ?? { ...row.guide, stops: [] };
      g.stops.push({ lat: p.lat, lng: p.lng });
      guides.set(g.id, g);
    }
  }
  return { listed, places, guides: [...guides.values()] };
}

/** 網頁「🤖 小幫手」能問的：跟 LINE 同名指令同一支函式、同一段文字（line-webhook /web-text） */
export type WebTextRequest =
  | { kind: 'travel_news' | 'accuracy' | 'year_ago' }
  | { kind: 'recall'; q: string }
  | { kind: 'checkup'; date?: string | null }
  | { kind: 'food_lists'; lat?: number; lng?: number };

/** 問 LINE bot 拿那段文字；密碼錯丟「密碼錯誤」讓 withPassphrase 重問，其他失敗丟錯 */
export async function fetchWebText(passphrase: string, person: string, req: WebTextRequest): Promise<string> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  headers.set('x-dating-map-pass', passphrase);
  headers.set('x-dating-map-who', base64Utf8(person));
  const res = await fetch(`${LINE_WEBHOOK_URL}/web-text`, { method: 'POST', headers, body: JSON.stringify(req) });
  const data = (await res.json().catch(() => ({}))) as { text?: unknown; error?: unknown };
  // 只有密碼不對才回 { error: 'forbidden' }；網站來源不對是純文字 Forbidden，不要清掉密碼
  if (res.status === 403 && data.error === 'forbidden') throw new Error('密碼錯誤');
  if (!res.ok) throw new Error(`小幫手讀取失敗（${res.status}）`);
  return typeof data.text === 'string' ? data.text : '';
}

/** 網頁小幫手問 LINE bot：text 等於在 LINE 打這句、data 等於按卡片按鈕；lat/lng 是網頁定位 */
export type WebAskRequest = ({ text: string } | { data: string }) & { lat?: number; lng?: number };
export type { WebButton, WebReply } from '../../../supabase/functions/line-webhook/webview';

async function postLine(path: string, passphrase: string, person: string, body: unknown): Promise<Record<string, unknown>> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  headers.set('x-dating-map-pass', passphrase);
  headers.set('x-dating-map-who', base64Utf8(person));
  const res = await fetch(`${LINE_WEBHOOK_URL}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 403 && data.error === 'forbidden') throw new Error('密碼錯誤');
  if (!res.ok) throw new Error(`小幫手讀取失敗（${res.status}）`);
  return data;
}

/** 跑 LINE 同一支指令，回 LINE 會回的那幾則（轉成文字＋按鈕） */
export async function askWeb(passphrase: string, person: string, req: WebAskRequest): Promise<WebReply[]> {
  const data = await postLine('/web-ask', passphrase, person, req);
  return Array.isArray(data.replies) ? (data.replies as WebReply[]) : [];
}

/** 懶人包的 🍴 吃飯站：跟 LINE 推薦卡同一套挑法（只用快取的營業時間，不查 Google） */
export async function fetchGuideMeals(passphrase: string, person: string, guideId: number): Promise<MealStop[]> {
  const data = await postLine('/web-meal', passphrase, person, { guide: guideId });
  return Array.isArray(data.meals) ? (data.meals as MealStop[]) : [];
}

/** 氣象署特報（大雨、豪雨、颱風），順序同 spots；查不到回 null */
export async function fetchWeatherAlerts(
  passphrase: string,
  person: string,
  spots: { date: string; area: string | null }[]
): Promise<string[][] | null> {
  try {
    const data = await postLine('/web-weather', passphrase, person, { spots });
    return Array.isArray(data.alerts) ? (data.alerts as string[][]) : null;
  } catch (err) {
    console.warn('讀取氣象署特報失敗', err);
    return null;
  }
}

export async function fetchThrifty(passphrase: string | null, today: string): Promise<boolean> {
  if (!passphrase) return false;
  try {
    const { data, error } = await supabase.rpc('dating_map_budget_status', { p_passphrase: passphrase, p_today: today });
    if (error) {
      console.warn('讀取預算狀態失敗', error.message);
      return false;
    }
    const row = (Array.isArray(data) ? data[0] : data) as { thrifty?: boolean } | null | undefined;
    return row?.thrifty === true;
  } catch (err) {
    console.warn('讀取預算狀態失敗', err);
    return false;
  }
}

/** 整組換掉一條懶人包的節慶標記；不在節慶表裡的 key 由 RPC 拒絕 */
export async function setGuideOccasions(passphrase: string, id: number, occasions: string[]): Promise<void> {
  const { error } = await supabase.rpc('dating_map_set_guide_occasions', {
    p_passphrase: passphrase,
    p_id: id,
    p_occasions: occasions,
  });

  if (error) throw error;
}

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Scene = 'mountain' | 'sea' | 'city';
export type GuideDuration = 'half' | 'day' | 'multi';

export async function fetchGuides(): Promise<Guide[]> {
  let rows = takePreloaded('guides');
  if (!rows) {
    const { data, error } = await supabase
      .from('dating_map_guides')
      .select('*, stops:dating_map_guide_stops(*)')
      .order('sort_order', { ascending: true });

    if (error) throw error;
    rows = data || [];
  }
  return (rows as Guide[]).map((g) => ({
    ...g,
    seasons: g.seasons || [],
    scenes: g.scenes || [],
    occasions: g.occasions || [],
    stops: [...(g.stops || [])].sort((a, b) => a.seq - b.seq),
  }));
}

/** 📖 景點故事的出處：資料庫保證至少一筆、url 是 https */
export interface StorySource {
  title: string;
  url: string;
}

/** 一個地點的背景故事，所有懶人包共用（change: guide-stories） */
export interface PlaceStory {
  place_id: number;
  teaser: string;
  story: string;
  fun_fact: string | null;
  sources: StorySource[];
}

/** 一條懶人包的故事開場（選填） */
export interface GuideStory {
  guide_id: number;
  intro: string;
  sources: StorySource[];
}

/** 讀全部景點故事；表還沒建時丟錯，由呼叫端當作沒有故事 */
export async function fetchStories(): Promise<{ places: PlaceStory[]; guides: GuideStory[] }> {
  const prePlaces = takePreloaded('place_stories');
  const preGuides = takePreloaded('guide_stories');
  if (prePlaces) return { places: prePlaces as PlaceStory[], guides: (preGuides ?? []) as GuideStory[] };
  const [places, guides] = await Promise.all([
    supabase.from('dating_map_place_stories').select('place_id,teaser,story,fun_fact,sources'),
    supabase.from('dating_map_guide_stories').select('guide_id,intro,sources'),
  ]);
  if (places.error) throw places.error;
  return {
    places: (places.data || []) as PlaceStory[],
    // 開場表讀不到只少開場
    guides: guides.error ? [] : ((guides.data || []) as GuideStory[]),
  };
}

export type GuideStopInput = Omit<GuideStop, 'id' | 'seq'>;

export interface GuideInput {
  title: string;
  summary: string;
  region: string;
  source: string;
  source_url: string;
  seasons: Season[];
  scenes: Scene[];
  duration: GuideDuration;
  /** 依陣列順序存成 seq 1, 2, 3… */
  stops: GuideStopInput[];
  /** 節慶標記；不走 dating_map_save_guide，存檔後另外呼叫 setGuideOccasions */
  occasions: string[];
}

/** 新增（id 為 null）或修改懶人包；各站整組換掉 */
export async function saveGuide(passphrase: string, id: number | null, input: GuideInput, proposedBy: string | null): Promise<number> {
  const { data, error } = await supabase.rpc('dating_map_save_guide', {
    p_passphrase: passphrase,
    p_id: id,
    p_title: input.title,
    p_summary: input.summary,
    p_region: input.region,
    p_source: input.source,
    p_source_url: input.source_url,
    p_seasons: input.seasons,
    p_scenes: input.scenes,
    p_duration: input.duration,
    p_proposed_by: proposedBy,
    p_stops: input.stops,
  });

  if (error) throw error;
  return Number(data ?? id);
}

/** 刪除懶人包；各站跟著刪，地點本身不動 */
export async function deleteGuide(passphrase: string, id: number): Promise<void> {
  const { error } = await supabase.rpc('dating_map_delete_guide', {
    p_passphrase: passphrase,
    p_id: id,
  });

  if (error) throw error;
}

/** 📤 開（或拿回原本的）這條懶人包的分享 token；朋友用 /adventure-map/share/?t=<token> 看，不用密碼（change: guide-share） */
export async function shareGuideLink(passphrase: string, id: number, by: string | null): Promise<string> {
  const { data, error } = await supabase.rpc('dating_map_share_guide', {
    p_passphrase: passphrase,
    p_guide_id: id,
    p_by: by,
  });

  if (error) throw error;
  return String(data ?? '');
}

/** 🔒 關掉分享連結，舊網址立刻打不開；回傳原本有沒有開 */
export async function unshareGuideLink(passphrase: string, id: number): Promise<boolean> {
  const { data, error } = await supabase.rpc('dating_map_unshare_guide', {
    p_passphrase: passphrase,
    p_guide_id: id,
  });

  if (error) throw error;
  return data === true;
}

/** 旅行成就；done_date 是手動解鎖，連結地點有任一 status='done' 也算解鎖（前端判斷） */
export interface Achievement {
  id: number;
  category: AchievementCategory;
  title: string;
  emoji: string | null;
  description: string | null;
  difficulty: number;
  when_text: string | null;
  sort_order: number;
  done_date: string | null;
  done_by: string | null;
  /** 舊的單一心得；有記 done_by 的已搬進 notes */
  done_note: string | null;
  /** 兩人各自的心得：{ 阿康: '…', 小黃: '…' }；SQL 還沒跑時沒有這欄 */
  notes?: Record<string, string> | null;
  place_ids: number[];
}

export async function fetchAchievements(): Promise<Achievement[]> {
  let rows = takePreloaded('achievements');
  if (!rows) {
    const { data, error } = await supabase
      .from('dating_map_achievements')
      .select('*, links:dating_map_achievement_places(place_id)')
      .order('sort_order', { ascending: true });

    if (error) throw error;
    rows = data || [];
  }
  return ((rows) as (Omit<Achievement, 'place_ids'> & { links: { place_id: number }[] | null })[]).map(
    ({ links, ...a }) => ({ ...a, place_ids: (links || []).map((l) => l.place_id) })
  );
}

/** 「✈️ 旅行」分頁的旅行介紹頁；卡片只讀摘要欄位，完整 HTML 由 /adventure-map/<slug>/ 的載入頁另外讀 */
export interface Trip {
  slug: string;
  title: string;
  summary: string | null;
  date_text: string | null;
  emoji: string | null;
  tags: string[];
  /** 旅行地圖顯示 area 以此開頭的地點（例如「台南市」）；null 就不顯示地圖按鈕 */
  area_prefix: string | null;
  /** 介紹頁 html 寫好了沒；網頁新增的旅行只有卡片，介紹頁之後用 SQL 補 */
  has_html: boolean;
  /** 從網頁新增的人；SQL 匯入的為 null */
  proposed_by: string | null;
}

export async function fetchTrips(): Promise<Trip[]> {
  let rows = takePreloaded('trips');
  if (!rows) {
    const { data, error } = await supabase
      .from('dating_map_docs')
      .select('slug, title, summary, date_text, emoji, tags, area_prefix, has_html, proposed_by')
      .order('sort_order', { ascending: true, nullsFirst: false });

    if (error) throw error;
    rows = data || [];
  }
  return (rows as Trip[]).map((t) => ({ ...t, tags: t.tags || [] }));
}

/** 🏮 點亮台灣的手動章（dating_map_county_stamps）；county 是縣市全名或離島徽章名（小琉球、綠島、蘭嶼） */
export interface CountyStamp {
  county: string;
  stamped_on: string;
  note: string | null;
  stamped_by: string | null;
}

/** 表還沒建（SQL 未套用）或讀取失敗都當成沒有手動章，點亮台灣照樣用其他證據計算 */
export async function fetchCountyStamps(): Promise<CountyStamp[]> {
  const pre = takePreloaded('county_stamps');
  if (pre) return pre as CountyStamp[];
  const { data, error } = await supabase
    .from('dating_map_county_stamps')
    .select('county, stamped_on, note, stamped_by')
    .order('stamped_on', { ascending: true });

  if (error) {
    console.warn('讀不到手動章，先當作沒有', error.message);
    return [];
  }
  return (data || []) as CountyStamp[];
}

/** 蓋章（同縣市再蓋一次＝改日期與備註）；蓋章的人由 x-dating-map-who header 記錄 */
export async function stampCounty(passphrase: string, county: string, stampedOn: string, note: string): Promise<void> {
  const { error } = await supabase.rpc('dating_map_stamp_county', {
    p_passphrase: passphrase,
    p_county: county,
    p_stamped_on: stampedOn,
    p_note: note || null,
  });

  if (error) throw error;
}

export async function unstampCounty(passphrase: string, county: string): Promise<void> {
  const { error } = await supabase.rpc('dating_map_unstamp_county', {
    p_passphrase: passphrase,
    p_county: county,
  });

  if (error) throw error;
}

export interface TripInput {
  title: string;
  date_text: string;
  summary: string;
  emoji: string;
  tags: string[];
  area_prefix: string;
}

/** 新增（slug 為 null，由資料庫產生）或修改旅行卡片；介紹頁 html 不經過這裡 */
export async function saveTrip(passphrase: string, slug: string | null, input: TripInput, proposedBy: string | null): Promise<string> {
  const { data, error } = await supabase.rpc('dating_map_save_doc', {
    p_passphrase: passphrase,
    p_slug: slug,
    p_title: input.title,
    p_summary: input.summary,
    p_date_text: input.date_text,
    p_emoji: input.emoji,
    p_tags: input.tags,
    p_area_prefix: input.area_prefix,
    p_proposed_by: proposedBy,
  });

  if (error) throw error;
  return data as string;
}

/** 刪除旅行；已寫好介紹頁的資料庫會拒絕（html 沒有歷史版本） */
export async function deleteTrip(passphrase: string, slug: string): Promise<void> {
  const { error } = await supabase.rpc('dating_map_delete_doc', {
    p_passphrase: passphrase,
    p_slug: slug,
  });

  if (error) throw error;
}

export async function setAchievement(
  passphrase: string,
  id: number,
  done: { date: string; by?: string; note?: string } | null
): Promise<Achievement> {
  const { data, error } = await supabase.rpc('dating_map_set_achievement', {
    p_passphrase: passphrase,
    p_id: id,
    p_done: done !== null,
    p_done_date: done?.date ?? null,
    p_done_by: done?.by ?? null,
    p_note: done?.note ?? null,
  });

  if (error) throw error;
  return data as Achievement;
}

/** 寫／改自己那份心得；空字串＝刪掉 */
export async function setAchievementNote(passphrase: string, id: number, identity: string, note: string): Promise<Achievement> {
  const { data, error } = await supabase.rpc('dating_map_set_achievement_note', {
    p_passphrase: passphrase,
    p_id: id,
    p_identity: identity,
    p_note: note,
  });

  if (error) throw error;
  return data as Achievement;
}

export interface AchievementInput {
  category: AchievementCategory;
  title: string;
  emoji: string;
  description: string;
  difficulty: number;
  when_text: string;
  place_ids: number[];
}

/** 新增（id 為 null）或修改成就；連結地點整組換成 place_ids */
export async function saveAchievement(passphrase: string, id: number | null, input: AchievementInput): Promise<void> {
  const { error } = await supabase.rpc('dating_map_save_achievement', {
    p_passphrase: passphrase,
    p_id: id,
    p_category: input.category,
    p_title: input.title,
    p_emoji: input.emoji,
    p_description: input.description,
    p_difficulty: input.difficulty,
    p_when_text: input.when_text,
    p_place_ids: input.place_ids,
  });

  if (error) throw error;
}

/** 刪除成就；連結會跟著刪，地點本身不動 */
export async function deleteAchievement(passphrase: string, id: number): Promise<void> {
  const { error } = await supabase.rpc('dating_map_delete_achievement', {
    p_passphrase: passphrase,
    p_id: id,
  });

  if (error) throw error;
}

export interface ProposePayload {
  passphrase: string;
  name: string;
  category: string;
  note?: string;
  proposed_by?: string;
  lat?: number;
  lng?: number;
  address?: string;
  mrt_station?: string;
  status?: PlaceStatus;
}

export async function proposePlace(payload: ProposePayload): Promise<PlaceEntry> {
  const { data, error } = await supabase.rpc('dating_map_propose', {
    p_passphrase: payload.passphrase,
    p_name: payload.name,
    p_category: payload.category,
    p_note: payload.note ?? null,
    p_proposed_by: payload.proposed_by ?? null,
    p_lat: payload.lat ?? null,
    p_lng: payload.lng ?? null,
    p_address: payload.address ?? null,
    p_mrt_station: payload.mrt_station ?? null,
    p_status: payload.status ?? 'proposed',
  });

  if (error) throw error;
  return data as PlaceEntry;
}

export async function toggleLike(passphrase: string, id: number, identity: Identity): Promise<PlaceEntry> {
  const { data, error } = await supabase.rpc('dating_map_toggle_like', {
    p_passphrase: passphrase,
    p_id: id,
    p_identity: identity,
  });

  if (error) throw error;
  return data as PlaceEntry;
}

/** 「仍在營業」：清掉歇業／展期標記並記下查過時間（p_checked 用預設 now()），每週檢查 90 天內不再查這家 */
export async function clearStale(passphrase: string, id: number): Promise<PlaceEntry> {
  const { data, error } = await supabase.rpc('dating_map_set_stale', {
    p_passphrase: passphrase,
    p_id: id,
    p_reason: null,
  });

  if (error) throw error;
  return data as PlaceEntry;
}

/** 投表情（🔥 超想去／💸 太貴／👎 不要）；同一種再按一次＝取消。跟 LINE「超想去 XX」同一支 RPC */
export async function setReaction(passphrase: string, id: number, identity: Identity, reaction: Reaction): Promise<PlaceEntry> {
  const { data, error } = await supabase.rpc('dating_map_set_reaction', {
    p_passphrase: passphrase,
    p_id: id,
    p_identity: identity,
    p_reaction: reaction,
  });

  if (error) throw error;
  return data as PlaceEntry;
}

export interface UpdatePayload {
  passphrase: string;
  id: number;
  status?: PlaceStatus;
  lat?: number;
  lng?: number;
  address?: string;
  mrt_station?: string;
  note?: string;
  visit_date?: string;
  name?: string;
  category?: string;
  sort_order?: number;
  proposed_by?: string;
}

export async function updatePlace(payload: UpdatePayload): Promise<PlaceEntry> {
  const { data, error } = await supabase.rpc('dating_map_update', {
    p_passphrase: payload.passphrase,
    p_id: payload.id,
    p_status: payload.status ?? null,
    p_lat: payload.lat ?? null,
    p_lng: payload.lng ?? null,
    p_address: payload.address ?? null,
    p_mrt_station: payload.mrt_station ?? null,
    p_note: payload.note ?? null,
    p_visit_date: payload.visit_date ?? null,
    p_name: payload.name ?? null,
    p_category: payload.category ?? null,
    p_sort_order: payload.sort_order ?? null,
    p_proposed_by: payload.proposed_by ?? null,
  });

  if (error) throw error;
  return data as PlaceEntry;
}

/** 一次把多筆提案／定案退回願望清單（清掉日期與排序），已去過的不動；回傳實際退回筆數 */
export async function resetToIdea(passphrase: string, ids: number[]): Promise<number> {
  const { data, error } = await supabase.rpc('dating_map_reset_to_idea', {
    p_passphrase: passphrase,
    p_ids: ids,
  });

  if (error) throw error;
  return data as number;
}

/** 地區／雨天可去另走一支 RPC，避免改 dating_map_update 的參數簽章 */
export async function setPlaceAttrs(
  passphrase: string,
  id: number,
  attrs: { region?: Region; is_indoor?: boolean }
): Promise<PlaceEntry> {
  const { data, error } = await supabase.rpc('dating_map_set_attrs', {
    p_passphrase: passphrase,
    p_id: id,
    p_region: attrs.region ?? null,
    p_is_indoor: attrs.is_indoor ?? null,
  });

  if (error) throw error;
  return data as PlaceEntry;
}

/** 縣市＋鄉鎮區；座標變動時 trigger 會先清空，再由前端反查後寫回 */
export async function setPlaceArea(passphrase: string, id: number, area: string): Promise<PlaceEntry> {
  const { data, error } = await supabase.rpc('dating_map_set_area', {
    p_passphrase: passphrase,
    p_id: id,
    p_area: area,
  });

  if (error) throw error;
  return data as PlaceEntry;
}

export async function deletePlace(passphrase: string, id: number): Promise<void> {
  const { error } = await supabase.rpc('dating_map_delete', {
    p_passphrase: passphrase,
    p_id: id,
  });

  if (error) throw error;
}

export type LedgerKind = 'expense' | 'deposit' | 'adjust';
export type LedgerMethod = 'card' | 'account' | 'own';

/** 公帳流水一筆：支出（退款記負數）、入金、對帳調整（可正可負） */
export interface LedgerEntry {
  id: number;
  spent_on: string;
  kind: LedgerKind;
  amount: number;
  /** 只有支出有分類 */
  category: LedgerCategory | null;
  method: LedgerMethod;
  paid_by: Identity | null;
  note: string | null;
  place_id: number | null;
  trip_slug: string | null;
  is_special: boolean;
  /** 🧋 寶寶的飲料，一筆算一次 */
  is_drink: boolean;
  /** 已跟信用卡帳單核對；改了日期、金額或付款方式會自動變回 false */
  checked: boolean;
  created_by: string | null;
  created_at: string;
  /** 外幣支出的原幣金額；amount 一律是台幣（先用匯率估，核對帳單時改成實際扣款） */
  orig_amount: number | null;
  /** ISO 4217 代碼，例如 JPY；與 orig_amount 同時有值或同時 null */
  orig_currency: string | null;
}

export type LedgerInput = Omit<LedgerEntry, 'id' | 'checked' | 'created_by' | 'created_at'>;

/** 一個月約百筆，幾年就會超過 PostgREST 單次上限 1000 筆，所以分頁讀完 */
export async function fetchLedger(): Promise<LedgerEntry[]> {
  const pre = takePreloaded('ledger');
  if (pre) return pre as LedgerEntry[];
  const PAGE = 1000;
  const rows: LedgerEntry[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('dating_map_ledger')
      .select('*')
      .order('spent_on', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + PAGE - 1);

    if (error) throw error;
    rows.push(...((data || []) as LedgerEntry[]));
    if (!data || data.length < PAGE) return rows;
  }
}

/** 阿康個人卡消費（排程每月寫入，網頁只讀）；跟 fetchLedger 一樣分頁讀完，失敗時 throw 由呼叫端處理 */
export async function fetchPersonalSpend(): Promise<PersonalSpend[]> {
  const pre = takePreloaded('personal_spend');
  if (pre) return pre as PersonalSpend[];
  const PAGE = 1000;
  const rows: PersonalSpend[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('dating_map_personal_spend')
      .select('id, spent_on, auth_time, card, merchant, category, amount')
      .order('spent_on', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + PAGE - 1);

    if (error) throw error;
    rows.push(...((data || []) as PersonalSpend[]));
    if (!data || data.length < PAGE) return rows;
  }
}

/** 阿康存款帳戶交易（銀行對帳單，排程每月寫入，網頁只讀）；分頁讀完，失敗時 throw */
export async function fetchBankTx(): Promise<BankTx[]> {
  const pre = takePreloaded('bank_tx');
  if (pre) return pre as BankTx[];
  const PAGE = 1000;
  const rows: BankTx[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('dating_map_bank_tx')
      .select('id, institution, account, tx_date, summary, memo, amount, flow, kind')
      .order('tx_date', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + PAGE - 1);

    if (error) throw error;
    rows.push(...((data || []) as BankTx[]));
    if (!data || data.length < PAGE) return rows;
  }
}

/** 各帳戶月底餘額（存款、證券市值、貸款）；分頁讀完，失敗時 throw */
export async function fetchBankBalances(): Promise<BankBalance[]> {
  const pre = takePreloaded('bank_balances');
  if (pre) return pre as BankBalance[];
  const PAGE = 1000;
  const rows: BankBalance[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('dating_map_bank_balances')
      .select('institution, account, kind, as_of, balance')
      .order('as_of', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + PAGE - 1);

    if (error) throw error;
    rows.push(...((data || []) as BankBalance[]));
    if (!data || data.length < PAGE) return rows;
  }
}

/** 新增（id 為 null）或修改一筆 */
export async function saveExpense(
  passphrase: string,
  id: number | null,
  input: LedgerInput,
  createdBy: string | null
): Promise<number> {
  const { data, error } = await supabase.rpc('dating_map_save_expense', {
    p_passphrase: passphrase,
    p_id: id,
    p_spent_on: input.spent_on,
    p_kind: input.kind,
    p_amount: input.amount,
    p_category: input.category,
    p_method: input.method,
    p_paid_by: input.paid_by,
    p_note: input.note,
    p_place_id: input.place_id,
    p_trip_slug: input.trip_slug,
    p_is_special: input.is_special,
    p_created_by: createdBy,
    p_orig_amount: input.orig_amount,
    p_orig_currency: input.orig_currency,
    p_is_drink: input.is_drink,
  });

  if (error) throw error;
  return data as number;
}

/** 改帳紀錄一筆：trigger 在每次修改、刪除時寫入；restore 是從刪除紀錄復原 */
export interface LedgerHistory {
  id: number;
  entry_id: number;
  op: 'update' | 'delete' | 'restore';
  old_row: LedgerEntry | null;
  new_row: LedgerEntry | null;
  changed_by: string | null;
  changed_at: string;
}

/** entryId 有值只讀那一筆的紀錄，否則讀最近 limit 筆（全部帳） */
export async function fetchLedgerHistory(entryId: number | null, limit = 100): Promise<LedgerHistory[]> {
  let query = supabase.from('dating_map_ledger_history').select('*');
  if (entryId != null) query = query.eq('entry_id', entryId);
  const { data, error } = await query.order('changed_at', { ascending: false }).limit(limit);

  if (error) throw error;
  return (data || []) as LedgerHistory[];
}

/** 從刪除紀錄復原，沿用原本的 id */
export async function restoreExpense(passphrase: string, historyId: number): Promise<number> {
  const { data, error } = await supabase.rpc('dating_map_restore_expense', {
    p_passphrase: passphrase,
    p_history_id: historyId,
  });

  if (error) throw error;
  return data as number;
}

/**
 * 餘額核對點：某天銀行帳戶的實際餘額。book_balance（到那天為止帳上的公帳餘額，不含未勾的自己付）
 * 由資料庫在存的當下算好，之後有人改了更早的帳就看得出來；own_pending 是舊核對點的先墊待還，新的存 0
 */
export interface LedgerBalance {
  id: number;
  checked_on: string;
  bank: number;
  /** 信用卡還沒繳的錢（含未出帳） */
  card_owed: number;
  own_pending: number;
  book_balance: number;
  note: string | null;
  created_by: string | null;
}

export async function fetchLedgerBalances(): Promise<LedgerBalance[]> {
  const pre = takePreloaded('ledger_balances');
  if (pre) return pre as LedgerBalance[];
  const { data, error } = await supabase
    .from('dating_map_ledger_balances')
    .select('id, checked_on, bank, card_owed, own_pending, book_balance, note, created_by')
    .order('checked_on', { ascending: false })
    .order('id', { ascending: false });

  if (error) throw error;
  return (data || []) as LedgerBalance[];
}

export async function saveLedgerBalance(
  passphrase: string,
  input: { checked_on: string; bank: number; card_owed: number; note: string | null },
  createdBy: string | null
): Promise<number> {
  const { data, error } = await supabase.rpc('dating_map_save_balance', {
    p_passphrase: passphrase,
    p_checked_on: input.checked_on,
    p_bank: input.bank,
    p_card_owed: input.card_owed,
    p_note: input.note,
    p_created_by: createdBy,
  });

  if (error) throw error;
  return data as number;
}

export async function deleteLedgerBalance(passphrase: string, id: number): Promise<void> {
  const { error } = await supabase.rpc('dating_map_delete_balance', {
    p_passphrase: passphrase,
    p_id: id,
  });

  if (error) throw error;
}

export async function deleteExpense(passphrase: string, id: number): Promise<void> {
  const { error } = await supabase.rpc('dating_map_delete_expense', {
    p_passphrase: passphrase,
    p_id: id,
  });

  if (error) throw error;
}

export interface LedgerCategoryRow {
  key: string;
  label: string;
  emoji: string;
  color: string;
  hidden: boolean;
  /** 每月預算，null＝不設 */
  monthly_budget: number | null;
}

/** 依 sort_order 排好；表還沒建（migration 未執行）時回空陣列，前端沿用 data.ts 的備援分類 */
export async function fetchLedgerCategories(): Promise<LedgerCategoryRow[]> {
  const pre = takePreloaded('ledger_categories');
  if (pre) return pre as LedgerCategoryRow[];
  const { data, error } = await supabase
    .from('dating_map_ledger_categories')
    .select('key, label, emoji, color, hidden, monthly_budget')
    .order('sort_order', { ascending: true });

  if (error) throw error;
  return (data || []) as LedgerCategoryRow[];
}

export interface SettingRow {
  key: string;
  value: unknown;
}

/** 讀取系統設定表（例如 ledger_monthly_budget）；表還沒建或讀不到時由呼叫端沿用備援常數 */
export async function fetchLedgerSettings(): Promise<SettingRow[]> {
  const pre = takePreloaded('settings');
  if (pre) return pre as SettingRow[];
  const { data, error } = await supabase
    .from('dating_map_settings')
    .select('key, value');

  if (error) throw error;
  return (data || []) as SettingRow[];
}

/** 🥂 過節大餐的精選店；增修用 SQL（supabase/sql/seed_feast_shops.sql） */
export async function fetchFeastShops(): Promise<FeastShop[]> {
  const { data, error } = await supabase
    .from('dating_map_feast_shops')
    .select(FEAST_SHOP_COLUMNS)
    .eq('hidden', false)
    .order('sort_order')
    .order('id');
  if (error) throw error;
  return (data || []) as unknown as FeastShop[];
}

/** 🥂 過節大餐用的米其林名單（雙北、基隆） */
export async function fetchFeastListed(): Promise<FeastListed[]> {
  const { data, error } = await supabase
    .from('dating_map_food_list_spots')
    .select(FEAST_LIST_COLUMNS)
    .contains('list_keys', ['michelin'])
    .or(FEAST_AREA_FILTER)
    .order('rank', { ascending: false })
    .limit(1000);
  if (error) throw error;
  return (data || []) as unknown as FeastListed[];
}

/** 🥂 吃大餐的回饋、類型喜好與收藏過的店（收藏讀不到當沒有）；回饋或喜好少一份就丟錯，由畫面改用原本的順序 */
export async function fetchFeastLearned(): Promise<FeastLearned> {
  const [reactions, taste, saved] = await Promise.all([
    supabase.from('dating_map_feast_reactions').select(FEAST_REACTION_COLUMNS).limit(1000),
    supabase.from('dating_map_feast_taste').select(FEAST_TASTE_COLUMNS),
    savedRefs('feast'),
  ]);
  if (reactions.error) throw reactions.error;
  if (taste.error) throw taste.error;
  return {
    reactions: (reactions.data || []) as unknown as FeastReactionRow[],
    taste: (taste.data || []) as unknown as FeastTasteRow[],
    saved,
  };
}

/** 按一下回饋（同一個再按一次＝取消），跟 LINE 同一支 RPC；回傳這家店目前全部的回饋 */
export async function reactFeast(passphrase: string, person: Identity, pick: FeastPick, reaction: FeastReaction): Promise<FeastReactionRow[]> {
  const { data, error } = await supabase.rpc('dating_map_feast_react', {
    p_passphrase: passphrase,
    p_person: person,
    p_shop_keys: pick.keys,
    p_name: pick.name,
    p_kinds: pick.kinds,
    p_reaction: reaction,
  });
  if (error) throw error;
  return (data || []) as FeastReactionRow[];
}

/** 存的生日、紀念日（原始值，交給 feast-rules parseSavedDates 檢查） */
export async function fetchFeastDates(): Promise<unknown> {
  const pre = takePreloaded('settings_feast');
  if (pre) return (pre as { value?: unknown }[])[0]?.value ?? [];
  const { data, error } = await supabase.from('dating_map_settings').select('value').eq('key', 'feast_dates');
  if (error) throw error;
  return data?.[0]?.value ?? [];
}

/** 整組換掉存的日子；回傳資料庫整理後的 */
export async function saveFeastDates(passphrase: string, dates: SavedFeastDate[]): Promise<unknown> {
  const { data, error } = await supabase.rpc('dating_map_save_feast_dates', { p_passphrase: passphrase, p_dates: dates });
  if (error) throw error;
  return data;
}

/** 新增（key 為 null，代號由資料庫產生）或修改；回傳代號 */
export async function saveLedgerCategory(
  passphrase: string,
  key: string | null,
  input: Omit<LedgerCategoryRow, 'key' | 'monthly_budget'>
): Promise<string> {
  const { data, error } = await supabase.rpc('dating_map_save_ledger_category', {
    p_passphrase: passphrase,
    p_key: key,
    p_label: input.label,
    p_emoji: input.emoji,
    p_color: input.color,
    p_hidden: input.hidden,
  });

  if (error) throw error;
  return data as string;
}

/** 分類每月預算；null 或 0 是取消 */
export async function setLedgerBudget(passphrase: string, key: string, budget: number | null): Promise<void> {
  const { error } = await supabase.rpc('dating_map_set_ledger_budget', {
    p_passphrase: passphrase,
    p_key: key,
    p_budget: budget,
  });

  if (error) throw error;
}

/** 依陣列順序重排記帳按鈕 */
export async function reorderLedgerCategories(passphrase: string, keys: string[]): Promise<void> {
  const { error } = await supabase.rpc('dating_map_reorder_ledger_categories', {
    p_passphrase: passphrase,
    p_keys: keys,
  });

  if (error) throw error;
}

/** 已經有帳的分類資料庫會拒絕（訊息「只能隱藏」） */
export async function deleteLedgerCategory(passphrase: string, key: string): Promise<void> {
  const { error } = await supabase.rpc('dating_map_delete_ledger_category', {
    p_passphrase: passphrase,
    p_key: key,
  });

  if (error) throw error;
}

/** 對帳單時一次勾選（或取消）多筆 */
export async function setExpenseChecked(passphrase: string, ids: number[], checked: boolean): Promise<void> {
  const { error } = await supabase.rpc('dating_map_set_expense_checked', {
    p_passphrase: passphrase,
    p_ids: ids,
    p_checked: checked,
  });

  if (error) throw error;
}

export interface CategoryRow {
  key: string;
  label: string;
  color: string;
  created_by?: string;
}

export async function fetchCategories(): Promise<CategoryRow[]> {
  const pre = takePreloaded('categories');
  if (pre) return pre as CategoryRow[];
  const { data, error } = await supabase
    .from('dating_map_categories')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data || []) as CategoryRow[];
}

export async function upsertCategory(
  passphrase: string,
  key: string,
  label: string,
  color: string,
  createdBy?: string
): Promise<CategoryRow> {
  const { data, error } = await supabase.rpc('dating_map_upsert_category', {
    p_passphrase: passphrase,
    p_key: key,
    p_label: label,
    p_color: color,
    p_created_by: createdBy ?? null,
  });

  if (error) throw error;
  return data as CategoryRow;
}

export async function deleteCategory(passphrase: string, key: string): Promise<void> {
  const { error } = await supabase.rpc('dating_map_delete_category', {
    p_passphrase: passphrase,
    p_key: key,
  });

  if (error) throw error;
}

export type EventCategory = 'exhibition' | 'market' | 'season' | 'music';

export interface EventEntry {
  id: number;
  source: 'iculture' | 'tourism' | 'ntpc' | 'curated' | 'manual';
  external_id: string;
  title: string;
  category: EventCategory;
  start_date: string;
  end_date: string;
  area: string | null;
  venue: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  is_indoor: boolean;
  is_free: boolean;
  cost: string | null;
  summary: string | null;
  url: string | null;
  featured: boolean;
  /** 主題標籤（同步時自動標的）；排序學喜好用 */
  tags?: string[] | null;
}

export interface EventInput {
  title: string;
  category: EventCategory;
  start_date: string;
  end_date: string;
  area?: string | null;
  venue?: string | null;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  is_indoor: boolean;
  is_free: boolean;
  cost?: string | null;
  summary?: string | null;
  url?: string | null;
  featured?: boolean;
}

/** 讀取進行中與未來 45 天內的雙北／北北基活動 */
export async function fetchEvents(): Promise<EventEntry[]> {
  const pre = takePreloaded('events');
  if (pre) return pre as EventEntry[];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
  const { data, error } = await supabase
    .from('dating_map_events')
    .select('id,source,external_id,title,category,start_date,end_date,area,venue,address,lat,lng,is_indoor,is_free,cost,summary,url,featured,tags')
    .gte('end_date', today)
    .order('featured', { ascending: false })
    .order('end_date', { ascending: true })
    .limit(200);

  if (error) throw error;
  return (data || []) as EventEntry[];
}

export async function saveEvent(id: number | null, input: EventInput): Promise<number> {
  const { data, error } = await supabase.rpc('dating_map_save_event', {
    p_id: id,
    p_title: input.title,
    p_category: input.category,
    p_start_date: input.start_date,
    p_end_date: input.end_date,
    p_area: input.area ?? null,
    p_venue: input.venue ?? null,
    p_address: input.address ?? null,
    p_lat: input.lat ?? null,
    p_lng: input.lng ?? null,
    p_is_indoor: input.is_indoor,
    p_is_free: input.is_free,
    p_cost: input.cost ?? null,
    p_summary: input.summary ?? null,
    p_url: input.url ?? null,
    p_featured: input.featured ?? true,
  });

  if (error) throw error;
  return Number(data);
}

/** 兩人的活動喜好與想去／沒興趣（跟 LINE 同一套 buildEventTaste）；讀不到就當沒有，排序照基本規則 */
export async function fetchEventTaste(): Promise<EventTaste> {
  const preTaste = takePreloaded('event_taste');
  const preSignals = takePreloaded('event_signals');
  if (preTaste && preSignals) {
    return buildEventTaste(preTaste as Parameters<typeof buildEventTaste>[0], preSignals as Parameters<typeof buildEventTaste>[1]);
  }
  try {
    const [tasteRes, sigRes] = await Promise.all([
      supabase.from('dating_map_event_taste').select('kind,key,weight'),
      supabase.from('dating_map_event_signals').select('event_id,person,signal').not('event_id', 'is', null).limit(1000),
    ]);
    if (tasteRes.error) throw tasteRes.error;
    if (sigRes.error) throw sigRes.error;
    return buildEventTaste(tasteRes.data, sigRes.data);
  } catch (err) {
    console.warn('讀取活動喜好失敗，先不加權', err);
    return EMPTY_TASTE;
  }
}

/**
 * 記一筆活動反應（跟 LINE 卡片的「💖 想去／🙅 沒興趣」同一張表），喜好排序會參考；誰按的由 header x-dating-map-who 決定。
 * 網頁的「➕ 收進願望」記 want、「🙅 沒興趣」記 skip。
 */
export async function recordEventSignal(eventId: number, signal: 'want' | 'skip', placeId: number | null): Promise<void> {
  const { error } = await supabase.rpc('dating_map_event_signal', {
    p_event_id: eventId,
    p_signal: signal,
    p_place_id: placeId,
    p_via: 'web',
  });
  if (error) throw error;
}

export async function deleteEvent(id: number): Promise<void> {
  const { error } = await supabase.rpc('dating_map_delete_event', { p_id: id });
  if (error) throw error;
}

/**
 * 資料表本身鎖了密碼，Realtime 收不到它們的變動；改訂閱只記「哪張表剛變過」的 dating_map_sync，
 * 收到後再帶密碼重新讀取。table 是被改的資料表名稱。
 */
export function subscribeToChanges(onChange: (table: string) => void): () => void {
  const channel = supabase
    .channel('dating_map_sync_changes')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'dating_map_sync' },
      (payload) => onChange(String((payload.new as { tbl?: string })?.tbl ?? ''))
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
