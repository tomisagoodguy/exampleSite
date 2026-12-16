/**
 * 🔗 轉傳就收藏：IG、Google 地圖或部落格連結 → 找出是哪個地點 → 存進網站的想做清單（提案中），順便比對美食名單。
 * 純解析在 linkparse.ts（網頁共用）；這裡負責連網（跟短網址、讀文章標題、Google 地點搜尋）與寫入。
 * 寫入只用網頁同一組 RPC（dating_map_propose／dating_map_update／dating_map_toggle_like／dating_map_set_area）。
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { failureText, km, mapsAccess, searchText, type GooglePlace } from './hours.ts';
import { badgeLine, boxAround, fetchListed, matchListed } from './foodlists.ts';
import { ensureLike, guessCategory, type WishPlace } from './wish.ts';
import {
  areaFromAddress,
  categoryFromTypes,
  classifyLink,
  decide,
  linkNote,
  overlap,
  pageMeta,
  parseMapsUrl,
  searchQueryOf,
  titleToQuery,
  type Decision,
  type LinkCandidate,
  type SharedLink,
} from './linkparse.ts';

interface FoundPlace extends GooglePlace {
  formattedAddress?: string;
  types?: string[];
}

export interface Resolved extends Decision {
  link: SharedLink;
  /** 文章或貼文標題；地圖網址是店名 */
  title: string | null;
  /** 找不到時給人看的原因 */
  failure: string | null;
}

/** LINE 的「存這個」按鈕：n 名稱、p 座標、a 地址、c 分類、u 原網址（放得下才帶） */
export interface LinkPick {
  s: 'lk';
  n: string;
  p: [number, number];
  a?: string;
  c: string;
  u?: string;
}

const FETCH_TIMEOUT = 6000;
const HTML_MAX = 400_000;
const SAME_PLACE_KM = 0.15;
const POSTBACK_MAX = 300;
const UA = 'Mozilla/5.0 (compatible; PoguanMapBot/1.0; +https://tomisagoodguy.github.io/adventure-map/)';

/** 只連公開網站：擋掉 IP 直連與本機名稱 */
function isPublicUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
    if (/^[\d.]+$/.test(host) || host.includes(':') || host.startsWith('[')) return false;
    return host.includes('.');
  } catch {
    return false;
  }
}

/** 短網址（maps.app.goo.gl、g.co）一路跟到最後的網址，不下載頁面內容 */
export async function followShort(url: string, hops = 5): Promise<string | null> {
  let current = url;
  for (let i = 0; i < hops; i++) {
    if (!isPublicUrl(current)) return null;
    const res = await fetch(current, { redirect: 'manual', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(FETCH_TIMEOUT) });
    await res.body?.cancel();
    const next = res.headers.get('location');
    if (res.status < 300 || res.status >= 400 || !next) return current;
    current = new URL(next, current).toString();
  }
  return current;
}

/** 讀網頁前 400 KB，夠拿到 <head> 的標題；不是 HTML 就回 null */
async function fetchHtml(url: string): Promise<string | null> {
  if (!isPublicUrl(url)) return null;
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'zh-TW,zh;q=0.9' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT),
  });
  if (!res.ok || !res.body || !(res.headers.get('content-type') ?? '').includes('html')) {
    await res.body?.cancel();
    return null;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < HTML_MAX) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel();
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.length;
  }
  return new TextDecoder().decode(all);
}

/** Google 搜尋結果換成候選；美食名單徽章另外補 */
function toCandidate(p: FoundPlace): LinkCandidate | null {
  const name = p.displayName?.text?.trim();
  if (!name || !p.location) return null;
  return {
    name: name.slice(0, 60),
    lat: Number(p.location.latitude.toFixed(6)),
    lng: Number(p.location.longitude.toFixed(6)),
    address: p.formattedAddress?.replace(/^\d{3,6}\s*/, '').replace(/^台灣/, '').trim() || null,
    category: categoryFromTypes(p.types) ?? guessCategory(name),
    badges: [],
  };
}

export async function searchPlaces(
  db: SupabaseClient,
  query: string,
  near?: { lat: number; lng: number },
): Promise<{ places: LinkCandidate[]; failure: string | null }> {
  const access = await mapsAccess(db, 1);
  if ('failure' in access) return { places: [], failure: access.failure };
  try {
    const found = await searchText<FoundPlace>(
      access.key,
      {
        textQuery: query,
        pageSize: 5,
        ...(near ? { locationBias: { circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 300 } } } : {}),
      },
      ['formattedAddress', 'types'],
    );
    return { places: found.flatMap((p) => toCandidate(p) ?? []), failure: null };
  } catch (err) {
    console.error('[line-webhook] 轉傳地點搜尋失敗', err instanceof Error ? err.message : 'unknown');
    return { places: [], failure: failureText(err) };
  }
}

