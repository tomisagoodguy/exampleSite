/**
 * LINE「探索」：📊 探索雷達與等級卡（只讀資料，排版在 cards.ts exploreMessage）。
 * 分類、滿分、點數、稱號都在 explore-rules.ts，網頁 src/apps/adventure-map/explore.ts 也 import 同一支；
 * 縣市與離島沿用 🏮 點亮台灣的五種證據（lightup.ts lightEvidence）
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

import { exploreScore, type ExploreResult } from './explore-rules.ts';
import { lightEvidence } from './lightup.ts';

export async function exploreView(db: SupabaseClient, today: string): Promise<ExploreResult> {
  const ev = await lightEvidence(db, today);
  return exploreScore({
    doneCategories: ev.places.map((p) => p.category),
    lit: ev.lit,
    achievementsUnlocked: ev.achievementsUnlocked,
    achievementsTotal: ev.achievementsTotal,
  });
}
