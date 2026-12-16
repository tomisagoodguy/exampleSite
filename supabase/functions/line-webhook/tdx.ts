/**
 * 交通部 TDX：某個點附近的 YouBike 剩幾台、公車幾分鐘到。
 * 金鑰放 secret `TDX_CLIENT_ID`、`TDX_CLIENT_SECRET`；沒設或查不到時回覆裡說明，不會讓整則失敗。
 */

const TOKEN_URL = 'https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token';
const API = 'https://tdx.transportdata.tw/api';
const TIMEOUT_MS = 8000;
const BIKE_RADIUS_M = 500;
const BUS_RADIUS_M = 300;
const BIKE_MAX = 3;
const BUS_LINES_MAX = 8;
/** 一次最多查幾個公車站牌的到站時間，控制呼叫次數 */
const BUS_STOPS_MAX = 6;

/** 公車 StopUID 前三碼 → TDX 的 City 參數 */
export const CITY_BY_PREFIX: Record<string, string> = {
  TPE: 'Taipei', NWT: 'NewTaipei', KEE: 'Keelung', TAO: 'Taoyuan', HSZ: 'Hsinchu', HSQ: 'HsinchuCounty',
  MIA: 'MiaoliCounty', TXG: 'Taichung', CHA: 'ChanghuaCounty', NAN: 'NantouCounty', YUN: 'YunlinCounty',
  CYQ: 'ChiayiCounty', CYI: 'Chiayi', TNN: 'Tainan', KHH: 'Kaohsiung', PIF: 'PingtungCounty',
  ILA: 'YilanCounty', HUA: 'HualienCounty', TTT: 'TaitungCounty', PEN: 'PenghuCounty',
  KIN: 'KinmenCounty', LIE: 'LienchiangCounty',
};

export interface BikeInfo {
  name: string;
  meters: number;
  rent: number;
  electric: number | null;
  ret: number;
}

export interface BusInfo {
  route: string;
  stop: string;
  /** 0 正常；1 尚未發車；2 交管不停靠；3 末班車已過；4 今日未營運 */
  status: number;
  /** 幾秒後到；沒有預估時是 null */
  seconds: number | null;
}

export const tdxConfigured = (): boolean => Boolean(Deno.env.get('TDX_CLIENT_ID') && Deno.env.get('TDX_CLIENT_SECRET'));

/** token 預設一天有效；同一個 function 執行個體重複使用，提早 10 分鐘換新 */
let cached: { token: string; expires: number } | null = null;
/** YouBike 與公車同時要 token 時只換一次 */
let pending: Promise<string> | null = null;

function token(): Promise<string> {
  if (cached && cached.expires > Date.now()) return Promise.resolve(cached.token);
  pending ??= newToken().finally(() => {
    pending = null;
  });
  return pending;
}

async function newToken(): Promise<string> {
  const id = Deno.env.get('TDX_CLIENT_ID');
  const secret = Deno.env.get('TDX_CLIENT_SECRET');
  if (!id || !secret) throw new Error('TDX 金鑰未設定');
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: secret }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`TDX token HTTP ${res.status}`);
  const body = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!body.access_token) throw new Error('TDX token 回應沒有 access_token');
  const life = Math.max(60, (body.expires_in ?? 86400) - 600);
  cached = { token: body.access_token, expires: Date.now() + life * 1000 };
  return cached.token;
}