/** 候選補上美食名單徽章：名單上的同一家（150 公尺內店名像） */
export async function withBadges(db: SupabaseClient, list: LinkCandidate[]): Promise<LinkCandidate[]> {
  return await Promise.all(
    list.map(async (c) => {
      const listed = await fetchListed(db, boxAround(c, 0.3), 50);
      const hit = matchListed(listed, c.name, c);
      return hit ? { ...c, badges: hit.badges } : c;
    }),
  );
}

/** Google 地圖網址：有店名＋座標就是它；用名稱在附近搜一次補地址與類型，搜不到照網址存 */
async function fromMaps(db: SupabaseClient, url: string): Promise<{ source: 'maps' | 'search'; title: string | null; list: LinkCandidate[]; failure: string | null }> {
  const info = parseMapsUrl(url);
  const query = info.name ?? searchQueryOf(url);
  if (!query) {
    return { source: 'maps', title: null, list: [], failure: '這個地圖連結只有一個釘、沒有店名，傳「想去 店名」我幫你記' };
  }
  if (info.lat == null || info.lng == null) {
    const { places, failure } = await searchPlaces(db, query);
    return { source: 'search', title: query, list: places, failure };
  }
  const own: LinkCandidate = { name: query, lat: info.lat, lng: info.lng, address: null, category: guessCategory(query), badges: [] };
  const { places } = await searchPlaces(db, query, own);
  const same = places.find((p) => km(own, p.lat, p.lng) <= 0.3 && overlap(p.name, query) >= 0.5);
  return { source: 'maps', title: query, list: [same ? { ...same, name: query.length <= same.name.length ? same.name : query } : own], failure: null };
}

/** 一個連結 → 候選地點與要不要先問 */
export async function resolveLink(db: SupabaseClient, link: SharedLink): Promise<Resolved> {
  const empty = (failure: string, title: string | null = null): Resolved => ({ link, title, sure: null, options: [], failure });
  try {
    let url = link.url;
    let kind = link.kind;
    if (kind === 'maps_short') {
      const final = await followShort(url);
      if (!final) return empty('這個短網址打不開');
      url = final;
      kind = classifyLink(final) === 'maps' || searchQueryOf(final) ? 'maps' : (classifyLink(final) ?? 'web');
    }
    let found: { source: 'maps' | 'search'; title: string | null; list: LinkCandidate[]; failure: string | null };
    if (kind === 'maps') {
      found = await fromMaps(db, url);
    } else {
      const html = await fetchHtml(url);
      const meta = html ? pageMeta(html) : { title: null, description: null };
      const query = meta.title ? titleToQuery(meta.title, kind) : null;
      if (!query) {
        return empty(kind === 'instagram' ? 'IG 沒讓我看到這篇在講哪裡' : '讀不到這篇文章的標題', meta.title);
      }
      const { places, failure } = await searchPlaces(db, query);
      found = { source: 'search', title: meta.title, list: places, failure };
    }
    if (!found.list.length) return empty(found.failure ?? `Google 地圖找不到「${found.title ?? '這個地點'}」`, found.title);
    const decision = decide(found.source, found.list, found.title);
    const [sure] = decision.sure ? await withBadges(db, [decision.sure]) : [null];
    const options = await withBadges(db, decision.options);
    return { link, title: found.title, sure, options, failure: null };
  } catch (err) {
    console.error('[line-webhook] 轉傳連結解析失敗', err instanceof Error ? err.message : 'unknown');
    return empty('連結暫時讀不到，等一下再傳一次');
  }
}

/** 網站上已經有同一個地點（150 公尺內、名稱像）就不重複新增 */
async function findExisting(db: SupabaseClient, c: LinkCandidate): Promise<WishPlace | null> {
  const box = boxAround(c, SAME_PLACE_KM * 2);
  const { data, error } = await db
    .from('dating_map_places')
    .select('id,name,category,status,liked_by,proposed_by,area,visit_date,note,lat,lng')
    .gte('lat', box.south).lte('lat', box.north)
    .gte('lng', box.west).lte('lng', box.east)
    .limit(50);
  if (error) throw error;
  const rows = (data ?? []) as (WishPlace & { lat: number; lng: number })[];
  return rows
    .filter((p) => km(c, p.lat, p.lng) <= SAME_PLACE_KM && overlap(p.name, c.name) >= 0.5)
    .sort((a, b) => km(c, a.lat, a.lng) - km(c, b.lat, b.lng))[0] ?? null;
}

