/**
 * 🚧 出發前檢查的封閉與路況：純邏輯（解析、哪天適用、跟行程的站配對），不打網路，測試直接 import。
 * 來源：
 *   - 林業保育署 台灣山林悠遊網「步道路況」（只列有狀況的步道：暫停開放／部分封閉／注意）
 *   - 林業保育署「開休園資訊」（國家森林遊樂區等園區的開園、休園、每週開放日）
 *   - 公路局 省道即時路況事件（TDX `v1/Traffic/RoadEvent/LiveEvent/Highway`，要 TDX 金鑰）
 * 抓資料在 closures.ts；結果寫進 nightcheck-core.ts 的 NightClosure，LINE 與網頁用同一段文字。
 */
import type { NightClosure } from './nightcheck-core.ts';

type Row = Record<string, unknown>;
const o = (v: unknown): Row => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Row) : {});
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
/** 欄位名稱大小寫不一定（農業部版是 Title、悠遊網是 TITLE），兩種都試 */
const pick = (r: Row, ...keys: string[]) => {
  for (const k of keys) {
    const v = str(r[k]);
    if (v) return v;
  }
  return '';
};

/** 「20270701」「2027/07/01」「2027-07-01T08:00」→「2027-07-01」；看不懂回 null */
export function isoDate(s: string | null | undefined): string | null {
  const m = /(\d{4})[-/.]?(\d{1,2})[-/.]?(\d{1,2})/.exec(s ?? '');
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** 名稱比對用：臺→台、去掉空白與括號裡的字 */
export function normName(s: string): string {
  return s.replace(/臺/g, '台').replace(/[（(][^）)]*[）)]/g, '').replace(/\s+/g, '');
}

/** 步道名稱去掉「步道／古道」這類字尾，剩下的地名拿來比對（「金瓜寮魚蕨步道」→「金瓜寮魚蕨」） */
export function trailCore(name: string): string {
  return normName(name).replace(/(國家)?(自然|森林|登山|景觀|生態|環山|健行|親山)?(步道|古道)(系統|群)?$/, '');
}

/** 園區名稱去掉「國家森林遊樂區」這類字尾（「內洞國家森林遊樂區」→「內洞」） */
export function parkCore(name: string): string {
  return normName(name).replace(/(國家)?(森林遊樂區|自然教育中心|森林園區|遊樂區)$/, '');
}

const short = (s: string, n = 40) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

// ───────────────────────── 步道 ─────────────────────────

export interface TrailNotice {
  id: string;
  trail: string;
  /** 暫停開放／部分封閉／注意… */
  status: string;
  text: string;
  /** 公告的封閉開始日 */
  from: string | null;
  /** 預計重新開放日 */
  until: string | null;
  branch: string;
}

/** 悠遊網 OpenStatus/Trail（closedate＝開始封閉、opendate＝預計開放）與農業部版都吃 */
export function parseTrailNotices(body: unknown): TrailNotice[] {
  if (!Array.isArray(body)) return [];
  return body.flatMap((x): TrailNotice[] => {
    const r = o(x);
    const trail = pick(r, 'TR_CNAME');
    if (!trail) return [];
    return [{
      id: pick(r, 'TRAILID'),
      trail,
      status: pick(r, 'TR_TYP') || '注意',
      text: pick(r, 'TITLE', 'Title', 'CONTENT', 'content'),
      from: isoDate(pick(r, 'closedate', 'CLOSEDATE')) ?? isoDate(pick(r, 'ANN_DATE')),
      until: isoDate(pick(r, 'opendate', 'OPENDATE', 'oepndate')),
      branch: pick(r, 'DEP_NAME'),
    }];
  });
}

/** 那天還在封閉期間（開始日以前不算、預計開放日當天起不算） */
export function trailApplies(n: TrailNotice, date: string): boolean {
  if (n.from && n.from > date) return false;
  if (n.until && n.until <= date) return false;
  return true;
}

