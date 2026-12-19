/**
 * 「我們的口味」摘要（change: taste-hub）：給雲端排程讀的一份 JSON，排程照它分配名額（約八成照口味、至少兩成探索）。
 *
 * 執行：npx -y tsx scripts/taste-brief.ts
 * 需要環境變數 DATING_MAP_PASSPHRASE（不會印出）。成功時 stdout 只有一份 JSON、exit 0；
 * 沒有密碼或主要資料讀不到時 stdout 不輸出、stderr 寫原因、exit 1。
 * 讀不到的次要來源列在 unavailable，其餘照常輸出。
 *
 * 分數不在這裡重算：地點分類與場景用 view dating_map_taste（兩人都喜歡），
 * 大餐類型用 feast-rules.ts 的 pairScore 合併 view dating_map_feast_taste。
 */
import { FEAST_KINDS, FEAST_TASTE_COLUMNS, type FeastTasteRow } from '../supabase/functions/line-webhook/feast-rules';
import { pairScore } from '../supabase/functions/line-webhook/taste';

const URL_BASE = 'https://ugjqncbaaeghujjpkvnv.supabase.co/rest/v1/';
const KEY = 'sb_publishable_9ollFNeSr2qtQy_B1RVUig_aFuGWpk-';
/** 探索候選不含這兩類：quest 沒有地點、stay 不是出去玩的目的 */
const NOT_EXPLORE = new Set(['quest', 'stay']);
const EXPLORE_PLACE = 3;
/** 大餐回饋少於這個數，排程不依大餐喜好（規格：Restaurant picks follow feast taste） */
export const FEAST_MIN_REACTIONS = 5;

const pass = process.env.DATING_MAP_PASSPHRASE ?? '';

async function get<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const res = await fetch(URL_BASE + path, {
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'x-dating-map-pass': pass, Range: `${from}-${from + 999}` },
    });
    if (!res.ok) throw new Error(`${path.split('?')[0]} ${res.status}`);
    const page = (await res.json()) as T[];
    out.push(...page);
    if (page.length < 1000) return out;
  }
}

const round = (n: number) => Math.round(n * 1000) / 1000;

async function main(): Promise<void> {
  if (!pass) throw new Error('沒有 DATING_MAP_PASSPHRASE');
  const unavailable: string[] = [];
  const soft = async <T>(name: string, p: Promise<T[]>): Promise<T[] | null> => {
    try {
      return await p;
    } catch (err) {
      unavailable.push(name);
      console.error(`[taste-brief] ${name} 讀不到：${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  };

  // 地點喜好是主要資料，讀不到（或密碼錯誤讀到空的）整份不輸出
  const taste = await get<{ key: string; kind: string; weight: number | string }>('dating_map_taste?select=key,kind,weight');
  if (!taste.length) throw new Error('喜好分數是空的（密碼錯誤或 view 不存在）');

  const [person, feastTaste, feastRx, savedMatches, savedKinds, places] = await Promise.all([
    soft('evidence', get<{ key: string; evidence_n: number | string }>('dating_map_taste_person?select=key,evidence_n')),
    soft('feast', get<FeastTasteRow>(`dating_map_feast_taste?select=${FEAST_TASTE_COLUMNS}`)),
    soft('feast', get<{ name: string; reaction: string; shop_key: string }>('dating_map_feast_reactions?select=name,reaction,shop_key')),
    soft('saved', get<{ kind: string; ref: string }>('dating_map_saved_matches?select=kind,ref')),
    soft('saved', get<{ kind: string; n: number }>('dating_map_saved_food_kinds?select=kind,n&order=n.desc')),
    soft('avoid', get<{ id: number; name: string; reactions: Record<string, string> | null }>('dating_map_places?select=id,name,reactions&reactions=not.is.null')),
  ]);
  const guideStops = savedMatches
    ? await soft('saved', get<{ guide_id: number; place_id: number | null }>('dating_map_guide_stops?select=guide_id,place_id&place_id=not.is.null'))
    : null;

  const evidence = new Map<string, number>();
  for (const r of person ?? []) evidence.set(r.key, (evidence.get(r.key) ?? 0) + Number(r.evidence_n || 0));
  const rows = taste.map((t) => ({ key: t.key, kind: t.kind, weight: round(Number(t.weight)), evidence: evidence.get(t.key) ?? 0 }));
  const byWeight = (a: { weight: number }, b: { weight: number }) => b.weight - a.weight;
  const place = rows.filter((r) => r.kind === 'category' && !NOT_EXPLORE.has(r.key)).sort(byWeight).map(({ kind: _k, ...r }) => r);
  const scene = rows.filter((r) => r.kind === 'scene').sort(byWeight).map(({ kind: _k, ...r }) => r);

  // 大餐：每種類型用 pairScore 合併兩人（跟吃大餐排序同一套）
  const feastKinds = feastTaste
    ? (Object.keys(FEAST_KINDS) as string[]).flatMap((kind) => {
        const mine = feastTaste.filter((t) => t.kind === kind);
        if (!mine.length) return [];
        return [{ kind, weight: round(pairScore(mine.map((t) => ({ score: Number(t.weight), confidence: Number(t.confidence) })))) }];
      }).sort(byWeight)
    : [];

  const savedPlaceIds = new Set((savedMatches ?? []).filter((m) => m.kind === 'place').map((m) => Number(m.ref)));
  const brief = {
    generated_at: new Date().toISOString(),
    place,
    scene,
    feast: {
      reactions: feastRx?.length ?? 0,
      use_taste: (feastRx?.length ?? 0) >= FEAST_MIN_REACTIONS,
      kinds: feastKinds,
    },
    explore: {
      // 線索最少的，但不含分數最高的兩類（那是已經知道喜歡的，不算探索）
      place: place.slice(2).sort((a, b) => a.evidence - b.evidence || a.weight - b.weight).slice(0, EXPLORE_PLACE).map((r) => r.key),
      feast: feastTaste ? (Object.keys(FEAST_KINDS) as string[]).filter((k) => !feastTaste.some((t) => t.kind === k)) : [],
    },
    saved: {
      places: savedPlaceIds.size,
      feast: (savedMatches ?? []).filter((m) => m.kind === 'feast').length,
      guides: guideStops ? new Set(guideStops.filter((s) => s.place_id != null && savedPlaceIds.has(s.place_id)).map((s) => s.guide_id)).size : 0,
      food_kinds: (savedKinds ?? []).map((k) => ({ kind: k.kind, n: Number(k.n) })),
    },
    avoid: {
      places: (places ?? []).filter((p) => Object.values(p.reactions ?? {}).includes('nope')).map((p) => p.name),
      feast: [...new Set((feastRx ?? []).filter((r) => r.reaction === 'nope').map((r) => r.name))],
    },
    unavailable: [...new Set(unavailable)],
  };
  process.stdout.write(JSON.stringify(brief, null, 2) + '\n');
}

main().catch((err) => {
  console.error(`[taste-brief] 失敗：${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
