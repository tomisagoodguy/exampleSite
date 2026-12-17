/**
 * 🧭 誠實提醒：主動點出「實際跟想的不一樣」的地方，排行程時自動多抓時間。
 * 想法來自 repo 裡的 travel-guide-html skill（Honest Calibration：官方說 1 小時實際要 1.5 倍、熱門的假日要排隊、
 * 「免費」常要先預約）與 trip-review skill 的行程密度檢查。
 * 純計算、不查 API、不推播；🩺 健檢、一句話排一天、懶人包「📖 詳細」（LINE）與網頁懶人包每站共用這一支。
 * 判斷只看手上的文字：地點名稱與分類、地點備註、懶人包小提醒／必點／花費，以及美食名單徽章（有查的地方才有）。
 */
import { LONG_WEEKENDS, type LongWeekend } from './lightup-rules.ts';

/** busy＝週末或國定連假；weekday＝平日；null＝沒有日期（例如只是看懶人包） */
export type DayKind = 'busy' | 'weekday' | null;

export type HonestKey = 'book' | 'free-book' | 'walk-in' | 'queue' | 'crowd' | 'trail';

export interface HonestNote {
  key: HonestKey;
  /** 一句話，不含站名 */
  text: string;
  /** 排行程要多抓幾分鐘 */
  extra: number;
}

export interface HonestInput {
  name: string;
  category?: string | null;
  /** 備註、小提醒、必點、花費等原文 */
  texts?: (string | null | undefined)[];
  /** 美食名單徽章（米其林、必比登…） */
  badges?: string[];
  /** 這站原本估待多久；步道用來算多抓幾分 */
  baseMinutes?: number;
}

/** 一站最多多抓幾分鐘，避免一天被推到半夜 */
export const HONEST_EXTRA_MAX = 60;

const NO_BOOK_RE = /不用(?:先)?(?:預約|訂位)|免預約|免訂位|不需(?:要)?(?:預約|訂位)|無需(?:預約|訂位)|現場(?:直接)?入場/;
const WALK_IN_RE = /不(?:接受|開放|能|收|提供)(?:預約|訂位)|不可(?:預約|訂位)|無法(?:預約|訂位)|只能現場/;
const BOOK_RE = /訂位|預約|預訂|報名|購票|買票|線上登記|限量|名額|額滿|梯次/;
const FREE_RE = /免費|免門票|不用錢|不收費|免入場費/;
const QUEUE_RE = /排隊|大排長龍|一位難求|候位|排很久|人潮|爆滿|搶手|秒殺|要等/;
const QUEUE_BADGE = /必比登|黃仁勳|500/;
const BOOK_BADGE = /米其林/;
/** 假日一定人多的地方：老街夜市商圈、花季、樂園、北部熱門景點 */
const CROWD_RE = /老街|夜市|商圈|燈會|燈節|花季|花海|櫻花|賞櫻|海芋|繡球|桐花|動物園|樂園|觀光工廠|九份|十分|平溪|101/;
/** 走起來常比官方寫的久：步道、古道、登山、瀑布 */
const TRAIL_RE = /步道|古道|登山|健行|稜線|瀑布|親山/;
const TRAIL_CATEGORIES = new Set(['scenery', 'walk']);
/** 名字有這些就不是走路行程 */
const NOT_TRAIL_RE = /夜景|咖啡|餐|纜車/;

const round5 = (n: number) => Math.round(n / 5) * 5;

/** 週六日或國定連假＝busy */
export function dayKind(date: string | null | undefined, table: readonly LongWeekend[] = LONG_WEEKENDS): DayKind {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [y, m, d] = date.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (dow === 0 || dow === 6) return 'busy';
  return table.some((w) => date >= w.start && date <= w.end) ? 'busy' : 'weekday';
}

/** 一站的誠實提醒；沒有就是空陣列 */
export function honestNotes(input: HonestInput, day: DayKind): HonestNote[] {
  const text = (input.texts ?? []).filter((t): t is string => !!t).join('\n');
  const badges = input.badges ?? [];
  const category = input.category ?? '';
  const notes: HonestNote[] = [];

  const walkIn = WALK_IN_RE.test(text);
  const noBook = NO_BOOK_RE.test(text) || walkIn;
  const queueHit = walkIn || QUEUE_RE.test(text) || badges.some((b) => QUEUE_BADGE.test(b));

  if (!noBook) {
    const bookText = BOOK_RE.test(text);
    // 「免費」跟「預約」要在同一句才算（「水上活動要預約；免費散步」不算）
    const freeBook = text.split(/[；;。\n]/).some((c) => FREE_RE.test(c) && BOOK_RE.test(c));
    if (freeBook) {
      notes.push({ key: 'free-book', text: '免費但要先預約或報名', extra: 0 });
    } else if (bookText || badges.some((b) => BOOK_BADGE.test(b)) || category === 'diy') {
      notes.push({ key: 'book', text: category === 'diy' && !bookText ? '體驗多半要先預約' : '要先預約或訂位', extra: 0 });
    }
  }

  if (queueHit) {
    const lead = walkIn ? '不收訂位，要現場排' : '';
    if (day === 'busy') notes.push({ key: walkIn ? 'walk-in' : 'queue', text: `${lead || '假日常排隊'}，多抓 30 分`, extra: 30 });
    else if (day === 'weekday') notes.push({ key: walkIn ? 'walk-in' : 'queue', text: `${lead || '可能要排隊'}，多抓 15 分`, extra: 15 });
    else notes.push({ key: walkIn ? 'walk-in' : 'queue', text: lead || '熱門，假日常要排隊', extra: 0 });
  }

  if (CROWD_RE.test(input.name) && !queueHit) {
    if (day === 'busy') notes.push({ key: 'crowd', text: '假日人多，走路和找車位多抓 20 分', extra: 20 });
    else if (day === null) notes.push({ key: 'crowd', text: '假日人很多，平日去比較好逛', extra: 0 });
  }

  if (TRAIL_CATEGORIES.has(category) && TRAIL_RE.test(input.name) && !NOT_TRAIL_RE.test(input.name)) {
    const extra = input.baseMinutes ? Math.min(45, round5(input.baseMinutes * 0.5)) : 0;
    notes.push({
      key: 'trail',
      text: extra ? `官方寫的步行時間通常要多 5 成，多抓 ${extra} 分` : '官方寫的步行時間通常要多抓 5 成',
      extra,
    });
  }
  return notes;
}

/** 這站總共多抓幾分（有上限） */
export function honestExtra(notes: HonestNote[]): number {
  return Math.min(HONEST_EXTRA_MAX, notes.reduce((s, n) => s + n.extra, 0));
}

/** 一行字：「🧭 要先預約或訂位・假日常排隊，多抓 30 分」；沒有提醒回空字串 */
export function honestLine(notes: HonestNote[]): string {
  return notes.length ? `🧭 ${notes.map((n) => n.text).join('・')}` : '';
}

/** 懶人包的一站（沒有日期）：網頁懶人包每站與 LINE「📖 詳細」用同一支，只看這站的原文與地點名稱、分類 */
export function guideStopHonest(stop: {
  label: string;
  tip?: string | null;
  must_try?: string | null;
  cost?: string | null;
  place?: { name: string; category: string } | null;
}): HonestNote[] {
  return honestNotes(
    { name: stop.place?.name ?? stop.label, category: stop.place?.category ?? null, texts: [stop.tip, stop.must_try, stop.cost] },
    null
  );
}
