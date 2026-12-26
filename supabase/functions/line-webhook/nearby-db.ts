/** 📍 附近有什麼（LINE）：從資料庫讀附近的名單店、地點與懶人包，交給 nearby.ts 挑 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { fetchListed } from './foodlists.ts';
import { isNoped } from './reactions.ts';
import { FOOD_WIDE_KM, GUIDE_KM, nearBox, nearbyPicks, type NearGuide, type NearPlace, type NearPoint, type NearbyPicks } from './nearby.ts';

interface StopRow {
  guide_id: number;
  place_id: number;
  guide: { id: number; title: string; duration: string } | null;
}

export async function nearbyFor(db: SupabaseClient, at: NearPoint): Promise<NearbyPicks> {
  const box = nearBox(at, GUIDE_KM);
  const [listed, placesRes] = await Promise.all([
    fetchListed(db, nearBox(at, FOOD_WIDE_KM), 300),
    db
      .from('dating_map_places')
      .select('id,name,category,lat,lng,status,area,liked_by,reactions')
      .gte('lat', box.south).lte('lat', box.north)
      .gte('lng', box.west).lte('lng', box.east)
      .limit(800),
  ]);
  if (placesRes.error) throw placesRes.error;
  // 有人按 👎 的不推
  const places = ((placesRes.data ?? []) as NearPlace[]).filter((p) => !isNoped(p));
  const byId = new Map(places.map((p) => [p.id, p]));
  let guides: NearGuide[] = [];
  if (places.length) {
    const { data, error } = await db
      .from('dating_map_guide_stops')
      .select('guide_id,place_id,guide:dating_map_guides(id,title,duration)')
      .in('place_id', places.map((p) => p.id).slice(0, 300));
    if (error) console.error('[line-webhook] 附近懶人包讀取失敗', error.message);
    const map = new Map<number, NearGuide>();
    for (const row of (data ?? []) as unknown as StopRow[]) {
      const p = byId.get(row.place_id);
      if (!row.guide || !p) continue;
      const g = map.get(row.guide.id) ?? { id: row.guide.id, title: row.guide.title, duration: row.guide.duration, stops: [] };
      g.stops.push({ lat: p.lat, lng: p.lng });
      map.set(g.id, g);
    }
    guides = [...map.values()];
  }
  return nearbyPicks(at, { listed, places, guides });
}
