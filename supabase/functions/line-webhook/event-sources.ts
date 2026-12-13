/**
 * 活動雷達的其他官方來源（文化部之外）、主題標籤與跨來源去重鍵。
 * 只用政府開放資料的下載檔，不爬網頁：
 * - 觀光署「觀光資訊資料庫・活動」V2.0 JSON（每日更新，有座標與縣市）
 * - 新北市文化局「藝文活動」CSV（每日更新，只收「活動、表演與節慶」，公告與徵件不收）
 * 臺北旅遊網 open-api 有 Cloudflare 防機器人、KKTIX 全站 events.json 讀不到、Accupass 沒有公開 API，所以不在這裡。
 */
import { unzipSync, strFromU8 } from 'npm:fflate@0.8.2';

export type RealEventCategory = 'exhibition' | 'market' | 'season' | 'music';
export type AutoSource = 'iculture' | 'tourism' | 'ntpc';

export interface SyncItem {
  external_id: string;
  title: string;
  category: RealEventCategory;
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
  tags: string[];
  dedup_key: string | null;
  _rank: number;
}

/** 抓取結果：ok 是「這個來源這次完整抓成功」，只有 ok 才整批取代資料庫裡同來源的舊活動 */
export interface SourceResult {
  source: AutoSource;
  ok: boolean;
  items: SyncItem[];
  note?: string;
}

const FETCH_TIMEOUT_MS = 25_000;
const UA = 'Mozilla/5.0 (compatible; AdventureMapBot/1.0)';

export const NORTH_RE = /(?:臺北|台北|新北|基隆)/;
const AREA_RE = /(臺北市|台北市|新北市|基隆市)([^\s\d,，、()（）]{1,3}區)?/g;
export const ONLINE_RE = /線上展|線上攝影展|線上直播|線上講座|線上課程|網路活動|雲端展/;
const MARKET_RE = /市集|擺攤|手作市集|文創市集|蚤物|跳蚤市場|夜市祭/;
const SEASON_RE = /花季|花展|櫻花|杜鵑|繡球|海芋|落羽松|鬱金香|燈會|燈節|耶誕|聖誕|跨年|煙火|藝術節|文化節|嘉年華/;
const EXHIBITION_RE = /特展|個展|聯展|美展|攝影展|常設展|展覽|快閃|pop-?up|主題展|特賣/i;
export const OUTDOOR_RE = /公園|廣場|河濱|老街|步道|戶外|植物園|官邸|市集|花季|燈會|燈節|音樂祭|碼頭|夜市|海邊|園區戶外|親水|農場|耶誕城|聖誕城|燈光秀|光雕|跨年/;

export const clip = (s: string, max: number) =>
  Array.from(s).length > max ? `${Array.from(s).slice(0, max - 1).join('')}…` : s;

/** 縣市＋區；文字裡有好幾個時，優先取有寫到區的那個 */
export function extractArea(text: string): string | null {
  const all = [...text.matchAll(AREA_RE)];
  if (!all.length) return null;
  const m = all.find((x) => x[2]) ?? all[0];
  return `${m[1].replace('臺', '台')}${m[2] ?? ''}`;
}

export function inferCategory(sourceCat: number, title: string, desc: string): RealEventCategory {
  const text = `${title} ${desc.slice(0, 120)}`;
  if (MARKET_RE.test(text)) return 'market';
  if (SEASON_RE.test(text)) return 'season';
  if (sourceCat === 6 || EXHIBITION_RE.test(title)) return 'exhibition';
  return 'music';
}

export function cleanSummary(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const plain = raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return plain ? clip(plain, 220) : null;
}

export function safeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    return new URL(trimmed).toString();
  } catch {
    try {
      return new URL(encodeURI(trimmed)).toString();
    } catch {
      return null;
    }
  }
}

export function parseCoord(
  latRaw: string | number | null | undefined,
  lngRaw: string | number | null | undefined
): { lat: number; lng: number } | null {
  if (latRaw == null || lngRaw == null || latRaw === '' || lngRaw === '') return null;
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  // 台灣本島＋離島附近（避免來源把經緯度填反或填 0）
  if (lat < 21.5 || lat > 26.5 || lng < 118 || lng > 123) return null;
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
}

