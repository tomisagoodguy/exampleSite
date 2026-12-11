/** LINE 訊息的文字解析：固定規則、無副作用；之後接 Gemini 只換這一層 */
import { foodNearHome, inTaiwan, type FoodKind } from './food.ts';
import type { OutingStep } from './cards.ts';
import type { SuggestKind } from './suggest.ts';

export type Method = 'card' | 'account' | 'own';

export const METHOD_LABEL: Record<Method, string> = {
  card: '公帳卡',
  account: '公帳帳戶',
  own: '自己付',
};

export interface Draft {
  note: string;
  amount: number;
  /** YYYY-MM-DD */
  date: string;
  method?: Method;
}

export type Parsed =
  | { type: 'draft'; draft: Draft }
  | { type: 'form' }
  | { type: 'undo' }
  | { type: 'month' }
  | { type: 'balance' }
  | { type: 'outing'; step: OutingStep };

const NOTE_MAX = 60;
const AMOUNT_MAX = 9_999_999;

const go = (k: SuggestKind): Parsed => ({ type: 'outing', step: { s: 'go', k, x: [] } });
const food = (c: FoodKind): Parsed => ({ type: 'outing', step: foodNearHome(c) });

const COMMANDS: Record<string, Parsed> = {
  記帳: { type: 'form' },
  復原: { type: 'undo' },
  這個月: { type: 'month' },
  餘額: { type: 'balance' },
  去哪玩: go('any'),
  換一個: go('any'),
  要室內的: go('in'),
  室內的: go('in'),
  近一點: go('near'),
  遠一點: go('far'),
  動態的: go('act'),
  靜態的: go('calm'),
  找吃的: { type: 'outing', step: { ...foodNearHome('cafe'), s: 'eat' } },
  咖啡廳: food('cafe'),
  火鍋: food('hotpot'),
  中式: food('chinese'),
  西式: food('western'),
  日式: food('japanese'),
  燒肉: food('bbq'),
  甜點: food('dessert'),
};

const METHOD_WORDS = new Map(
  (Object.entries(METHOD_LABEL) as [Method, string][]).map(([method, label]) => [label, method])
);

/** 午餐120 這種沒空格的寫法；數字前是 / : . - 的是日期或時間，不算 */
const GLUED_AMOUNT = /^(.*[^\d,+\/:.\-])([\d,+]+)$/;

const DAYS_AGO: Record<string, number> = { 今天: 0, 昨天: 1, 前天: 2 };

/** 台北今天的 YYYY-MM-DD */
export function todayInTaipei(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(now);
}

function shiftDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - days)).toISOString().slice(0, 10);
}

/** 正整數用 + 連起來，每個可有千分位逗號；不是金額回 null */
function parseAmount(token: string): number | null {
  let sum = 0;
  for (const term of token.split('+')) {
    if (!/^(\d+|\d{1,3}(,\d{3})+)$/.test(term)) return null;
    const value = Number(term.replaceAll(',', ''));
    if (value < 1) return null;
    sum += value;
  }
  return sum <= AMOUNT_MAX ? sum : null;
}

/** M/D 取不晚於今天的最近一次；2/29 會往前找到閏年，不存在的日期回 null */
function resolveMonthDay(token: string, today: string): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})$/.exec(token);
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const thisYear = Number(today.slice(0, 4));

  for (let year = thisYear; year >= thisYear - 8; year--) {
    const utc = new Date(Date.UTC(year, month - 1, day));
    if (utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) continue;
    const date = utc.toISOString().slice(0, 10);
    if (date <= today) return date;
  }
  return null;
}

function resolveDate(token: string, today: string): string | null {
  if (Object.hasOwn(DAYS_AGO, token)) return shiftDays(today, DAYS_AGO[token]);
  return resolveMonthDay(token, today);
}

/** 不是指令也不是記帳格式就回 null，bot 不回應 */
export function parseText(text: string, today: string): Parsed | null {
  const trimmed = text.trim();
  if (Object.hasOwn(COMMANDS, trimmed)) return COMMANDS[trimmed];

  let method: Method | undefined;
  const tokens = trimmed.split(/\s+/).filter((token) => {
    const found = METHOD_WORDS.get(token);
    if (found) method = found;
    return !found;
  });

  const last = tokens.at(-1) ?? '';
  const rest = tokens.slice(0, -1);
  let amount = parseAmount(last);

  if (amount === null) {
    const glued = GLUED_AMOUNT.exec(last);
    if (!glued) return null;
    amount = parseAmount(glued[2]);
    if (amount === null) return null;
    rest.push(glued[1]);
  }

  const date = rest.length > 1 ? resolveDate(rest[0], today) : null;
  const noteTokens = date ? rest.slice(1) : rest;
  if (noteTokens.length === 0) return null;

  const note = Array.from(noteTokens.join(' ')).slice(0, NOTE_MAX).join('');
  return { type: 'draft', draft: { note, amount, date: date ?? today, method } };
}

/** LINE 的位置訊息；分享目前位置時 title 常是「位置資訊」這種通稱，或乾脆沒有 */
export interface SharedLocation {
  latitude: number;
  longitude: number;
  title?: string;
  address?: string;
}

const PLACE_NAME_MAX = 20;
const GENERIC_TITLES = new Set(['位置資訊', '位置訊息', '位置', '目前位置', '我的位置', 'Location', 'location', '位置情報']);

const clipName = (s: string) =>
  Array.from(s).length > PLACE_NAME_MAX ? `${Array.from(s).slice(0, PLACE_NAME_MAX - 1).join('')}…` : s;

/** 卡片上寫「找『○○』附近的店」用的名字：店名或地標優先，沒有就用地址去掉郵遞區號與國名 */
export function placeName({ title, address }: Pick<SharedLocation, 'title' | 'address'>): string {
  const name = title?.trim();
  if (name && !GENERIC_TITLES.has(name)) return clipName(name);
  const street = (address ?? '')
    .trim()
    .replace(/^\d{3,6}\s*/, '')
    .replace(/^(台灣|臺灣)\s*/, '')
    .replace(/^\d{3,6}\s*/, '');
  return street ? clipName(street) : '你傳的位置';
}

/** 傳位置＝在那附近找吃的，先回「想吃什麼？」讓人挑；台灣以外回 null */
export function parseLocation(location: SharedLocation): OutingStep | null {
  if (!Number.isFinite(location.latitude) || !Number.isFinite(location.longitude)) return null;
  const p: [number, number] = [Number(location.latitude.toFixed(5)), Number(location.longitude.toFixed(5))];
  if (!inTaiwan(p)) return null;
  return { s: 'eat', c: 'cafe', p, n: placeName(location), o: 0 };
}