/** 行程的站名有沒有就是這條步道：站名含步道全名，或含去掉字尾後至少 3 個字的地名 */
export function trailMatches(stopName: string, trail: string): boolean {
  const s = normName(stopName);
  const full = normName(trail);
  if (!s || !full) return false;
  if (s.includes(full)) return true;
  const core = trailCore(trail);
  if (core.length >= 3 && s.includes(core)) return true;
  // 站名比較短、本身就是步道名（「魚蕨步道」對「金瓜寮魚蕨步道」）
  return /(步道|古道)$/.test(s) && s.length >= 4 && full.includes(s);
}

const TRAIL_SEVERITY: Record<string, NightClosure['level']> = { 暫停開放: 'closed', 封閉: 'closed', 部分封閉: 'partial' };

export function trailClosures(stopNames: string[], notices: TrailNotice[], date: string): NightClosure[] {
  const out: NightClosure[] = [];
  const seen = new Set<string>();
  for (const n of notices) {
    if (!trailApplies(n, date) || seen.has(n.trail)) continue;
    const stop = stopNames.find((s) => trailMatches(s, n.trail));
    if (!stop) continue;
    seen.add(n.trail);
    out.push({
      kind: 'trail',
      level: TRAIL_SEVERITY[n.status] ?? 'note',
      name: n.trail,
      stop,
      status: n.status,
      detail: n.text ? short(n.text) : null,
      until: n.until,
      source: '林業保育署',
    });
  }
  return out;
}

// ───────────────────────── 森林遊樂區開休園 ─────────────────────────

export interface ParkStatus {
  name: string;
  open: boolean;
  from: string | null;
  until: string | null;
  /** 每週開放的星期（0＝週日）；沒寫＝每天 */
  weekDays: number[] | null;
}

export function parseParkStatus(body: unknown): ParkStatus[] {
  if (!Array.isArray(body)) return [];
  return body.flatMap((x): ParkStatus[] => {
    const r = o(x);
    const name = pick(r, 'RA_name', 'RA_NAME');
    if (!name) return [];
    const days = pick(r, 'WEEK_DAYS')
      .split(/[,，\s]+/)
      .filter((d) => /^[0-6]$/.test(d))
      .map(Number);
    return [{
      name,
      open: !/休園|關閉|封閉|暫停/.test(pick(r, 'open', 'OPEN')),
      from: isoDate(pick(r, 'closedt', 'CLOSEDT')),
      until: isoDate(pick(r, 'opendt', 'OPENDT', 'oepndt')),
      weekDays: days.length ? days : null,
    }];
  });
}

const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

/** 那天有沒有開：標休園且在休園期間、或那天不在每週開放日 */
export function parkClosedReason(p: ParkStatus, date: string): string | null {
  if (!p.open && !(p.from && p.from > date) && !(p.until && p.until <= date)) {
    return p.until ? `休園，預計 ${Number(p.until.slice(5, 7))}/${Number(p.until.slice(8, 10))} 開園` : '公告休園';
  }
  if (p.weekDays && !p.weekDays.includes(weekday(date))) return `每週${WEEK[weekday(date)]}休園`;
  return null;
}

const PARK_CATEGORIES = new Set(['scenery', 'walk', 'stay', 'museum', 'diy']);

/** 站名含園區地名（至少 2 個字），而且看得出是同一個園區：站名有森林／遊樂區，或是風景、散步、住宿類 */
export function parkMatches(stop: { name: string; category?: string | null }, park: string): boolean {
  const s = normName(stop.name);
  const full = normName(park);
  if (s.includes(full)) return true;
  const core = parkCore(park);
  if (core.length < 2 || !s.includes(core)) return false;
  return /森林|遊樂區|自然教育/.test(s) || PARK_CATEGORIES.has(stop.category ?? '');
}

export function parkClosures(stops: { name: string; category?: string | null }[], parks: ParkStatus[], date: string): NightClosure[] {
  const out: NightClosure[] = [];
  for (const p of parks) {
    const why = parkClosedReason(p, date);
    if (!why) continue;
    const stop = stops.find((s) => parkMatches(s, p.name));
    if (!stop) continue;
    out.push({ kind: 'park', level: 'closed', name: p.name, stop: stop.name, status: '休園', detail: why, until: p.until, source: '林業保育署' });
  }
  return out;
}