/** 2026/12/13、2026-12-13、2026-12-13T09:00:00+08:00 都收；不合法日期回 null */
export function parseAnyDate(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const m = /(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/.exec(String(raw));
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ─── 主題標籤：喜好學習的特徵。key 只用小寫英數（資料庫也會擋），說明文字給卡片用 ───

export const TAG_RULES: { tag: string; label: string; re: RegExp }[] = [
  { tag: 'art', label: '藝術', re: /藝術|畫展|美術|插畫|雕塑|當代|版畫|水墨|油畫/ },
  { tag: 'photo', label: '攝影', re: /攝影|影像展/ },
  { tag: 'design', label: '設計', re: /設計|建築|工藝|陶藝|文創/ },
  { tag: 'handmade', label: '手作', re: /手作|DIY|體驗課|工作坊|workshop/i },
  { tag: 'food', label: '吃喝', re: /美食|啤酒|咖啡|甜點|品酒|小吃|料理|飲食/ },
  { tag: 'film', label: '電影', re: /電影|影展|放映|紀錄片/ },
  { tag: 'theatre', label: '戲劇', re: /戲劇|劇場|音樂劇|舞台劇|相聲|偶戲|歌仔戲|京劇/ },
  { tag: 'dance', label: '舞蹈', re: /舞蹈|舞團|芭蕾/ },
  { tag: 'concert', label: '音樂', re: /演唱會|音樂會|樂團|爵士|交響|獨立音樂|live|音樂祭|合唱|演奏/i },
  { tag: 'lecture', label: '講座', re: /講座|論壇|分享會|座談|導覽/ },
  { tag: 'kids', label: '親子', re: /親子|兒童|小朋友|孩童|兒少/ },
  { tag: 'popculture', label: '動漫聯名', re: /動漫|動畫|卡通|漫畫|角色|聯名|pop-?up|快閃|公仔|電玩/i },
  { tag: 'history', label: '歷史', re: /歷史|古蹟|文物|老街|文化資產|百年|考古/ },
  { tag: 'nature', label: '自然', re: /花|植物|生態|森林|步道|賞鳥|螢火蟲|自然/ },
  { tag: 'lights', label: '燈光夜景', re: /燈會|燈節|光雕|夜景|煙火|跨年|聖誕|耶誕|點燈/ },
  { tag: 'market', label: '市集', re: /市集|擺攤|蚤物|跳蚤/ },
  { tag: 'pet', label: '毛孩', re: /寵物|毛孩|貓|狗|萌寵/ },
  { tag: 'sports', label: '運動', re: /路跑|馬拉松|單車|運動|健行|瑜伽/ },
  { tag: 'tech', label: '科技', re: /科技|科學|VR|AR|互動|沉浸|數位/i },
  { tag: 'books', label: '閱讀', re: /書展|閱讀|文學|詩|繪本|作家/ },
];

export const TAG_LABEL: Record<string, string> = Object.fromEntries(TAG_RULES.map((r) => [r.tag, r.label]));

export function tagsFor(title: string, desc: string, venue: string | null): string[] {
  // 說明只看前 160 字：後面常是主辦單位與注意事項，會誤判
  const text = `${title} ${title} ${venue ?? ''} ${desc.slice(0, 160)}`;
  return TAG_RULES.filter((r) => r.re.test(text))
    .map((r) => r.tag)
    .slice(0, 6);
}

// ─── 跨來源去重 ───

/** 標題正規化：全形轉半形、去掉年份與括號、標點、空白，取前 24 字 */
export function dedupKey(title: string): string | null {
  const key = title
    .normalize('NFKC')
    .toLowerCase()
    .replaceAll('臺', '台')
    .replace(/(?:19|20)\d{2}\s*年?|1[01]\d\s*年/g, '')
    .replace(/[「」『』《》〈〉【】\[\]()（）"'“”‘’]/g, '')
    .replace(/[\s\-–—_:：|｜·・!！?？、，,.。~～#＃@&＋+]/g, '');
  return key ? Array.from(key).slice(0, 24).join('') : null;
}

/** 來源優先序：數字小的留下。手動與精選最優先，文化部資料最完整，再來觀光署、新北文化局 */
export const SOURCE_PRIORITY: Record<string, number> = { manual: 0, curated: 1, iculture: 2, tourism: 3, ntpc: 4 };

interface DedupRow {
  source: string;
  external_id: string;
  title: string;
  start_date: string;
  end_date: string;
  dedup_key?: string | null;
}

const overlaps = (a: DedupRow, b: DedupRow) => a.start_date <= b.end_date && b.start_date <= a.end_date;

/**
 * 跨來源去重：同去重鍵且日期重疊的，只留優先序最高（再來是有座標、結束日晚）的那筆。
 * fixed 是資料庫裡已有、不會被這次同步改到的列（手動、精選），只拿來比對、不會被刪。
 * 回傳每個來源要保留的 external_id 集合。
 */
export function dedupAcrossSources(
  batches: { source: AutoSource; items: SyncItem[] }[],
  fixed: DedupRow[]
): { keep: Map<AutoSource, Set<string>>; dropped: number } {
  type Entry = DedupRow & { hasCoord: boolean };
  const groups = new Map<string, Entry[]>();
  const push = (e: Entry) => {
    const key = e.dedup_key ?? dedupKey(e.title);
    if (!key) return;
    const list = groups.get(key) ?? [];
    list.push(e);
    groups.set(key, list);
  };
  for (const row of fixed) push({ ...row, hasCoord: false });
  for (const b of batches) {
    for (const it of b.items) push({ ...it, source: b.source, hasCoord: it.lat != null });
  }

  const keep = new Map<AutoSource, Set<string>>();
  for (const b of batches) keep.set(b.source, new Set(b.items.map((it) => it.external_id)));
  let dropped = 0;

  for (const list of groups.values()) {
    if (list.length < 2) continue;
    list.sort(
      (a, b) =>
        (SOURCE_PRIORITY[a.source] ?? 9) - (SOURCE_PRIORITY[b.source] ?? 9) ||
        Number(b.hasCoord) - Number(a.hasCoord) ||
        b.end_date.localeCompare(a.end_date)
    );
    const winners: Entry[] = [];
    for (const e of list) {
      const dup = winners.some((w) => overlaps(w, e));
      if (!dup) {
        winners.push(e);
        continue;
      }
      const set = keep.get(e.source as AutoSource);
      if (set?.delete(e.external_id)) dropped += 1;
    }
  }
  return { keep, dropped };
}

// ─── 共用下載 ───

async function fetchWithTimeout(url: string, accept: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { headers: { 'User-Agent': UA, Accept: accept }, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// ─── 觀光署 觀光資訊資料庫・活動（V2.0 JSON，zip） ───

const TOURISM_URL = 'https://media.taiwan.net.tw/XMLReleaseAll_public/v2.0/Zh_tw/Event-json.zip';
const TOURISM_HORIZON_DAYS = 60;
const TOURISM_MAX = 60;

type Json = Record<string, unknown>;

const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

/** V2.0 規格只寫 XML，JSON 版的外層結構未定；遞迴找出所有帶 EventName 的物件 */
function collectEvents(node: unknown, out: Json[], depth = 0): void {
  if (depth > 6 || node == null) return;
  if (Array.isArray(node)) {
    for (const x of node) collectEvents(x, out, depth + 1);
    return;
  }
  if (typeof node !== 'object') return;
  const obj = node as Json;
  if (typeof obj.EventName === 'string') {
    out.push(obj);
    return;
  }
  for (const v of Object.values(obj)) collectEvents(v, out, depth + 1);
}

/** PostalAddress 可能是物件或字串 */
function tourismAddress(ev: Json): { city: string; town: string; street: string } {
  const pa = ev.PostalAddress;
  if (pa && typeof pa === 'object' && !Array.isArray(pa)) {
    const p = pa as Json;
    return { city: str(p.City), town: str(p.Town), street: str(p.StreetAddress) };
  }
  return { city: '', town: '', street: str(pa) };
}

/** LocatedCities 可能是字串、陣列或包一層物件；串起來比對縣市就好 */
function flattenText(v: unknown, depth = 0): string {
  if (depth > 4 || v == null) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (Array.isArray(v)) return v.map((x) => flattenText(x, depth + 1)).join(' ');
  if (typeof v === 'object') return Object.values(v as Json).map((x) => flattenText(x, depth + 1)).join(' ');
  return '';
}

export function normalizeTourismEvents(raw: unknown, today: string): SyncItem[] {
  const events: Json[] = [];
  collectEvents(raw, events);
  const horizon = addDays(today, TOURISM_HORIZON_DAYS);
  const out: SyncItem[] = [];

  for (const ev of events) {
    const id = str(ev.EventID).trim();
    const title = str(ev.EventName).replace(/\s+/g, ' ').trim();
    if (!id || !title || ONLINE_RE.test(title)) continue;

    const { city, town, street } = tourismAddress(ev);
    const located = `${city} ${town} ${street} ${flattenText(ev.LocatedCities)}`;
    if (!NORTH_RE.test(located)) continue;
    // 狀態不是照常舉辦的（取消、延期）不收
    const status = str(ev.EventStatus);
    if (status && !/scheduled/i.test(status)) continue;

    const start = parseAnyDate(str(ev.StartDateTime));
    const end = parseAnyDate(str(ev.EndDateTime)) ?? start;
    if (!start || !end || end < today || start > horizon) continue;

    const desc = str(ev.Description);
    const address = [city, town, street].join('').replace(/\s+/g, '').trim() || null;
    const area = extractArea(`${city}${town} ${address ?? ''}`);
    const coord = parseCoord(str(ev.PositionLat), str(ev.PositionLon));
    const fee = str(ev.FeeInfo).replace(/\s+/g, ' ').trim();
    const freeFlag = str(ev.IsAccessibleForFree);
    const isFree = freeFlag === '1' || freeFlag.toLowerCase() === 'true' || (!fee ? false : /免費|免門票|自由入場/.test(fee));
    const isIndoor = !OUTDOOR_RE.test(`${title} ${street}`);

    out.push({
      external_id: clip(id, 120),
      title: clip(title, 160),
      category: inferCategory(0, title, desc),
      start_date: start,
      end_date: end < start ? start : end,
      area,
      venue: null,
      address: address ? clip(address, 160) : null,
      lat: coord?.lat ?? null,
      lng: coord?.lng ?? null,
      is_indoor: isIndoor,
      is_free: isFree,
      cost: fee ? clip(fee, 40) : isFree ? '免費' : null,
      summary: cleanSummary(desc),
      url: safeUrl(str(ev.WebsiteURL)),
      featured: false,
      tags: tagsFor(title, desc, null),
      dedup_key: dedupKey(title),
      // 期間短、免費、戶外的節慶活動排前面；觀光署有很多整年度的常態活動，數量太多時先砍
      _rank: (isFree ? 100 : 0) + (!isIndoor ? 60 : 0) - Math.min(Math.max(0, (Date.parse(end) - Date.parse(start)) / 86_400_000), 200),
    });
  }

  if (out.length > TOURISM_MAX) {
    out.sort((a, b) => b._rank - a._rank || a.end_date.localeCompare(b.end_date));
    return out.slice(0, TOURISM_MAX);
  }
  return out;
}

export async function fetchTourismEvents(today: string): Promise<SourceResult> {
  try {
    const res = await fetchWithTimeout(TOURISM_URL, 'application/zip,application/octet-stream,*/*');
    if (!res.ok) return { source: 'tourism', ok: false, items: [], note: `HTTP ${res.status}` };
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    const jsonName = Object.keys(files).find((n) => /\.json$/i.test(n));
    if (!jsonName) return { source: 'tourism', ok: false, items: [], note: 'zip 裡沒有 json' };
    // 檔案可能帶 BOM
    const text = strFromU8(files[jsonName]).replace(/^﻿/, '');
    const items = normalizeTourismEvents(JSON.parse(text), today);
    return { source: 'tourism', ok: true, items };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[events] 抓取觀光署活動失敗', msg);
    return { source: 'tourism', ok: false, items: [], note: msg };
  }
}

// ─── 新北市文化局 藝文活動（CSV） ───

const NTPC_URL = 'https://data.ntpc.gov.tw/api/datasets/781b822e-214a-4b9a-b4db-32c9f4626d98/csv/file';
const NTPC_TYPE = '活動、表演與節慶';
const NTPC_HORIZON_DAYS = 45;

/** RFC 4180 CSV：處理引號內的逗號、換行與 "" 跳脫 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((f) => f.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== '')) rows.push(row);
  return rows;
}

/** 先找寫到門牌的地址（通常在括號裡），沒有再退而求其次找場地 */
const NTPC_ADDR_RES = [
  /新北市[^\s,，。;；)）(（]{2,40}?號/,
  /新北市[^\s,，。;；)）(（]{2,40}?(?:路|街|段|廣場|公園|館|中心|園區|站)/,
];

export function normalizeNtpcCsv(text: string, today: string): SyncItem[] {
  const rows = parseCsv(text.replace(/^﻿/, ''));
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const iType = col('type');
  const iStart = col('startdate');
  const iEnd = col('enddate');
  const iTitle = col('title');
  const iLink = col('link');
  const iDesc = col('description');
  if ([iType, iStart, iEnd, iTitle].some((i) => i < 0)) return [];
  const horizon = addDays(today, NTPC_HORIZON_DAYS);
  const out: SyncItem[] = [];

  for (const r of rows.slice(1)) {
    if ((r[iType] ?? '').trim() !== NTPC_TYPE) continue;
    const title = (r[iTitle] ?? '').replace(/\s+/g, ' ').trim();
    if (!title || ONLINE_RE.test(title)) continue;
    const start = parseAnyDate(r[iStart]);
    const end = parseAnyDate(r[iEnd]) ?? start;
    if (!start || !end || end < today || start > horizon) continue;

    const link = iLink >= 0 ? safeUrl(r[iLink]) : null;
    const desc = iDesc >= 0 ? r[iDesc] ?? '' : '';
    const address = NTPC_ADDR_RES.map((re) => re.exec(desc)?.[0]).find(Boolean) ?? null;
    const isFree = /免費/.test(desc);
    // 新北文化局的網址帶 sid，拿來當穩定 id；沒有就用標題＋開始日
    const sid = link ? /[?&]sid=([^&]+)/.exec(link)?.[1] : null;

    out.push({
      external_id: clip(sid ?? `${start}:${title}`, 120),
      title: clip(title, 160),
      category: inferCategory(0, title, desc),
      start_date: start,
      end_date: end < start ? start : end,
      area: extractArea(`${address ?? ''} ${desc.slice(0, 200)}`),
      venue: null,
      address: address ? clip(address, 160) : null,
      lat: null,
      lng: null,
      is_indoor: !OUTDOOR_RE.test(`${title} ${address ?? ''} ${desc.slice(0, 120)}`),
      is_free: isFree,
      cost: isFree ? '免費參加' : null,
      summary: cleanSummary(desc),
      url: link,
      featured: false,
      tags: tagsFor(title, desc, null),
      dedup_key: dedupKey(title),
      _rank: 0,
    });
  }
  return out;
}

export async function fetchNtpcEvents(today: string): Promise<SourceResult> {
  try {
    const res = await fetchWithTimeout(NTPC_URL, 'text/csv,*/*');
    if (!res.ok) return { source: 'ntpc', ok: false, items: [], note: `HTTP ${res.status}` };
    const text = await res.text();
    if (!/startdate/i.test(text.slice(0, 300))) return { source: 'ntpc', ok: false, items: [], note: '欄位不對' };
    return { source: 'ntpc', ok: true, items: normalizeNtpcCsv(text, today) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[events] 抓取新北文化局活動失敗', msg);
    return { source: 'ntpc', ok: false, items: [], note: msg };
  }
}
