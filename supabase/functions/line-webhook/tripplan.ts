/**
 * 🧳 LINE「連假 3天」長假規劃器：規劃邏輯和網頁 tripplanner.ts 是同一份（tripplan-core.ts planTrips／withWeather），
 * 這裡只負責讀資料、解析指令、把方案寫成一則文字。只讀，不寫資料、不主動推播。
 *
 * 指令：「連假 3天」「長假 4天 預算20000 開車」「連假 3天 12/26 沒去過」「連假 3天 方案2」
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { futureDate } from './checkup-date.ts';
import type { Place } from './ranking.ts';
import { fetchAllPersonTaste, fetchGuides, fetchOccasions, fetchSavedPlaces, fetchTasteContext, pairContext } from './suggest.ts';
import {
  addDays,
  forecastable,
  nextWeekend,
  planText,
  planTrips,
  withWeather,
  type PlanOption,
  type PlannerData,
  type PlannerInput,
} from './tripplan-core.ts';

export interface TripRequest {
  days: number;
  budget: number | null;
  /** YYYY-MM-DD；null＝下一個週六（和網頁預設一樣） */
  start: string | null;
  transport: 'public' | 'drive';
  preferNew: boolean;
  /** 第幾個方案（從 1 開始） */
  pick: number;
}

const HEAD = /^(?:連假|長假|長假規劃|放長假)\s*/;
const BUDGET_MAX = 500_000;

/** 「預算15000」「預算1.5萬」「預算 2萬」→ 元；看不懂回 null */
function parseBudget(raw: string): number | null {
  const m = /^(\d+(?:\.\d+)?)(萬|千|k|K)?元?$/.exec(raw);
  if (!m) return null;
  const unit = m[2] === '萬' ? 10_000 : m[2] ? 1_000 : 1;
  const n = Math.round(Number(m[1]) * unit);
  return n > 0 && n <= BUDGET_MAX ? n : null;
}

/**
 * 解析「連假 N天 …」；不是這個指令回 null。
 * 只打「連假」或天數不在 2～5 天時回 { help: true }，回覆用法
 */
export function parseTripRequest(text: string, today: string): TripRequest | { help: true } | null {
  const t = text.trim();
  if (!HEAD.test(t)) return null;
  const rest = t.replace(HEAD, '').trim();
  if (!rest) return { help: true };
  const req: TripRequest = { days: 0, budget: null, start: null, transport: 'public', preferNew: false, pick: 1 };
  // 「3天」「3 天」「三天」都收
  const daysM = /(?<![\d.])([2-5二三四五])\s*天/.exec(rest);
  if (daysM) req.days = '二三四五'.includes(daysM[1]) ? '二三四五'.indexOf(daysM[1]) + 2 : Number(daysM[1]);
  const tokens = rest.replace(/(?<![\d.])([2-5二三四五])\s*天/, ' ').replace(/預算\s+/g, '預算').split(/[\s,，、]+/).filter(Boolean);
  for (const tok of tokens) {
    const budget = /^預算\s*(.+)$/.exec(tok);
    if (budget) {
      req.budget = parseBudget(budget[1]);
      continue;
    }
    if (/^(開車|自駕|自己開車)$/.test(tok)) req.transport = 'drive';
    else if (/^(大眾運輸|搭車|坐車|搭火車)$/.test(tok)) req.transport = 'public';
    else if (/^(沒去過|新地方|新的)$/.test(tok)) req.preferNew = true;
    else if (/^方案\s*([1-9])$/.test(tok)) req.pick = Number(/([1-9])/.exec(tok)![1]);
    else {
      const date = futureDate(tok.replace(/^(?:從|出發)/, '').replace(/出發$/, ''), today);
      if (date) req.start = date;
    }
  }
  // 「連假 7天」「連假去哪玩」：天數不在 2～5 → 回用法；完全沒提天數的不是這個指令
  if (!req.days) return /\d+\s*天/.test(rest) ? { help: true } : null;
  return req;
}

