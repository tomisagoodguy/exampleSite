/**
 * 中央氣象署開放資料：鄉鎮 3 天逐 3 小時預報（F-D0047-0xx）與天氣特報（W-C0033-001）。
 * 金鑰放 secret `CWA_API_KEY`；沒設、查不到或格式對不上一律回 null，推薦照舊用 open-meteo。
 */

const BASE = 'https://opendata.cwa.gov.tw/api/v1/rest/datastore';
const TIMEOUT_MS = 8000;
/** 白天 8–18 點，跟 open-meteo 的白天範圍一樣 */
const DAY_START = 8;
const DAY_END = 18;

/** 各縣市「未來 3 天」鄉鎮預報的資料集；一週預報是同號 +2，這裡用不到 */
export const COUNTY_DATASET: Record<string, string> = {
  宜蘭縣: 'F-D0047-001',
  桃園市: 'F-D0047-005',
  新竹縣: 'F-D0047-009',
  苗栗縣: 'F-D0047-013',
  彰化縣: 'F-D0047-017',
  南投縣: 'F-D0047-021',
  雲林縣: 'F-D0047-025',
  嘉義縣: 'F-D0047-029',
  屏東縣: 'F-D0047-033',
  臺東縣: 'F-D0047-037',
  花蓮縣: 'F-D0047-041',
  澎湖縣: 'F-D0047-045',
  基隆市: 'F-D0047-049',
  新竹市: 'F-D0047-053',
  嘉義市: 'F-D0047-057',
  臺北市: 'F-D0047-061',
  高雄市: 'F-D0047-065',
  新北市: 'F-D0047-069',
  臺中市: 'F-D0047-073',
  臺南市: 'F-D0047-077',
  連江縣: 'F-D0047-081',
  金門縣: 'F-D0047-085',
};

export interface CwaDay {
  date: string;
  /** 白天各時段 3 小時降雨機率的最大值 */
  rainChance: number;
  feelsMin: number | null;
  feelsMax: number | null;
}

export interface CwaAlert {
  /** 例如「大雨特報」「陸上強風特報」 */
  label: string;
  /** 有效時間；沒給時當作只有今天 */
  start: string | null;
  end: string | null;
}

export const cwaKey = (): string | null => Deno.env.get('CWA_API_KEY') || null;

/** 地點的 `area`（例如「新北市瑞芳區」，網站一律寫「台」）拆成氣象署用的縣市與鄉鎮名 */
export function splitArea(area: string | null | undefined): { county: string; town: string | null } | null {
  if (!area) return null;
  const normalized = area.trim().replace(/台/g, '臺');
  const county = normalized.slice(0, 3);
  if (!Object.hasOwn(COUNTY_DATASET, county)) return null;
  const town = normalized.slice(3).trim();
  return { county, town: town || null };
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** 新版欄位是 PascalCase，舊版是 camelCase；兩種都認 */
const field = (o: Json | null, name: string): unknown => {
  if (!o) return undefined;
  if (name in o) return o[name];
  const camel = name[0].toLowerCase() + name.slice(1);
  return o[camel];
};
const num = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
};
/** 「2026-12-14T06:00:00+08:00」或「2026-12-14 06:00:00」都取台灣當地的日期與小時 */
const dateOf = (t: string) => t.slice(0, 10);
const hourOf = (t: string) => Number(t.slice(11, 13));

/** 某時段（[start, end) 小時）有沒有碰到那天白天 */
function overlapsDaytime(start: string, end: string | null, date: string): boolean {
  if (end == null) return dateOf(start) === date && hourOf(start) >= DAY_START && hourOf(start) < DAY_END;
  const s = `${dateOf(start)}T${String(hourOf(start)).padStart(2, '0')}`;
  const e = `${dateOf(end)}T${String(hourOf(end)).padStart(2, '0')}`;
  const dayStart = `${date}T${String(DAY_START).padStart(2, '0')}`;
  const dayEnd = `${date}T${String(DAY_END).padStart(2, '0')}`;
  return s < dayEnd && e > dayStart;
}

/**
 * 把一個縣市的回應整理成「鄉鎮 → 各天白天的降雨機率與體感」。
 * 結構：records.Locations[].Location[].{LocationName, WeatherElement[].{ElementName, Time[].{StartTime, EndTime | DataTime, ElementValue[]}}}
 */
