/**
 * 🚧 出發前檢查要用的封閉資料：一次檢查只抓一次，給每個計畫共用。
 * 林業保育署兩份免金鑰；省道路況走 TDX（沒設 TDX_CLIENT_ID／SECRET 就不查，也不在推播裡提）。
 * 純邏輯在 closures-core.ts。
 */
import { parseParkStatus, parseRoadEvents, parseTrailNotices, type ParkStatus, type RoadEvent, type TrailNotice } from './closures-core.ts';
import { tdxConfigured, tdxJson } from './tdx.ts';

const TRAIL_URL = 'https://recreation.forest.gov.tw/mis/api/OpenStatus/Trail';
const PARK_URL = 'https://recreation.forest.gov.tw/mis/api/OpenStatus/RA';
const ROAD_PATH = '/basic/v1/Traffic/RoadEvent/LiveEvent/Highway';
const TIMEOUT_MS = 10000;

export interface ClosureSources {
  trails: TrailNotice[];
  parks: ParkStatus[];
  roads: RoadEvent[];
  /** 這次沒讀到的來源，例如「步道公告、省道路況」；都讀到是空陣列 */
  failed: string[];
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

async function attempt<T>(what: string, failed: string[], run: () => Promise<T[]>): Promise<T[]> {
  try {
    return await run();
  } catch (err) {
    console.error(`[line-webhook] 出發前檢查：${what}讀取失敗`, err instanceof Error ? err.message : 'unknown');
    failed.push(what);
    return [];
  }
}

export async function fetchClosureSources(): Promise<ClosureSources> {
  const failed: string[] = [];
  const [trails, parks, roads] = await Promise.all([
    attempt('步道公告', failed, async () => parseTrailNotices(await getJson(TRAIL_URL))),
    attempt('森林遊樂區開休園', failed, async () => parseParkStatus(await getJson(PARK_URL))),
    tdxConfigured() ? attempt('省道路況', failed, async () => parseRoadEvents(await tdxJson(ROAD_PATH, {}, TIMEOUT_MS))) : Promise.resolve([]),
  ]);
  return { trails, parks, roads, failed };
}
