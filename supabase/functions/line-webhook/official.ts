/**
 * 把官方資料併進 open-meteo 的白天天氣：氣象署鄉鎮預報（降雨機率、體感）與特報、環境部空品。
 * 任一來源沒金鑰或失敗就略過那一項，open-meteo 也查不到時，有氣象署預報的地點仍可用。
 */
import type { DayWeather } from './suggest.ts';
import { alertsOn, fetchCwaForecast, fetchCwaWarnings, splitArea, type CwaAlert, type CwaDay } from './cwa.ts';
import { airFor, fetchAir, type AirData } from './aqi.ts';

export interface WeatherSpot {
  lat: number;
  lng: number;
  area?: string | null;
}

export interface OfficialData {
  cwa: CwaDay[][] | null;
  warnings: Map<string, CwaAlert[]> | null;
  air: AirData | null;
}

export async function fetchOfficial(spots: WeatherSpot[], dates: string[]): Promise<OfficialData> {
  const [cwa, warnings, air] = await Promise.all([
    fetchCwaForecast(spots.map((s) => s.area), dates),
    fetchCwaWarnings(),
    fetchAir(),
  ]);
  return { cwa, warnings, air };
}

/**
 * base[i] 是 open-meteo 給 spots[i] 的各天天氣（整個查不到是 null）。
 * 氣象署有那天的降雨機率就以它為準（source 標 cwa）；open-meteo 沒有那天時用氣象署補一筆，雨量與陣風當 0。
 * 特報與空品掛在每一天上。全部都沒有資料時回 null，跟原本一樣只推室內為主的。
 */
export function mergeOfficial(
  base: DayWeather[][] | null,
  official: OfficialData,
  spots: WeatherSpot[],
  dates: string[],
  today: string
): DayWeather[][] | null {
  const merged = spots.map((spot, i) => {
    const meteo = base?.[i] ?? [];
    const cwa = official.cwa?.[i] ?? [];
    const county = splitArea(spot.area)?.county;
    const alerts = county ? official.warnings?.get(county) ?? [] : [];
    return dates.flatMap((date): DayWeather[] => {
      const m = meteo.find((d) => d.date === date);
      const c = cwa.find((d) => d.date === date);
      let day: DayWeather | null = null;
      if (m && c) {
        day = {
          ...m,
          rainChance: c.rainChance,
          feelsMin: c.feelsMin ?? m.feelsMin,
          feelsMax: c.feelsMax ?? m.feelsMax,
          source: 'cwa',
        };
      } else if (m) {
        day = { ...m, source: 'open-meteo' };
      } else if (c && c.feelsMin != null && c.feelsMax != null) {
        day = { date, rainChance: c.rainChance, rainMm: 0, gust: 0, feelsMin: c.feelsMin, feelsMax: c.feelsMax, source: 'cwa' };
      }
      if (!day) return [];
      const on = alertsOn(alerts, date, today);
      if (on.length) day.alerts = on;
      const air = official.air ? airFor(official.air, spot, date, today) : null;
      if (air) {
        day.aqi = air.aqi;
        day.aqiFrom = air.from;
      }
      return [day];
    });
  });
  return merged.some((d) => d.length) ? merged : null;
}