export interface SaveResult {
  text: string;
  placeId: number | null;
  created: boolean;
}

/** 網站上已經有的地點：去過的只回一句；其他按 👍、點子移到提案中（轉傳收藏、貼文收藏共用） */
export async function keepExisting(db: SupabaseClient, pass: string, actor: string, existing: WishPlace, badge = ''): Promise<SaveResult> {
  if (existing.status === 'done') {
    return { text: `🏁 ${existing.name} 你們去過了${existing.visit_date ? `（${existing.visit_date.slice(5).replace('-', '/')}）` : ''}${badge}`, placeId: existing.id, created: false };
  }
  await ensureLike(db, pass, existing, actor);
  if (existing.status === 'idea') {
    const { error } = await db.rpc('dating_map_update', {
      p_passphrase: pass,
      p_id: existing.id,
      p_status: 'proposed',
      p_proposed_by: existing.proposed_by || actor,
    });
    if (error) throw error;
  }
  const where = existing.status === 'confirmed' ? '已經排進行程了' : '本來就在想做清單，幫你按了 👍';
  return { text: `📌 ${existing.name} ${where}${badge}`, placeId: existing.id, created: false };
}

/** 存進想做清單：已有的按 👍 並移到提案中，沒有就新增（帶座標、地址、縣市區） */
export async function saveCandidate(
  db: SupabaseClient,
  pass: string,
  actor: string,
  c: LinkCandidate,
  url: string | null,
  via: 'LINE' | '網頁',
): Promise<SaveResult> {
  const badge = c.badges.length ? `\n${badgeLine(c.badges, 3)}（美食名單上的店）` : '';
  const existing = await findExisting(db, c);
  if (existing) return await keepExisting(db, pass, actor, existing, badge);

  const { data, error } = await db.rpc('dating_map_propose', {
    p_passphrase: pass,
    p_name: c.name,
    p_category: c.category,
    p_note: url ? linkNote(url, via, c.badges) : linkNote('', via, c.badges).trim(),
    p_proposed_by: actor,
    p_lat: c.lat,
    p_lng: c.lng,
    p_address: c.address,
    p_status: 'proposed',
  });
  if (error) throw error;
  const row = data as WishPlace;
  await ensureLike(db, pass, row, actor);
  const area = areaFromAddress(c.address);
  if (area) {
    const { error: areaError } = await db.rpc('dating_map_set_area', { p_passphrase: pass, p_id: row.id, p_area: area });
    if (areaError) console.error('[line-webhook] 轉傳地點寫縣市失敗', areaError.message);
  }
  const where = area ?? c.address ?? '';
  return { text: `📌 存進想做清單：${c.name}${where ? `\n📍 ${where}` : ''}${badge}`, placeId: row.id, created: true };
}

/** 候選換成 LINE 按鈕的 postback；網址放不下就不帶 */
export function pickData(c: LinkCandidate, url: string): LinkPick {
  const base: LinkPick = { s: 'lk', n: c.name.slice(0, 40), p: [c.lat, c.lng], c: c.category, ...(c.address ? { a: c.address.slice(0, 40) } : {}) };
  const withUrl = { ...base, u: url };
  return JSON.stringify(withUrl).length <= POSTBACK_MAX ? withUrl : base;
}

export const isLinkPick = (v: unknown): v is LinkPick => {
  if (!v || typeof v !== 'object') return false;
  const d = v as Record<string, unknown>;
  return (
    d.s === 'lk' &&
    typeof d.n === 'string' && d.n.length > 0 && Array.from(d.n).length <= 40 &&
    Array.isArray(d.p) && d.p.length === 2 && d.p.every((x) => typeof x === 'number' && Number.isFinite(x)) &&
    typeof d.c === 'string' && /^[a-z_]{2,20}$/.test(d.c) &&
    (d.a === undefined || typeof d.a === 'string') &&
    (d.u === undefined || (typeof d.u === 'string' && /^https?:\/\//.test(d.u)))
  );
};

export const pickToCandidate = (d: LinkPick): LinkCandidate => ({
  name: d.n,
  lat: d.p[0],
  lng: d.p[1],
  address: d.a ?? null,
  category: d.c,
  badges: [],
});

/** 選項按鈕上的字：店名＋縣市（20 字內由呼叫端截） */
export const optionLabel = (c: LinkCandidate) => `📌 ${c.name}${areaFromAddress(c.address) ? `・${areaFromAddress(c.address)!.slice(0, 3)}` : ''}`;