// ───────────────────────── 省道路況 ─────────────────────────

export interface RoadEvent {
  id: string;
  road: string;
  title: string;
  text: string;
  points: { lat: number; lng: number }[];
  from: string | null;
  until: string | null;
}

/** WKT「POINT(121.5 25.0)」「LINESTRING(121.5 25.0, 121.6 25.1)」→ 座標；抽樣到最多 50 點 */
export function wktPoints(wkt: string): { lat: number; lng: number }[] {
  const pts: { lat: number; lng: number }[] = [];
  for (const m of wkt.matchAll(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)) {
    const lng = Number(m[1]);
    const lat = Number(m[2]);
    if (lat > 20 && lat < 27 && lng > 117 && lng < 123) pts.push({ lat, lng });
  }
  const step = Math.max(1, Math.ceil(pts.length / 50));
  return pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
}

/** TDX LiveEvent：{ LiveEvents: [{ EventID, EventTitle, Description, Positions, Location, EffectiveTime, ExpireTime… }] } */
export function parseRoadEvents(body: unknown): RoadEvent[] {
  const list = Array.isArray(body) ? body : (o(body).LiveEvents ?? o(body).liveEvents);
  if (!Array.isArray(list)) return [];
  return list.flatMap((x): RoadEvent[] => {
    const r = o(x);
    const loc = o(r.Location);
    const road = Object.values(loc).map((v) => pick(o(v), 'Road', 'RoadName')).find(Boolean) ?? '';
    const points = wktPoints(pick(r, 'Positions', 'Position', 'Geometry'));
    if (!points.length) return [];
    const impact = pick(o(r.Impact), 'Description');
    return [{
      id: pick(r, 'EventID'),
      road,
      title: pick(r, 'EventTitle'),
      text: [pick(r, 'Description'), impact].filter(Boolean).join('；'),
      points,
      from: isoDate(pick(r, 'EffectiveTime', 'StartTime')),
      until: isoDate(pick(r, 'ExpireTime', 'EndTime', 'ExpectedEndTime')),
    }];
  });
}

/** 只留會影響去程的：封閉、阻斷、中斷、坍方、管制（施工單線、車禍這類不列） */
const ROAD_BLOCK_RE = /封閉|阻斷|中斷|坍方|土石流|路基流失|禁止通行|暫停通行|交通管制|預警性封路/;

export function roadBlocks(e: RoadEvent): boolean {
  return ROAD_BLOCK_RE.test(`${e.title}${e.text}`);
}

export function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 路段離行程的站多近才列 */
export const ROAD_KM = 5;
const ROAD_MAX = 3;

export function roadClosures(
  stops: { name: string; lat: number | null; lng: number | null }[],
  events: RoadEvent[],
  date: string,
): NightClosure[] {
  const located = stops.filter((s): s is { name: string; lat: number; lng: number } => s.lat != null && s.lng != null);
  if (!located.length) return [];
  const hits = events
    .filter((e) => roadBlocks(e) && !(e.from && e.from > date) && !(e.until && e.until < date))
    .flatMap((e) => {
      let best: { stop: string; km: number } | null = null;
      for (const s of located) {
        for (const p of e.points) {
          const km = kmBetween(s, p);
          if (!best || km < best.km) best = { stop: s.name, km };
        }
      }
      return best && best.km <= ROAD_KM ? [{ e, ...best }] : [];
    })
    .sort((a, b) => a.km - b.km);
  const seen = new Set<string>();
  return hits
    .filter((h) => {
      const key = h.e.id || `${h.e.road}${h.e.title}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, ROAD_MAX)
    .map((h) => ({
      kind: 'road' as const,
      level: 'road' as const,
      name: h.e.road || h.e.title || '省道',
      stop: h.stop,
      status: `離${h.stop} ${h.km < 1 ? '不到 1' : h.km.toFixed(1)} 公里`,
      detail: short(h.e.text || h.e.title, 50) || null,
      until: h.e.until,
      source: '公路局',
    }));
}
