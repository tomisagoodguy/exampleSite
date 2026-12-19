/** 🥂 吃大餐（LINE）：讀資料、接按鈕；規則都在 feast-rules.ts（網頁共用），卡片在 cards.ts */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { feastDateMenu, feastKindMenu, feastResultMessage, type Message } from './cards.ts';
import {
  BUDGETS,
  BUDGET_ORDER,
  FEAST_AREA_FILTER,
  FEAST_FAILED,
  FEAST_LEARN_FAILED,
  FEAST_LIST_COLUMNS,
  FEAST_REACTION_COLUMNS,
  FEAST_SHOP_COLUMNS,
  FEAST_TASTE_COLUMNS,
  feastDates,
  feastReactReply,
  isBudget,
  isFeastKind,
  isFeastReaction,
  missingNote,
  parseSavedDates,
  pickFeast,
  reactionLabel,
  reactionsFor,
  type Budget,
  type FeastDate,
  type FeastKindPick,
  type FeastLearned,
  type FeastListed,
  type FeastOrigin,
  type FeastReaction,
  type FeastReactionRow,
  type FeastShop,
  type FeastTasteRow,
} from './feast-rules.ts';
import type { OccasionRow } from './ranking.ts';

/** postback：o 節日鍵（'-' 是平常日）、k 類型、b 預算（沒給＝不限）；n 是舊卡片的頁碼，收下但不用 */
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

/** 卡片上的回饋按鈕：k 是店的鍵；r 的 ate 是「吃過了」，再問好不好吃 */
export interface FeastReactStep {
  s: 'fr';
  k: string;
  r: FeastReaction | 'ate';
}

export function isFeastReactStep(data: unknown): data is FeastReactStep {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  return d.s === 'fr' && typeof d.k === 'string' && /^(g:[\w-]{10,200}|m:\d{1,18})$/.test(d.k) && (d.r === 'ate' || isFeastReaction(d.r));
}

export interface FeastReply {
  messages: Message[];
  buttons: { label: string; data: FeastStep }[];
}

/** 讀失敗回 null，跟「沒有資料」分開 */
async function rows<T>(label: string, query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[] | null> {
  const { data, error } = await query;
  if (error) {
    console.error(`[line-webhook] 吃大餐：${label}讀取失敗`, error.message);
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

/** 回饋和類型喜好少一份就不排，回 null；收藏比對讀不到只當沒有收藏過的店 */
async function loadLearned(db: SupabaseClient): Promise<FeastLearned | null> {
  const [reactions, taste, saved] = await Promise.all([
    rows<FeastReactionRow>('回饋', db.from('dating_map_feast_reactions').select(FEAST_REACTION_COLUMNS).limit(1000)),
    rows<FeastTasteRow>('類型喜好', db.from('dating_map_feast_taste').select(FEAST_TASTE_COLUMNS)),
    rows<{ ref: string }>('收藏比對', db.from('dating_map_saved_matches').select('ref').eq('kind', 'feast')),
  ]);
  return reactions && taste ? { reactions, taste, saved: (saved ?? []).map((r) => r.ref) } : null;
}

/** 按了卡片上的回饋；店名和類型從資料庫重新找，不信任按鈕帶來的。寫入失敗往外丟，由呼叫端回「沒記到」 */
export async function feastReact(
  db: SupabaseClient,
  pass: string,
  person: string,
  step: FeastReactStep,
): Promise<{ text: string; buttons: { label: string; data: FeastReactStep }[] }> {
  const [shops, listed] = await Promise.all([loadShops(db), loadListed(db)]);
  if (!shops || !listed) throw new Error('餐廳資料讀不到');
  const pick = pickFeast(shops, listed, { kind: 'all', budget: 'any', date: null }).picks.find((p) => p.keys.includes(step.k));
  if (!pick) return { text: '這家店已經不在清單裡了', buttons: [] };
  if (step.r === 'ate') {
    return {
      text: `${pick.name} 好吃嗎？`,
      buttons: (['good', 'ok', 'nope'] as const).map((r) => ({ label: reactionLabel(r), data: { s: 'fr', k: pick.keys[0], r } })),
    };
  }
  const { data, error } = await db.rpc('dating_map_feast_react', {
    p_passphrase: pass,
    p_person: person,
    p_shop_keys: pick.keys,
    p_name: pick.name,
    p_kinds: pick.kinds,
    p_reaction: step.r,
  });
  if (error) throw error;
  return { text: feastReactReply(pick.name, person, step.r, reactionsFor(pick.keys, (data ?? []) as FeastReactionRow[])), buttons: [] };
}

/** origin：距離從哪算（近期 LINE 定位），沒給＝士林站 */
export async function feastReply(db: SupabaseClient, step: FeastStep, today: string, origin?: FeastOrigin): Promise<FeastReply> {
  const dates = await loadDates(db, today);
  // 日子被刪掉、或舊卡片上的節日已經不在清單裡：重新選
  const day = dates.find((d) => d.key === step.o) ?? null;
  if (!step.o || (step.o !== NO_DATE && !day)) return { messages: [feastDateMenu(dates)], buttons: [] };
  if (!step.k) return { messages: [feastKindMenu(step.o, day)], buttons: [] };

  const [shops, listed, learned] = await Promise.all([loadShops(db), loadListed(db), loadLearned(db)]);
  const base = { s: 'ft' as const, o: step.o, k: step.k, b: step.b ?? 'any' };
  if (!shops && !listed) {
    return { messages: [{ type: 'text', text: FEAST_FAILED }], buttons: [{ label: '🔄 再試一次', data: base }] };
  }
  const result = pickFeast(shops ?? [], listed ?? [], { kind: step.k, budget: base.b, date: day?.date ?? null, origin }, learned ?? undefined);
  return {
    messages: feastResultMessage(result, { day, kind: step.k, budget: base.b, origin, missing: [missingNote(Boolean(shops), Boolean(listed)), learned ? null : FEAST_LEARN_FAILED].filter(Boolean).join('\n') || null }),
    buttons: [
      { label: '🍴 換類型', data: { s: 'ft', o: step.o } },
      ...BUDGET_ORDER.filter((b) => b !== base.b).map((b) => ({ label: `💰 ${BUDGETS[b].label}`, data: { ...base, b } })),
      { label: day ? '📅 換日子' : '📅 要過節？挑日子', data: { s: 'ft' } },
    ],
  };
}
