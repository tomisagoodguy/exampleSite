/** 🥂 過節大餐（LINE）：讀資料、接按鈕；規則都在 feast-rules.ts（網頁共用），卡片在 cards.ts */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { feastDateMenu, feastKindMenu, feastBudgetMenu, feastResultMessage, type Message } from './cards.ts';
import {
  FEAST_AREA_FILTER,
  FEAST_FAILED,
  FEAST_LIST_COLUMNS,
  FEAST_PAGE,
  FEAST_SHOP_COLUMNS,
  feastDates,
  isBudget,
  isFeastKind,
  missingNote,
  parseSavedDates,
  pickFeast,
  type Budget,
  type FeastDate,
  type FeastKindPick,
  type FeastListed,
  type FeastShop,
} from './feast-rules.ts';
import type { OccasionRow } from './ranking.ts';

/** postback：o 節日鍵（'-' 是還沒決定日子）、k 類型、b 預算、n 從第幾家開始；少哪個就問哪個 */
export interface FeastStep {
  s: 'ft';
  o?: string;
  k?: FeastKindPick;
  b?: Budget;
  n?: number;
}
export const NO_DATE = '-';

export function isFeastStep(data: unknown): data is FeastStep {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  return (
    d.s === 'ft' &&
    (d.o === undefined || (typeof d.o === 'string' && /^(-|[a-z0-9]{1,20})$/.test(d.o))) &&
    (d.k === undefined || d.k === 'all' || isFeastKind(d.k)) &&
    (d.b === undefined || isBudget(d.b)) &&
    (d.n === undefined || (Number.isInteger(d.n) && (d.n as number) >= 0))
  );
}

export interface FeastReply {
  message: Message;
  buttons: { label: string; data: FeastStep }[];
}

/** 讀失敗回 null，跟「沒有資料」分開 */
async function rows<T>(label: string, query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[] | null> {
  const { data, error } = await query;
  if (error) {
    console.error(`[line-webhook] 過節大餐：${label}讀取失敗`, error.message);
    return null;
  }
  return (data ?? []) as T[];
}

async function loadDates(db: SupabaseClient, today: string): Promise<FeastDate[]> {
  const [occasions, settings] = await Promise.all([
    rows<OccasionRow>('節慶', db.from('dating_map_occasions').select('key,label,emoji,kind,start_date,end_date,lead_days').gte('end_date', today)),
    rows<{ value: unknown }>('存的日子', db.from('dating_map_settings').select('value').eq('key', 'feast_dates')),
  ]);
  return feastDates(occasions ?? [], parseSavedDates(settings?.[0]?.value), today);
}

const loadShops = (db: SupabaseClient) =>
  rows<FeastShop>('精選店', db.from('dating_map_feast_shops').select(FEAST_SHOP_COLUMNS).eq('hidden', false).order('sort_order').order('id'));

const loadListed = (db: SupabaseClient) =>
  rows<FeastListed>(
    '米其林名單',
    db.from('dating_map_food_list_spots').select(FEAST_LIST_COLUMNS).contains('list_keys', ['michelin']).or(FEAST_AREA_FILTER).order('rank', { ascending: false }).limit(1000),
  );

export async function feastReply(db: SupabaseClient, step: FeastStep, today: string): Promise<FeastReply> {
  const dates = await loadDates(db, today);
  // 日子被刪掉、或舊卡片上的節日已經不在清單裡：重新選
  const day = dates.find((d) => d.key === step.o) ?? null;
  if (!step.o || (step.o !== NO_DATE && !day)) return { message: feastDateMenu(dates), buttons: [] };
  if (!step.k) return { message: feastKindMenu(step.o, day), buttons: [] };
  if (!step.b) return { message: feastBudgetMenu(step.o, step.k, day), buttons: [] };

  const [shops, listed] = await Promise.all([loadShops(db), loadListed(db)]);
  const base = { s: 'ft' as const, o: step.o, k: step.k, b: step.b };
  if (!shops && !listed) {
    return { message: { type: 'text', text: FEAST_FAILED }, buttons: [{ label: '🔄 再試一次', data: base }] };
  }
  const result = pickFeast(shops ?? [], listed ?? [], { kind: step.k, budget: step.b, date: day?.date ?? null });
  const all = [...result.picks, ...result.unknownPrice];
  const from = step.n && step.n < all.length ? step.n : 0;
  const next = from + FEAST_PAGE;
  return {
    message: feastResultMessage(result, { day, kind: step.k, budget: step.b, from, missing: missingNote(Boolean(shops), Boolean(listed)) }),
    buttons: [
      ...(next < all.length ? [{ label: `👉 再看 ${Math.min(FEAST_PAGE, all.length - next)} 家`, data: { ...base, n: next } }] : []),
      ...(!result.picks.length && step.b !== 'any' ? [{ label: '💰 不限預算', data: { ...base, b: 'any' as const } }] : []),
      { label: '🍴 換類型', data: { s: 'ft', o: step.o } },
      { label: '💰 換預算', data: { s: 'ft', o: step.o, k: step.k } },
      { label: '📅 換日子', data: { s: 'ft' } },
    ],
  };
}
