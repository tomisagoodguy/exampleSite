/**
 * 📴 離線看行程的純邏輯：挑出某幾天的行程與懶人包、寫成文字。
 * 網頁（src/apps/adventure-map/offline.ts，存進手機給沒訊號時看）與 LINE（offline.ts，「離線行程」回一則文字留在聊天室）
 * 都 import 這支，所以這裡不能有執行期的 import，只能 import type。
 *
 * 「那天的計畫」跟雨天 B 計畫、出發前檢查（rain.ts loadPlans）同一套：
 * 行程裡那天定案（confirmed）的地點＋那天的 dating_map_outing_log裡按過「👍 就去這條」的懶人包（plannedLogs；只是推薦過、喜歡、收藏的不算）。
 * 這裡多收那天已打卡（done）的站，出門途中打了卡也還在離線版裡
 */

export interface OfflinePlaceRow {
  id: number;
  name: string;
  category: string;
  status: string;
  visit_date?: string | null;
  sort_order?: number | null;
  lat: number | null;
  lng: number | null;
  address?: string | null;
  note?: string | null;
  mrt_station?: string | null;
  is_indoor?: boolean | null;
}

export interface OfflineGuideRow {
  id: number;
  title: string;
  summary: string | null;
  stops: {
    seq: number;
    place_id: number | null;
    label: string;
    time_text: string | null;
    transit: string | null;
    tip: string | null;
    must_try: string | null;
    cost: string | null;
  }[];
}

export interface OfflineLogRow {
  id: number;
  guide_id: number;
  target_date: string;
  /** 按「👍 就去這條」的時間；null＝只是推薦過 */
  picked_at: string | null;
  /** 這筆是按「換一個」換來的：換掉了哪一筆 */
  replaced_log_id: number | null;
  /** 出遊回饋；'skipped'＝沒去（LINE 週一的按鈕、網頁「今天沒去」） */
  feedback: string | null;
}

export interface OfflinePlace {
  id: number;
  name: string;
  category: string;
  done: boolean;
  note: string | null;
  address: string | null;
  mrt: string | null;
  lat: number | null;
  lng: number | null;
}

export interface OfflineStop {
  label: string;
  /** 連到的地點；沒連（例如「搭公車」）是 null */
  placeId: number | null;
  /** 那個地點這天打過卡（done 且 visit_date＝這天）；早就去過的不算 */
  done: boolean;
  /** 以前就打過卡的地點（不是這天）；兩邊都不能再打一次卡（LINE 會回「已經打過卡了」），只照順序看 */
  doneBefore: boolean;
  time: string | null;
  transit: string | null;
  tip: string | null;
  mustTry: string | null;
  cost: string | null;
  /** 有連到地點才有：地址與座標（開地圖用） */
  address: string | null;
  lat: number | null;
  lng: number | null;
}

export interface OfflineGuide {
  id: number;
  /** 因為按過「👍 就去這條」才列進來的那筆出遊紀錄；照行程配到的沒有 */
  logId?: number;
  title: string;
  summary: string | null;
  stops: OfflineStop[];
}

export interface OfflineDay {
  date: string;
  places: OfflinePlace[];
  guides: OfflineGuide[];
}

/** 網頁存在手機裡的那一份；v 換格式時加一，讀到舊的就當沒有 */
export interface OfflineSnapshot {
  v: 1;
  savedAt: string;
  from: string;
  days: OfflineDay[];
}

export const OFFLINE_SNAPSHOT_VERSION = 1;
/** 從今天起存幾天（含今天） */
export const OFFLINE_DAYS = 7;
/** LINE 一則文字最多 5000 字，留一點餘裕 */
const TEXT_MAX = 4800;

const CATEGORY_EMOJI: Record<string, string> = {
  food: '🍜',
  cafe: '☕',
  shop: '🛍️',
  walk: '🚶',
  museum: '🏛️',
  diy: '🎨',
  scenery: '🏞️',
  stay: '🏨',
  quest: '🏆',
};

