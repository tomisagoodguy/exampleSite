/** 💧 喝水提醒的資料庫存取（dating_map_settings.water_reminder、dating_map_water_log），網頁走同一組函式 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { parseWaterSettings, type WaterSettings } from './water.ts';

export async function fetchWaterSettings(db: SupabaseClient): Promise<WaterSettings> {
  const { data, error } = await db.from('dating_map_settings').select('value').eq('key', 'water_reminder').maybeSingle();
  if (error) throw new Error(`讀喝水提醒設定失敗：${error.message}`);
  return parseWaterSettings((data as { value?: unknown } | null)?.value);
}

/** 某人某天按了幾次「喝了」、有沒有按「今天先停」 */
export async function waterToday(db: SupabaseClient, person: string, day: string): Promise<{ drank: number; snoozed: boolean }> {
  const { data, error } = await db
    .from('dating_map_water_log')
    .select('kind')
    .eq('person', person)
    .eq('day', day)
    .in('kind', ['drank', 'snooze']);
  if (error) throw new Error(`讀喝水紀錄失敗：${error.message}`);
  const rows = (data ?? []) as { kind: string }[];
  return { drank: rows.filter((r) => r.kind === 'drank').length, snoozed: rows.some((r) => r.kind === 'snooze') };
}

/** 推之前佔位；回 0 代表這小時推過、今天先停了，不推 */
export async function claimWater(db: SupabaseClient, pass: string, person: string, day: string, hour: number): Promise<number> {
  const { data, error } = await db.rpc('dating_map_water_claim', { p_passphrase: pass, p_person: person, p_day: day, p_hour: hour });
  if (error) throw new Error(`寫喝水紀錄失敗：${error.message}`);
  return Number(data) || 0;
}

export async function discardWater(db: SupabaseClient, pass: string, id: number): Promise<void> {
  const { error } = await db.rpc('dating_map_water_discard', { p_passphrase: pass, p_id: id });
  if (error) console.error('[line-webhook] 收回喝水紀錄失敗', error.message);
}

/** 記「喝了」或「今天先停」，回今天喝了幾次 */
export async function markWater(db: SupabaseClient, pass: string, person: string, day: string, kind: 'drank' | 'snooze'): Promise<number> {
  const { data, error } = await db.rpc('dating_map_water_mark', { p_passphrase: pass, p_person: person, p_day: day, p_kind: kind });
  if (error) throw new Error(`記喝水失敗：${error.message}`);
  return Number(data) || 0;
}

export async function setWater(db: SupabaseClient, pass: string, person: string, on: boolean): Promise<WaterSettings> {
  const { data, error } = await db.rpc('dating_map_water_set', { p_passphrase: pass, p_person: person, p_on: on });
  if (error) throw new Error(`改喝水提醒失敗：${error.message}`);
  return parseWaterSettings(data);
}