/** 打 TDX 回原始 JSON（路況事件回的是物件，不是陣列）；沒金鑰或失敗就丟錯 */
export async function tdxJson(path: string, params: Record<string, string> = {}, timeoutMs = TIMEOUT_MS): Promise<unknown> {
  const qs = new URLSearchParams({ ...params, $format: 'JSON' });
  const res = await fetch(`${API}${path}?${qs}`, {
    headers: { Authorization: `Bearer ${await token()}`, 'Accept-Encoding': 'br,gzip' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (res.status === 401) cached = null;
  if (!res.ok) throw new Error(`TDX ${path} HTTP ${res.status}`);
  return await res.json();
}

async function tdxGet(path: string, params: Record<string, string>): Promise<unknown[]> {
  const body = await tdxJson(path, params);
  return Array.isArray(body) ? body : [];
}

const nearby = (lat: number, lng: number, m: number) => `nearby(${lat.toFixed(5)}, ${lng.toFixed(5)}, ${m})`;
type Row = Record<string, unknown>;
const o = (v: unknown): Row => (v && typeof v === 'object' ? (v as Row) : {});
const zh = (v: unknown): string => {
  const name = o(v).Zh_tw;
  return typeof name === 'string' ? name : '';
};
const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return Math.round(6371000 * 2 * Math.asin(Math.sqrt(h)));
}

/** 站點與即時車數用 StationUID 對起來；停止營運的站不列 */
export function joinBikes(origin: { lat: number; lng: number }, stations: unknown[], availability: unknown[]): BikeInfo[] {
  const avail = new Map<string, Row>();
  for (const a of availability) {
    const uid = o(a).StationUID;
    if (typeof uid === 'string') avail.set(uid, o(a));
  }
  return stations.flatMap((st): BikeInfo[] => {
    const s = o(st);
    const a = typeof s.StationUID === 'string' ? avail.get(s.StationUID) : undefined;
    const pos = o(s.StationPosition);
    const lat = n(pos.PositionLat);
    const lng = n(pos.PositionLon);
    if (!a || lat == null || lng == null || n(a.ServiceStatus) !== 1) return [];
    const rent = n(a.AvailableRentBikes);
    const ret = n(a.AvailableReturnBikes);
    if (rent == null || ret == null) return [];
    return [{
      name: zh(s.StationName).replace(/^YouBike2?\.0_/, ''),
      meters: metersBetween(origin, { lat, lng }),
      rent,
      electric: n(o(a.AvailableRentBikesDetail).ElectricBikes),
      ret,
    }];
  }).sort((x, y) => x.meters - y.meters).slice(0, BIKE_MAX);
}

export async function nearbyBikes(lat: number, lng: number): Promise<BikeInfo[]> {
  const filter = { $spatialFilter: nearby(lat, lng, BIKE_RADIUS_M) };
  const [stations, availability] = await Promise.all([
    tdxGet('/advanced/v2/Bike/Station/NearBy', filter),
    tdxGet('/advanced/v2/Bike/Availability/NearBy', filter),
  ]);
  return joinBikes({ lat, lng }, stations, availability);
}

/** 同路線同站牌留最快的一班；有預估時間的排前面 */
export function pickBuses(rows: unknown[]): BusInfo[] {
  const best = new Map<string, BusInfo>();
  for (const r of rows) {
    const x = o(r);
    const route = zh(x.RouteName);
    const stop = zh(x.StopName);
    const status = n(x.StopStatus) ?? 0;
    const seconds = n(x.EstimateTime);
    if (!route) continue;
    const info: BusInfo = { route, stop, status, seconds: status === 0 ? seconds : null };
    const k = `${route}|${stop}`;
    const prev = best.get(k);
    const rank = (b: BusInfo) => (b.seconds != null ? b.seconds : 1e9 + b.status);
    if (!prev || rank(info) < rank(prev)) best.set(k, info);
  }
  const all = [...best.values()].filter((b) => b.status !== 4 && b.status !== 3);
  return all.sort((a, b) => (a.seconds ?? 1e9) - (b.seconds ?? 1e9)).slice(0, BUS_LINES_MAX);
}

export async function nearbyBuses(lat: number, lng: number): Promise<BusInfo[]> {
  const stops = await tdxGet('/advanced/v2/Bus/Stop/NearBy', { $spatialFilter: nearby(lat, lng, BUS_RADIUS_M), $top: '30' });
  const withDist = stops.flatMap((st) => {
    const s = o(st);
    const pos = o(s.StopPosition);
    const sLat = n(pos.PositionLat);
    const sLng = n(pos.PositionLon);
    return typeof s.StopUID === 'string' && sLat != null && sLng != null
      ? [{ uid: s.StopUID, d: metersBetween({ lat, lng }, { lat: sLat, lng: sLng }) }]
      : [];
  }).sort((a, b) => a.d - b.d).slice(0, BUS_STOPS_MAX);
  const byCity = new Map<string, string[]>();
  for (const s of withDist) {
    const city = CITY_BY_PREFIX[s.uid.slice(0, 3)];
    if (!city) continue;
    byCity.set(city, [...(byCity.get(city) ?? []), s.uid]);
  }
  const rows = (await Promise.all([...byCity].map(([city, uids]) =>
    tdxGet(`/basic/v2/Bus/EstimatedTimeOfArrival/City/${city}`, {
      $filter: uids.map((u) => `StopUID eq '${u.replace(/'/g, '')}'`).join(' or '),
    }).catch((err) => {
      console.error('[line-webhook] 公車到站查詢失敗', city, err instanceof Error ? err.message : 'unknown');
      return [] as unknown[];
    })
  ))).flat();
  return pickBuses(rows);
}

const STATUS_TEXT: Record<number, string> = { 1: '尚未發車', 2: '交管不停靠', 3: '末班已過', 4: '今日未營運' };

export function busText(b: BusInfo): string {
  if (b.seconds == null) return STATUS_TEXT[b.status] ?? '沒有預估';
  if (b.seconds < 60) return '進站中';
  return `${Math.round(b.seconds / 60)} 分`;
}

const taipeiClock = (now: Date) => new Date(now.getTime() + 8 * 3600_000).toISOString().slice(11, 16);
const transitLink = (lat: number, lng: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(5)},${lng.toFixed(5)}&travelmode=transit`;

/** 組回覆文字；YouBike 與公車各自失敗不影響另一邊 */
export function transitText(
  place: { lat: number; lng: number; name: string },
  bikes: BikeInfo[] | null,
  buses: BusInfo[] | null,
  now: Date = new Date()
): string {
  const lines = [`🚏 ${place.name}附近即時交通（${taipeiClock(now)}）`];
  lines.push('', '🚲 YouBike');
  if (bikes == null) lines.push('這次沒查到，晚點再試');
  else if (!bikes.length) lines.push(`${BIKE_RADIUS_M} 公尺內沒有站`);
  else {
    for (const b of bikes) {
      const e = b.electric ? `（電輔 ${b.electric}）` : '';
      lines.push(`・${b.name} ${b.meters} 公尺：可借 ${b.rent}${e}、可還 ${b.ret}`);
    }
  }
  lines.push('', '🚌 公車');
  if (buses == null) lines.push('這次沒查到，晚點再試');
  else if (!buses.length) lines.push(`${BUS_RADIUS_M} 公尺內的站牌現在沒有車`);
  else for (const b of buses) lines.push(`・${b.route}（${b.stop}）${busText(b)}`);
  lines.push('', `🗺 大眾運輸路線：${transitLink(place.lat, place.lng)}`, '資料來源：交通部 TDX');
  return lines.join('\n');
}

export async function transitReport(place: { lat: number; lng: number; name: string }, now: Date = new Date()): Promise<string> {
  if (!tdxConfigured()) {
    return [
      `🚏 ${place.name}的即時交通還沒開通（還沒設定 TDX 金鑰）`,
      `先用 Google 地圖看大眾運輸：${transitLink(place.lat, place.lng)}`,
    ].join('\n');
  }
  const [bikes, buses] = await Promise.all([
    nearbyBikes(place.lat, place.lng).catch((err) => {
      console.error('[line-webhook] YouBike 查詢失敗', err instanceof Error ? err.message : 'unknown');
      return null;
    }),
    nearbyBuses(place.lat, place.lng).catch((err) => {
      console.error('[line-webhook] 公車站牌查詢失敗', err instanceof Error ? err.message : 'unknown');
      return null;
    }),
  ]);
  return transitText(place, bikes, buses, now);
}
