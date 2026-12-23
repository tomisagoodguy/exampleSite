/**
 * 天氣門檻與「會不會下雨」：LINE 去哪玩、雨天 B 計畫、每日推播，和網頁的週末天氣、☔ 雨天備案共用這一份。
 * 純函式，不可用 Deno 全域或 npm: 值 import，網頁才能直接打包
 */

/** 降雨機率達這個值就算會下雨 */
export const RAIN_CHANCE = 60;
/** 白天雨量超過這個 mm 也算 */
export const RAIN_MM = 2;
/** 陣風達這個 km/h 算風很大 */
export const GUST_WINDY = 50;
/** AQI 超過 150（紅色）戶外為主的不推；101–150（橘色）戶外比例越高扣越多 */
export const AQI_BAD = 150;
export const AQI_POOR = 100;
/** 體感低溫 ≤ 15°C 算寒冷（加權溫泉／鍋物／室內）；體感高溫 ≥ 33°C 算酷熱（避暑加權室內／森林／夜景） */
export const COLD_TEMP = 15;
export const HOT_TEMP = 33;

/** 氣象署特報裡算「雨」、「風」、「低溫」、「高溫」的 */
export const isRainAlert = (label: string) => /大雨|豪雨|颱風/.test(label);
export const isWindAlert = (label: string) => /強風|颱風/.test(label);
export const isColdAlert = (label: string) => /低溫|寒流/.test(label);
export const isHotAlert = (label: string) => /高溫/.test(label);

/** 判斷要用的最少欄位；alerts 是那天白天有效的氣象署特報（網頁從 /web-weather 拿到同一份） */
export interface WetInput {
  rainChance: number;
  rainMm: number;
  alerts?: string[];
}

export const isWet = (w: WetInput): boolean =>
  w.rainChance >= RAIN_CHANCE || w.rainMm > RAIN_MM || Boolean(w.alerts?.some(isRainAlert));

export const isWindy = (w: { gust: number; alerts?: string[] }): boolean =>
  w.gust >= GUST_WINDY || Boolean(w.alerts?.some(isWindAlert));

export interface TempInput {
  feelsMin?: number | null;
  feelsMax?: number | null;
  min?: number | null;
  max?: number | null;
  alerts?: string[];
}

export const isCold = (w: TempInput): boolean => {
  const low = w.feelsMin ?? w.min;
  return (low != null && low <= COLD_TEMP) || Boolean(w.alerts?.some(isColdAlert));
};

export const isHot = (w: TempInput): boolean => {
  const high = w.feelsMax ?? w.max;
  return (high != null && high >= HOT_TEMP) || Boolean(w.alerts?.some(isHotAlert));
};
