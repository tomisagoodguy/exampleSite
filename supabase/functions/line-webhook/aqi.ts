/**
 * 環境部環境資料開放平臺的空氣品質：空品預報（aqf_p_01，依空品區、逐日）與各測站即時 AQI（aqx_p_432）。
 * 金鑰放 secret `MOENV_API_KEY`；沒設或查不到回 null，推薦不看空品。
 */
import { splitArea } from './cwa.ts';

const BASE = 'https://data.moenv.gov.tw/api/v2';
const TIMEOUT_MS = 8000;
/** 今天用最近測站的即時值；超過這個距離的測站不算 */
const STATION_KM = 15;

/** 縣市 → 環境部空品區（空品預報的 area 欄位） */
export const AIR_REGION: Record<string, string> = {
  臺北市: '北部', 新北市: '北部', 基隆市: '北部', 桃園市: '北部',
  新竹市: '竹苗', 新竹縣: '竹苗', 苗栗縣: '竹苗',
  臺中市: '中部', 彰化縣: '中部', 南投縣: '中部',
  雲林縣: '雲嘉南', 嘉義市: '雲嘉南', 嘉義縣: '雲嘉南', 臺南市: '雲嘉南',
  高雄市: '高屏', 屏東縣: '高屏',
  宜蘭縣: '宜蘭',
  花蓮縣: '花東', 臺東縣: '花東',
  澎湖縣: '澎湖', 金門縣: '金門', 連江縣: '馬祖',
};

export interface AirStation {
  name: string;
  lat: number;
  lng: number;
  aqi: number;
}

export interface AirReading {
  aqi: number;
  /** forecast＝環境部空品預報，now＝最近測站現在的值 */
  from: 'forecast' | 'now';
}

export const moenvKey = (): string | null => Deno.env.get('MOENV_API_KEY') || null;

/** AQI 等級（環境部六級） */
export function aqiLevel(aqi: number): { label: string; color: string } {
  if (aqi <= 50) return { label: '良好', color: '綠' };
  if (aqi <= 100) return { label: '普通', color: '黃' };
  if (aqi <= 150) return { label: '對敏感族群不健康', color: '橘' };
  if (aqi <= 200) return { label: '對所有族群不健康', color: '紅' };
  if (aqi <= 300) return { label: '非常不健康', color: '紫' };
  return { label: '危害', color: '褐' };
}

type Row = Record<string, unknown>;
/** v2 的 JSON 有時直接是陣列，有時包在 records 裡；欄位名大小寫也不一定 */
function rows(body: unknown): Row[] {
  const list = Array.isArray(body) ? body : (body as { records?: unknown })?.records;
  return Array.isArray(list) ? list.filter((r): r is Row => !!r && typeof r === 'object') : [];
}
const get = (r: Row, name: string): unknown => {
  if (name in r) return r[name];
  const hit = Object.keys(r).find((k) => k.toLowerCase() === name.toLowerCase());
  return hit ? r[hit] : undefined;
};
const num = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
};

/** 空品區 → 日期 → AQI；同一天有多次發布時用最新那次 */
export function parseAirForecast(body: unknown): Map<string, Map<string, number>> {
  const latest = new Map<string, { aqi: number; published: string }>();
  for (const r of rows(body)) {
    const area = get(r, 'area');
    const date = String(get(r, 'forecastdate') ?? '').slice(0, 10);
    const aqi = num(get(r, 'aqi'));
    if (typeof area !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || aqi == null) continue;
    const published = String(get(r, 'publishtime') ?? '');
    const k = `${area.trim()}|${date}`;
    const prev = latest.get(k);
    if (!prev || published > prev.published) latest.set(k, { aqi, published });
  }
  const out = new Map<string, Map<string, number>>();
  for (const [k, v] of latest) {
    const [area, date] = k.split('|');
    const m = out.get(area) ?? new Map<string, number>();
    m.set(date, v.aqi);
    out.set(area, m);
  }
  return out;
}

export function parseAirStations(body: unknown): AirStation[] {
  return rows(body).flatMap((r) => {
    const aqi = num(get(r, 'aqi'));
    const lat = num(get(r, 'latitude'));
    const lng = num(get(r, 'longitude'));
    const name = get(r, 'sitename');
    if (aqi == null || lat == null || lng == null || typeof name !== 'string') return [];
    return [{ name, lat, lng, aqi }];
  });
}

async function getRows(resource: string, key: string, sort: string): Promise<unknown> {
  const params = new URLSearchParams({ api_key: key, format: 'JSON', limit: '1000', sort });
  const res = await fetch(`${BASE}/${resource}?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

export interface AirData {
  forecast: Map<string, Map<string, number>>;
  stations: AirStation[];
}

/** 預報與即時各抓一次；兩個都失敗或沒金鑰回 null */
export async function fetchAir(): Promise<AirData | null> {
  const key = moenvKey();
  if (!key) return null;
  const [forecast, stations] = await Promise.all([
    getRows('aqf_p_01', key, 'publishtime desc').then(parseAirForecast).catch((err) => {
      console.error('[line-webhook] 空品預報查詢失敗', err instanceof Error ? err.message : 'unknown');
      return null;
    }),
    getRows('aqx_p_432', key, 'ImportDate desc').then(parseAirStations).catch((err) => {
      console.error('[line-webhook] 即時空品查詢失敗', err instanceof Error ? err.message : 'unknown');
      return null;
    }),
  ]);
  if (!forecast && !stations) return null;
  return { forecast: forecast ?? new Map(), stations: stations ?? [] };
}

function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** 今天先看最近測站現在的值，其他天看那個空品區的預報；都沒有回 null */
export function airFor(
  data: AirData,
  spot: { lat: number; lng: number; area?: string | null },
  date: string,
  today: string
): AirReading | null {
  if (date === today) {
    const near = data.stations
      .map((s) => ({ s, d: km(spot, s) }))
      .filter((x) => x.d <= STATION_KM)
      .sort((a, b) => a.d - b.d)[0];
    if (near) return { aqi: near.s.aqi, from: 'now' };
  }
  const county = splitArea(spot.area)?.county;
  const region = county ? AIR_REGION[county] : undefined;
  const aqi = region ? data.forecast.get(region)?.get(date) : undefined;
  return aqi != null ? { aqi, from: 'forecast' } : null;
}