export const TRIP_USAGE = [
  '🧳 長假規劃器：放幾天、帶多少預算，從全台懶人包幫你們湊一趟（和網頁同一套）',
  '',
  '例：',
  '・連假 3天',
  '・連假 4天 預算20000 開車',
  '・連假 3天 12/26 沒去過',
  '',
  '天數 2～5 天；沒寫日期就從下個週六出發。交通、住宿、吃的都是估算。',
].join('\n');

const PAGE = 1000;
const PLACE_COLUMNS = 'id,name,category,lat,lng,is_indoor,liked_by,reactions,status,area,visit_date,updated_at';

/** 全部地點（住宿提示、雨天備案附近室內點、去過的縣市都要用；和網頁 allPlaces 同範圍） */
async function fetchAllPlaces(db: SupabaseClient): Promise<Place[]> {
  const out: Place[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from('dating_map_places').select(PLACE_COLUMNS).order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...((data ?? []) as Place[]));
    if (!data || data.length < PAGE) return out;
  }
}

/** 讀規劃要的資料；喜好讀不到就不列入分數（和網頁一樣） */
export async function plannerData(db: SupabaseClient, startDate: string, days: number): Promise<PlannerData> {
  const dates = Array.from({ length: days }, (_, i) => addDays(startDate, i));
  const [guides, places, occasions, byPerson, ctxRows, saved] = await Promise.all([
    fetchGuides(db, { mode: 'all' }),
    fetchAllPlaces(db),
    fetchOccasions(db, dates),
    fetchAllPersonTaste(db),
    fetchTasteContext(db),
    fetchSavedPlaces(db),
  ]);
  const people = byPerson.size ? pairContext(byPerson, ctxRows, startDate).pair : null;
  return { guides, places, occasions: occasions ?? [], people, saved };
}

export interface TripReply {
  text: string;
  /** 目前這個方案（沒有方案時 null），給按鈕用 */
  option: PlanOption | null;
  pick: number;
  total: number;
}

/** 方案寫成一則文字：第幾個／共幾個、推薦理由，接著是和網頁「📋 複製文字」同一份的行程 */
export function tripReplyText(options: PlanOption[], req: TripRequest): TripReply {
  if (!options.length) {
    return {
      text: '🧳 這幾天湊不出合適的行程，可以換天數、拿掉預算，或改「開車」再試一次',
      option: null,
      pick: 1,
      total: 0,
    };
  }
  const pick = Math.min(Math.max(1, req.pick), options.length);
  const o = options[pick - 1];
  const head = `🧳 長假方案 ${pick}／${options.length}`;
  const reasons = o.reasons.length ? `\n${o.reasons.join('・')}` : '';
  return { text: `${head}${reasons}\n\n${planText(o)}`, option: o, pick, total: options.length };
}

/** 「連假 N天 …」的指令文字（換方案按鈕用；保留預算、日期、交通、沒去過） */
export function tripCommand(req: TripRequest, pick: number): string {
  const parts = ['連假', `${req.days}天`];
  if (req.budget != null) parts.push(`預算${req.budget}`);
  if (req.start) parts.push(`${Number(req.start.slice(5, 7))}/${Number(req.start.slice(8, 10))}`);
  if (req.transport === 'drive') parts.push('開車');
  if (req.preferNew) parts.push('沒去過');
  if (pick > 1) parts.push(`方案${pick}`);
  return parts.join(' ');
}

/** 讀資料 → planTrips → 7 天內出發再依天氣重排（和網頁同一支 withWeather） */
export async function planTripReply(db: SupabaseClient, req: TripRequest, today: string): Promise<{ reply: TripReply; req: TripRequest }> {
  const startDate = req.start && req.start >= today ? req.start : nextWeekend(today);
  const input: PlannerInput = {
    days: req.days,
    budget: req.budget,
    startDate,
    transport: req.transport,
    preferNew: req.preferNew,
  };
  const data = await plannerData(db, startDate, req.days);
  let options = planTrips(data, input);
  if (options.length && forecastable(startDate, today)) {
    try {
      options = await withWeather(options, data, input, today);
    } catch (err) {
      console.error('[line-webhook] 長假天氣查詢失敗', err instanceof Error ? err.message : 'unknown');
    }
  }
  return { reply: tripReplyText(options, req), req };
}
