/**
 * 願望清單的快速篩選（📍 附近、💕 寶寶要去、🆕 新加入）；☔ 下雨可去沿用既有的 currentAttr.rainOnly，在 filterPlaces 就濾掉了。
 * 純函式，不碰 DOM：幾個條件 AND 起來，開了附近時依距離近到遠排。
 */
import type { PlaceEntry } from '../../shared/types';
import { distanceKm } from '../../../supabase/functions/line-webhook/ranking';
import { isBaobaoWant, isNewPlace } from './heat';

export interface QuickFilter {
  /** 開了「📍 附近」時的使用者位置；null＝沒開 */
  near: { lat: number; lng: number } | null;
  baobao: boolean;
  fresh: boolean;
}

export type QuickKey = 'near' | 'rain' | 'baobao' | 'fresh';

export const QUICK_NONE: QuickFilter = { near: null, baobao: false, fresh: false };
/** 「附近」的半徑（公里） */
export const NEAR_KM = 10;

export function quickActive(q: QuickFilter): boolean {
  return Boolean(q.near || q.baobao || q.fresh);
}

/** 套用快速篩選；開了附近時回傳的每筆都有座標，並依距離排序 */
export function applyQuick(places: PlaceEntry[], q: QuickFilter, today: string): PlaceEntry[] {
  let out = places;
  if (q.baobao) out = out.filter(isBaobaoWant);
  if (q.fresh) out = out.filter((p) => isNewPlace(p, today));
  const origin = q.near;
  if (origin) {
    out = out
      .flatMap((p) => {
        if (p.lat == null || p.lng == null) return [];
        const km = distanceKm(origin, { lat: p.lat, lng: p.lng });
        return km <= NEAR_KM ? [{ p, km }] : [];
      })
      .sort((a, b) => a.km - b.km || a.p.id - b.p.id)
      .map((x) => x.p);
  }
  return out;
}