export function parseTownForecast(body: unknown, dates: string[]): Map<string, CwaDay[]> {
  const out = new Map<string, CwaDay[]>();
  const records = obj(field(obj(body), 'Records'));
  for (const group of arr(field(records, 'Locations'))) {
    for (const loc of arr(field(obj(group), 'Location'))) {
      const l = obj(loc);
      const name = field(l, 'LocationName');
      if (typeof name !== 'string') continue;
      const rain = new Map<string, number[]>();
      const feels = new Map<string, number[]>();
      for (const el of arr(field(l, 'WeatherElement'))) {
        const e = obj(el);
        const label = String(field(e, 'ElementName') ?? '');
        const kind = label.includes('降雨機率') ? 'rain' : label.includes('體感溫度') ? 'feels' : null;
        if (!kind) continue;
        for (const slot of arr(field(e, 'Time'))) {
          const s = obj(slot);
          const dataTime = field(s, 'DataTime');
          const start = typeof dataTime === 'string' ? dataTime : field(s, 'StartTime');
          const end = typeof dataTime === 'string' ? null : field(s, 'EndTime');
          if (typeof start !== 'string') continue;
          const value = obj(arr(field(s, 'ElementValue'))[0]);
          const v = num(kind === 'rain' ? field(value, 'ProbabilityOfPrecipitation') : field(value, 'ApparentTemperature'));
          if (v == null) continue;
          for (const date of dates) {
            if (!overlapsDaytime(start, typeof end === 'string' ? end : null, date)) continue;
            const bucket = kind === 'rain' ? rain : feels;
            bucket.set(date, [...(bucket.get(date) ?? []), v]);
          }
        }
      }
      const days = dates.flatMap((date): CwaDay[] => {
        const r = rain.get(date);
        if (!r?.length) return [];
        const f = feels.get(date) ?? [];
        return [{
          date,
          rainChance: Math.max(...r),
          feelsMin: f.length ? Math.round(Math.min(...f)) : null,
          feelsMax: f.length ? Math.round(Math.max(...f)) : null,
        }];
      });
      if (days.length) out.set(name, days);
    }
  }
  return out;
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

async function fetchCounty(key: string, county: string, towns: string[], dates: string[]): Promise<Map<string, CwaDay[]>> {
  const base = `${BASE}/${COUNTY_DATASET[county]}?Authorization=${encodeURIComponent(key)}&format=JSON`;
  const filtered = towns.length ? `${base}&LocationName=${encodeURIComponent(towns.join(','))}` : base;
  try {
    return parseTownForecast(await getJson(filtered), dates);
  } catch (err) {
    // 篩選參數不被接受時改抓整個縣市，自己挑鄉鎮
    if (filtered === base) throw err;
    return parseTownForecast(await getJson(base), dates);
  }
}

/**
 * 每個地點（依 `area`）各天白天的官方預報；順序對應 areas。
 * 沒金鑰回 null；個別縣市失敗或鄉鎮對不上的那幾個是空陣列。
 */
export async function fetchCwaForecast(areas: (string | null | undefined)[], dates: string[]): Promise<CwaDay[][] | null> {
  const key = cwaKey();
  if (!key || !areas.length || !dates.length) return null;
  const parts = areas.map(splitArea);
  const byCounty = new Map<string, Set<string>>();
  for (const p of parts) {
    if (!p) continue;
    const set = byCounty.get(p.county) ?? new Set<string>();
    if (p.town) set.add(p.town);
    byCounty.set(p.county, set);
  }
  if (!byCounty.size) return null;
  const results = new Map<string, Map<string, CwaDay[]>>();
  await Promise.all([...byCounty].map(async ([county, towns]) => {
    try {
      results.set(county, await fetchCounty(key, county, [...towns], dates));
    } catch (err) {
      console.error('[line-webhook] 氣象署預報查詢失敗', county, err instanceof Error ? err.message : 'unknown');
    }
  }));
  return parts.map((p) => {
    if (!p) return [];
    const towns = results.get(p.county);
    if (!towns) return [];
    if (p.town && towns.has(p.town)) return towns.get(p.town)!;
    return [];
  });
}

/**
 * 天氣特報：records.location[].{locationName, hazardConditions.hazards[].{info.{phenomena, significance}, validTime.{startTime, endTime}}}
 * 回傳縣市 → 特報清單
 */
export function parseWarnings(body: unknown): Map<string, CwaAlert[]> {
  const out = new Map<string, CwaAlert[]>();
  const records = obj(field(obj(body), 'Records'));
  for (const loc of arr(field(records, 'Location'))) {
    const l = obj(loc);
    const name = field(l, 'LocationName');
    if (typeof name !== 'string') continue;
    const hazards = arr(field(obj(field(l, 'HazardConditions')), 'Hazards'));
    const alerts = hazards.flatMap((h): CwaAlert[] => {
      const info = obj(field(obj(h), 'Info'));
      const phenomena = field(info, 'Phenomena');
      if (typeof phenomena !== 'string' || !phenomena.trim()) return [];
      const significance = field(info, 'Significance');
      const valid = obj(field(obj(h), 'ValidTime'));
      const start = field(valid, 'StartTime');
      const end = field(valid, 'EndTime');
      return [{
        label: `${phenomena.trim()}${typeof significance === 'string' ? significance.trim() : '特報'}`,
        start: typeof start === 'string' ? start : null,
        end: typeof end === 'string' ? end : null,
      }];
    });
    if (alerts.length) out.set(name.replace(/台/g, '臺'), alerts);
  }
  return out;
}

export async function fetchCwaWarnings(): Promise<Map<string, CwaAlert[]> | null> {
  const key = cwaKey();
  if (!key) return null;
  try {
    return parseWarnings(await getJson(`${BASE}/W-C0033-001?Authorization=${encodeURIComponent(key)}&format=JSON`));
  } catch (err) {
    console.error('[line-webhook] 氣象署特報查詢失敗', err instanceof Error ? err.message : 'unknown');
    return null;
  }
}

/** 那天白天有效的特報（沒寫有效時間的只算今天） */
export function alertsOn(alerts: CwaAlert[], date: string, today: string): string[] {
  const labels = alerts.filter((a) => (a.start ? overlapsDaytime(a.start, a.end, date) : date === today)).map((a) => a.label);
  return [...new Set(labels)];
}

export const isRainAlert = (label: string) => /大雨|豪雨|颱風/.test(label);
export const isWindAlert = (label: string) => /強風|颱風/.test(label);