const utcDay = (date: string) => Date.parse(`${date}T00:00:00Z`);
export const offlineAddDays = (date: string, days: number) => new Date(utcDay(date) + days * 86_400_000).toISOString().slice(0, 10);
const weekday = (date: string) => '日一二三四五六'[new Date(utcDay(date)).getUTCDay()];
export const offlineDayLabel = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${weekday(date)}）`;

const clean = (s: string | null | undefined) => {
  const t = (s ?? '').trim();
  return t ? t : null;
};

/** plannedLogs 要讀的欄位，網頁、LINE、雨天檢查都用這組 */
export const PLAN_LOG_COLUMNS = 'id,guide_id,target_date,picked_at,replaced_log_id,feedback';

/**
 * 哪些出遊紀錄算「那天的計畫」：只有按過「👍 就去這條」的。問過「去哪玩」、每日與每週推播都會留紀錄，但沒選就不算。
 * 選了之後又「換一個」、而且選定換來的那條，原本那條就不算（中間換過好幾次也一樣）；換了但沒選定，還是照原本選的。
 * 回答過「沒去」的也不算
 */
export function plannedLogs<T extends OfflineLogRow>(logs: T[]): T[] {
  const byId = new Map(logs.map((l) => [l.id, l]));
  const dropped = new Set<number>();
  for (const log of logs) {
    if (!log.picked_at) continue;
    const seen = new Set([log.id]);
    for (let prev = log.replaced_log_id; prev != null && !seen.has(prev); prev = byId.get(prev)?.replaced_log_id ?? null) {
      seen.add(prev);
      dropped.add(prev);
    }
  }
  return logs.filter((l) => l.picked_at && l.feedback !== 'skipped' && !dropped.has(l.id));
}

function toStop(s: OfflineGuideRow['stops'][number], placeById: Map<number, OfflinePlaceRow>, date: string): OfflineStop {
  const p = s.place_id != null ? placeById.get(s.place_id) : undefined;
  return {
    label: s.label,
    placeId: s.place_id ?? null,
    done: p?.status === 'done' && p.visit_date === date,
    doneBefore: p?.status === 'done' && p.visit_date !== date,
    time: clean(s.time_text),
    transit: clean(s.transit),
    tip: clean(s.tip),
    mustTry: clean(s.must_try),
    cost: clean(s.cost),
    address: clean(p?.address),
    lat: p?.lat ?? null,
    lng: p?.lng ?? null,
  };
}

function toGuide(g: OfflineGuideRow, placeById: Map<number, OfflinePlaceRow>, date: string): OfflineGuide {
  return {
    id: g.id,
    title: g.title,
    summary: clean(g.summary),
    stops: [...g.stops].sort((a, b) => a.seq - b.seq).map((s) => toStop(s, placeById, date)),
  };
}

/**
 * from 起 count 天裡有計畫的日子（沒排的日子不列）。
 * places 給全部地點即可（懶人包各站要用地址與座標），logs 先用 plannedLogs 挑出選定的
 */
export function pickOfflineDays(input: {
  from: string;
  count?: number;
  places: OfflinePlaceRow[];
  guides: OfflineGuideRow[];
  logs: OfflineLogRow[];
}): OfflineDay[] {
  const count = input.count ?? OFFLINE_DAYS;
  const last = offlineAddDays(input.from, count - 1);
  const placeById = new Map(input.places.map((p) => [p.id, p]));
  const guideById = new Map(input.guides.map((g) => [g.id, g]));
  const guidePlaceIds = (g: OfflineGuideRow) => [...new Set(g.stops.flatMap((s) => (s.place_id != null ? [s.place_id] : [])))];

  const days: OfflineDay[] = [];
  for (let date = input.from; date <= last; date = offlineAddDays(date, 1)) {
    const dayPlaces = input.places
      .filter((p) => p.visit_date === date && (p.status === 'confirmed' || p.status === 'done'))
      .sort((a, b) => (a.sort_order ?? Number.MAX_SAFE_INTEGER) - (b.sort_order ?? Number.MAX_SAFE_INTEGER) || a.id - b.id);
    const dayIds = new Set(dayPlaces.map((p) => p.id));
    const guideIds: number[] = [];

    if (dayPlaces.length) {
      // 行程大多是照某條懶人包排的：那條的時段、交通、小提醒一起帶走（門檻同 rain.ts loadPlans）
      const best = input.guides
        .map((g) => ({ g, hit: guidePlaceIds(g).filter((id) => dayIds.has(id)).length }))
        .sort((a, b) => b.hit - a.hit)[0];
      if (best && best.hit >= Math.max(1, Math.ceil(dayPlaces.length / 2))) guideIds.push(best.g.id);
    }
    for (const log of input.logs) {
      if (log.target_date === date && guideById.has(log.guide_id) && !guideIds.includes(log.guide_id)) guideIds.push(log.guide_id);
    }
    if (!dayPlaces.length && !guideIds.length) continue;

    days.push({
      date,
      places: dayPlaces.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        done: p.status === 'done',
        note: clean(p.note),
        address: clean(p.address),
        mrt: clean(p.mrt_station),
        lat: p.lat,
        lng: p.lng,
      })),
      guides: guideIds.map((id) => {
        const log = input.logs.find((l) => l.target_date === date && l.guide_id === id);
        return { ...toGuide(guideById.get(id)!, placeById, date), ...(log ? { logId: log.id } : {}) };
      }),
    });
  }
  return days;
}

/** 開 Google 地圖的網址（手機有下載離線地圖時沒訊號也能開）；沒座標用地址，都沒有回 null */
export function offlineMapUrl(x: { lat: number | null; lng: number | null; address?: string | null; name?: string }): string | null {
  if (x.lat != null && x.lng != null) return `https://www.google.com/maps/search/?api=1&query=${x.lat},${x.lng}`;
  const q = clean(x.address);
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null;
}

