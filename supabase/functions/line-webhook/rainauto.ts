/**
 * ☔ 下雨早上自動換室內版：出遊當天早上看今天排好的出遊（同 rain.ts checkRain 的計畫、天氣、B 計畫）。
 * 會下雨又戶外為主時：
 *   - 前一晚按過「☀️ 照原計畫」或之後換回來過 → 不換（kept）
 *   - 9–18 點有 2 小時以上雨停空檔、或找不到 B 計畫 → 不自動換，推 B 計畫讓你們自己選（choose）
 *   - 整天都有雨 → 直接換成 B 計畫並記一筆（swapped），卡片上有「↩️ 換回原計畫」
 * 同一天、同一個計畫只換一次（dating_map_rain_swaps 有紀錄就不再動）。網頁行程讀同一張表，換回也走同一支 RPC
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { checkRain, needsPlanB, recordSwap, swapFor, swapToPlanB, type RainCheck } from './rain.ts';

/** done＝今天已經換過（還沒換回），不再動也不再推 */
export type MorningAction = 'swapped' | 'choose' | 'kept' | 'dry' | 'done';

export interface MorningItem {
  check: RainCheck;
  action: MorningAction;
  swapId: number | null;
  text: string | null;
}

/** 純判斷：這個計畫早上要怎麼處理（可單獨測） */
export function morningAction(r: RainCheck, opts: { kept: boolean; swapped: boolean }): MorningAction {
  if (opts.swapped) return 'done';
  if (!needsPlanB(r)) return 'dry';
  if (opts.kept) return 'kept';
  if (r.dry || !swapFor(r)) return 'choose';
  return 'swapped';
}

/** 今天（date）的每個計畫照上面的規則處理；dryRun 只判斷不換 */
export async function runRainMorning(
  db: SupabaseClient,
  pass: string,
  date: string,
  today: string,
  dryRun = false,
): Promise<MorningItem[]> {
  const [checks, keepsRes, swapsRes] = await Promise.all([
    checkRain(db, date, today),
    db.from('dating_map_rain_keeps').select('plan_key').eq('target_date', date),
    db.from('dating_map_rain_swaps').select('id,plan_key,undone_at').eq('target_date', date),
  ]);
  if (keepsRes.error) throw keepsRes.error;
  if (swapsRes.error) throw swapsRes.error;
  const kept = new Set(((keepsRes.data ?? []) as { plan_key: string }[]).map((r) => r.plan_key));
  const swaps = (swapsRes.data ?? []) as { id: number; plan_key: string; undone_at: string | null }[];
  const swappedKeys = new Set(swaps.filter((s) => !s.undone_at).map((s) => s.plan_key));

  const items: MorningItem[] = [];
  for (const check of checks) {
    const action = morningAction(check, { kept: kept.has(check.plan.key), swapped: swappedKeys.has(check.plan.key) });
    if (action !== 'swapped' || dryRun) {
      items.push({ check, action, swapId: null, text: null });
      continue;
    }
    const swap = swapFor(check)!;
    const result = await swapToPlanB(db, pass, swap, today);
    const swapId = await recordSwap(
      db,
      pass,
      { date, planKey: check.plan.key, planTitle: check.plan.title, rainChance: check.forecast?.day.rainChance ?? null },
      result,
      'auto',
      '下雨自動換',
    );
    // 沒有東西可換（B 計畫的站都已經在行程裡）就當成讓你們自己看
    items.push({ check, action: result.changed ? 'swapped' : 'choose', swapId, text: result.text });
  }
  return items;
}

/** 早上卡片以外的一行字：照原計畫的提醒；沒有就回 null */
export function keptLine(items: MorningItem[]): string | null {
  const kept = items.filter((i) => i.action === 'kept');
  if (!kept.length) return null;
  return kept
    .map(({ check }) => `☔ 今天「${check.plan.title}」降雨 ${check.forecast?.day.rainChance ?? '?'}%，照原計畫走，記得帶傘，雨大就先躲進附近的店`)
    .join('\n');
}
