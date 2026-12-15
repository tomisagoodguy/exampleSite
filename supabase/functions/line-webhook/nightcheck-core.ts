/**
 * 🌙 出發前一晚檢查的純邏輯：結果格式、要不要先訂位、寫成文字。
 * LINE（nightcheck.ts）與網頁（src/apps/adventure-map/nightcheck.ts）都 import 這支，所以這裡不能有執行期的 import，
 * 只能 import type。資料由 line-webhook 算好存進 dating_map_night_checks，網頁讀同一筆
 */

export type StopState = 'open' | 'closed' | 'no-hours' | 'unknown' | 'stale';

export interface NightStop {
  name: string;
  state: StopState;
  /** 營業時間「11:00–21:00」、公休原因或停業原因 */
  note: string | null;
}

export interface NightFood {
  name: string;
  badges: string[];
  /** 離哪一站多近，例如「大稻埕碼頭 300 公尺」 */
  near: string;
  state: StopState;
  note: string | null;
  url: string;
}

export interface NightBooking {
  name: string;
  why: string;
}

export interface NightWeather {
  rainChance: number;
  rainMm: number;
  feelsMin: number;
  feelsMax: number;
  /** 會下雨（同雨天 B 計畫的規則） */
  wet: boolean;
  /** 會下雨又戶外為主＝要 B 計畫 */
  needsB: boolean;
  /** 雨停空檔「13:00–16:00」；沒有就 null */
  dry: string | null;
  pack: string | null;
}

/** 換成 B 計畫要送的資料（同 rain.ts RainSwap） */
export interface NightSwap {
  date: string;
  guide?: number;
  places?: number[];
  reset: number[];
  plan?: string;
}

export interface NightCheckPlan {
  key: string;
  title: string;
  source: 'itinerary' | 'outing';
  weather: NightWeather | null;
  stops: NightStop[];
  food: NightFood[];
  bookings: NightBooking[];
  /** 要 B 計畫時找到的室內版：標題與換過去要送的資料；網頁「📅 換成 B 計畫」用 */
  b: { title: string; swap: NightSwap | null } | null;
  /** Google 營業時間沒查到的原因（額度用完、故障）；null＝查得到 */
  hoursFailure: string | null;
}

export interface NightCheckResult {
  date: string;
  checkedAt: string;
  plans: NightCheckPlan[];
}

/** 要先訂位或預約的字眼：懶人包的小提醒、必吃、地點備註裡出現就提醒 */
const BOOKING_RE = /訂位|預約|預訂|報名|購票|買票|限量|名額|排隊|額滿/;

/** 一站要不要先訂：文字裡有關鍵字、或是 DIY 體驗（多半要預約） */
export function bookingReason(texts: (string | null | undefined)[], category: string | null | undefined): string | null {
  const hit = texts.find((t) => t && BOOKING_RE.test(t));
  if (hit) {
    const m = BOOKING_RE.exec(hit)!;
    const start = Math.max(0, m.index - 12);
    const piece = hit.slice(start, m.index + m[0].length + 12).replace(/\s+/g, ' ').trim();
    return `${start > 0 ? '…' : ''}${piece}${m.index + m[0].length + 12 < hit.length ? '…' : ''}`;
  }
  if (category === 'diy') return 'DIY 體驗多半要先預約';
  return null;
}

/** 名單店要不要先訂：米其林星級／入選建議訂位；必比登、黃仁勳、500 碗盤甜容易排隊 */
export function listedBookingReason(badges: string[]): string | null {
  if (badges.some((b) => b.includes('米其林'))) return '米其林名單，建議先訂位';
  if (badges.some((b) => /必比登|黃仁勳|500/.test(b))) return '熱門名單店，可能要排隊，早點到';
  return null;
}

const STATE_ICON: Record<StopState, string> = { open: '✅', closed: '❌', 'no-hours': '❔', unknown: '❔', stale: '⚠️' };

function stopLine(s: NightStop): string {
  if (s.state === 'closed') return `❌ ${s.name} 那天沒開${s.note ? `（${s.note}）` : ''}`;
  if (s.state === 'stale') return `⚠️ ${s.name} ${s.note ?? '可能已經歇業'}`;
  if (s.state === 'open') return `✅ ${s.name}${s.note ? ` ${s.note}` : ''}`;
  return `${STATE_ICON[s.state]} ${s.name} 營業時間沒查到`;
}

/** 這個計畫要不要特別注意：有站沒開、可能歇業或會下雨要 B 計畫 */
export function planHasIssue(p: NightCheckPlan): boolean {
  return p.stops.some((s) => s.state === 'closed' || s.state === 'stale') || p.food.some((f) => f.state === 'closed') || p.weather?.needsB === true;
}

const dayText = (date: string) => {
  const w = ['日', '一', '二', '三', '四', '五', '六'][new Date(`${date}T00:00:00Z`).getUTCDay()];
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${w}）`;
};

/** 一個計畫寫成幾行；LINE 推播與網頁面板共用 */
export function planLines(p: NightCheckPlan): string[] {
  const lines = [`📍 ${p.title}`];
  const w = p.weather;
  if (!w) lines.push('🌡 天氣查不到，出門前再看一下');
  else {
    lines.push(`${w.wet ? '🌧' : w.rainChance >= 30 ? '🌦' : '🌤'} 9–18 點降雨 ${w.rainChance}%・體感 ${w.feelsMin}–${w.feelsMax}°C`);
    if (w.needsB) {
      const b = p.b ? `室內版：「${p.b.title}」` : '附近沒找到室內版';
      lines.push(w.dry ? `☔ 戶外為主又會下雨；${w.dry} 雨可能會停。${b}` : `☔ 戶外為主又整天有雨，${b}；早上還在下雨會自動換過去`);
    }
    if (w.pack) lines.push(w.pack);
  }
  const closed = p.stops.filter((s) => s.state === 'closed' || s.state === 'stale');
  const rest = p.stops.filter((s) => s.state !== 'closed' && s.state !== 'stale');
  if (p.stops.length) lines.push(...closed.map(stopLine), ...rest.map(stopLine));
  if (p.hoursFailure) lines.push(`⚠️ ${p.hoursFailure}，營業時間這次沒確認`);
  if (p.food.length) {
    lines.push('🍜 路上的名單美食');
    for (const f of p.food) {
      const status = f.state === 'closed' ? `❌ 那天沒開${f.note ? `（${f.note}）` : ''}` : f.state === 'open' && f.note ? `✅ ${f.note}` : '';
      lines.push(`・${f.name}（${f.badges.slice(0, 1).join('')}）${f.near}${status ? ` ${status}` : ''}`);
    }
  }
  if (p.bookings.length) {
    lines.push('📞 建議先訂或先確認');
    lines.push(...p.bookings.map((b) => `・${b.name}：${b.why}`));
  }
  return lines;
}

/** 整份檢查寫成一則文字；沒有計畫回 null */
export function nightCheckText(r: NightCheckResult): string | null {
  if (!r.plans.length) return null;
  const issues = r.plans.filter(planHasIssue).length;
  const head = issues
    ? `🌙 ${dayText(r.date)} 出發前檢查：${issues} 個計畫有要注意的`
    : `🌙 ${dayText(r.date)} 出發前檢查：都沒問題`;
  const body = r.plans.flatMap((p, i) => [...(i ? [''] : []), ...planLines(p)]);
  return [head, '', ...body, '', '營業時間來自 Google 地圖、天氣來自 Open-Meteo，臨時公休還是可能有'].join('\n');
}