/** 開 Google 地圖導航到這裡 */
export function offlineNavUrl(x: { lat: number | null; lng: number | null; address?: string | null }): string | null {
  if (x.lat != null && x.lng != null) return `https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lng}`;
  const q = clean(x.address);
  return q ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}` : null;
}

function stopLines(s: OfflineStop, i: number): string[] {
  const head = `${i + 1}. ${s.time ? `${s.time} ` : ''}${s.label}`;
  const out = [head];
  if (s.transit) out.push(`   🚌 ${s.transit}`);
  if (s.mustTry) out.push(`   ⭐ ${s.mustTry}`);
  if (s.tip) out.push(`   💡 ${s.tip}`);
  if (s.cost) out.push(`   💰 ${s.cost}`);
  if (s.address) out.push(`   📍 ${s.address}`);
  return out;
}

/** 一天的行程與懶人包寫成純文字（LINE 回覆、網頁「📋 複製文字」共用） */
export function offlineDayText(day: OfflineDay): string {
  const lines: string[] = [`📴 ${offlineDayLabel(day.date)} 離線行程`];

  if (day.places.length) {
    lines.push('', '🧭 行程');
    day.places.forEach((p, i) => {
      lines.push(`${i + 1}. ${CATEGORY_EMOJI[p.category] ?? '📍'} ${p.name}${p.done ? '（✅ 去過了）' : ''}`);
      if (p.note) lines.push(`   📝 ${p.note}`);
      if (p.mrt) lines.push(`   🚇 ${p.mrt}`);
      if (p.address) lines.push(`   📍 ${p.address}`);
    });
  }

  for (const g of day.guides) {
    lines.push('', `📚 ${g.title}`);
    if (g.summary) lines.push(g.summary);
    g.stops.forEach((s, i) => lines.push(...stopLines(s, i)));
  }

  const text = lines.join('\n');
  return text.length > TEXT_MAX ? `${text.slice(0, TEXT_MAX - 20).trimEnd()}\n…（太長，後面省略）` : text;
}

/**
 * LINE「離線行程」要回哪一天：有指定就用那天；沒指定用今天起第一個有計畫的日子。
 * others＝同一個範圍裡其他有計畫的日子（提示再打一次）
 */
export function offlineTarget(days: OfflineDay[], asked: string | null): { day: OfflineDay | null; others: string[] } {
  const day = asked ? days.find((d) => d.date === asked) ?? null : days[0] ?? null;
  return { day, others: days.filter((d) => d !== day).map((d) => d.date) };
}

/** LINE 回覆全文：沒有計畫時說怎麼排 */
export function offlineReplyText(days: OfflineDay[], asked: string | null): string {
  const { day, others } = offlineTarget(days, asked);
  if (!day) {
    return asked
      ? `${offlineDayLabel(asked)} 還沒有排行程，也沒有選好的懶人包。\n在網頁按「📅 照這個排行程」，或在 LINE 按「👍 就去這條」，再打一次「離線行程」。`
      : `這 ${OFFLINE_DAYS} 天還沒有排行程，也沒有選好的懶人包。\n在網頁按「📅 照這個排行程」，或在 LINE 按「👍 就去這條」，再打一次「離線行程」。`;
  }
  const tail = ['', '這則訊息留在聊天室裡，山上沒訊號也翻得到。網頁打開過一次也會自動存一份。'];
  if (others.length) tail.push(`${others.map(offlineDayLabel).join('、')} 也有排，打「離線行程 ${offlineDayLabel(others[0]).replace(/（.）$/, '')}」看那天。`);
  const body = offlineDayText(day);
  const extra = tail.join('\n');
  return body.length + extra.length + 1 > TEXT_MAX ? body : `${body}\n${extra}`;
}

// ───────────────────────── 🎒 旅途中：今天走到哪、下一站 ─────────────────────────

export interface TripStep {
  name: string;
  /** 可以打卡的地點；null＝沒連到地點的站（交通、集合），不能打卡，只照順序算 */
  placeId: number | null;
  done: boolean;
  time: string | null;
  transit: string | null;
  tip: string | null;
  mustTry: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
}

/**
 * 今天要照哪個順序走：有排行程就照行程（站序同 🧭 行程），各站補上懶人包同一個地點的時段、交通、小提醒；
 * 只有選好的懶人包就照第一條懶人包的站序
 */
export function tripSteps(day: OfflineDay): { title: string; steps: TripStep[] } {
  if (day.places.length) {
    const byPlace = new Map<number, OfflineStop>();
    for (const g of day.guides) for (const s of g.stops) if (s.placeId != null && !byPlace.has(s.placeId)) byPlace.set(s.placeId, s);
    return {
      title: day.guides[0]?.title ?? '今天的行程',
      steps: day.places.map((p) => {
        const s = byPlace.get(p.id);
        return {
          name: p.name,
          placeId: p.id,
          done: p.done,
          time: s?.time ?? null,
          transit: s?.transit ?? null,
          tip: s?.tip ?? p.note,
          mustTry: s?.mustTry ?? null,
          address: p.address ?? s?.address ?? null,
          lat: p.lat,
          lng: p.lng,
        };
      }),
    };
  }
  const g = day.guides[0];
  if (!g) return { title: '今天的行程', steps: [] };
  return {
    title: g.title,
    steps: g.stops.map((s) => ({
      name: s.label,
      placeId: s.doneBefore ? null : s.placeId,
      done: s.done,
      time: s.time,
      transit: s.transit,
      tip: s.tip,
      mustTry: s.mustTry,
      address: s.address,
      lat: s.lat,
      lng: s.lng,
    })),
  };
}

/** 下一站＝最後一個打過卡的站的下一站（中間沒連地點的站也照順序走）；全部走完回 steps.length */
export function nextStepIndex(steps: TripStep[]): number {
  let last = -1;
  steps.forEach((s, i) => {
    if (s.done) last = i;
  });
  return last + 1;
}

/** 「🏁 到了」可以按的站：下一站起還沒打卡、連到地點的前 max 站（中間有站沒去就直接按後面那站） */
export function arriveChoices(steps: TripStep[], max = 3): { index: number; placeId: number; name: string }[] {
  const out: { index: number; placeId: number; name: string }[] = [];
  for (let i = nextStepIndex(steps); i < steps.length && out.length < max; i++) {
    const s = steps[i];
    if (!s.done && s.placeId != null) out.push({ index: i, placeId: s.placeId, name: s.name });
  }
  return out;
}

/** 還沒打卡只知道「選了這條」，不代表出門了；打過一站才說出遊中。網頁與 LINE 共用 */
export const tripDayStatus = (steps: TripStep[]): string => (steps.some((s) => s.done) ? '出遊中' : '選好的路線');

/** LINE「下一站」與網頁旅途中首頁共用的文字 */
export function tripDayText(day: OfflineDay): string {
  const { title, steps } = tripSteps(day);
  const next = nextStepIndex(steps);
  const doneCount = steps.filter((s) => s.done).length;
  const lines = [`🎒 ${offlineDayLabel(day.date)} ${tripDayStatus(steps)}：${title}`];
  if (!steps.length) return lines.join('\n');
  if (next >= steps.length) {
    lines.push('', `🏠 ${steps.length} 站都走完了！打卡時寫的心得會留在網頁 🧭 行程的「去過了」，就是今天的回憶。`);
  } else {
    lines.push(`走了 ${doneCount}／${steps.length} 站`, '');
    const n = steps[next];
    lines.push(`👉 下一站：${n.time ? `${n.time} ` : ''}${n.name}`);
    if (n.transit) lines.push(`   🚌 ${n.transit}`);
    if (n.mustTry) lines.push(`   ⭐ ${n.mustTry}`);
    if (n.tip) lines.push(`   💡 ${n.tip}`);
    if (n.address) lines.push(`   📍 ${n.address}`);
    const nav = offlineNavUrl(n);
    if (nav) lines.push(`   🧭 ${nav}`);
  }
  lines.push('');
  steps.forEach((s, i) => lines.push(`${s.done ? '✅' : i === next ? '👉' : '⬜'} ${i + 1}. ${s.time ? `${s.time} ` : ''}${s.name}`));
  if (next < steps.length) lines.push('', '到了就按下面「🏁 到了」打卡，下一站會往後跳；心得可以到網頁 🧭 行程補上。');
  return lines.join('\n');
}
