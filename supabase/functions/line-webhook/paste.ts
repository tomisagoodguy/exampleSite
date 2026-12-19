/**
 * 📋 貼文字變行程：拆名稱在 pasteparse.ts（純邏輯，網頁共用）；這裡對網站上的地點、存進想做清單。
 * 查 Google 只在按「收藏」時、每次最多 PASTE_LOOKUP_MAX 個（用既有的地點搜尋與每月額度，不加新的 API）；
 * 查不到或額度用完就先記名稱（跟「想去 XX」新點子一樣），到網站補地址。
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { decide as decideLink } from './linkparse.ts';
import { keepExisting, saveCandidate, searchPlaces, withBadges } from './linkshare.ts';
import { decide as decideWish, ensureLike, guessCategory, search as searchWish, type WishPlace } from './wish.ts';

/** 一次收藏最多查幾個 Google（Google 專案每天 100 次） */
export const PASTE_LOOKUP_MAX = 6;

export interface PasteItem {
  name: string;
  /** 網站上已經有的同名地點 */
  existing: { id: number; name: string; status: string } | null;
}

/** 對網站上的地點（不查 Google）：唯一對到的標出來，對到好幾個或沒對到的當新的 */
export async function resolvePaste(db: SupabaseClient, names: string[]): Promise<PasteItem[]> {
  return await Promise.all(
    names.map(async (name) => {
      const picked = decideWish(name, await searchWish(db, name));
      const existing = picked && picked !== 'ask' ? { id: picked.id, name: picked.name, status: picked.status } : null;
      return { name, existing };
    }),
  );
}

export interface PasteSaveResult {
  lines: string[];
  saved: number;
  /** 只記了名稱、還沒有地址的 */
  nameOnly: number;
}

const firstLine = (s: string) => s.split('\n')[0];

/** 一個個存：網站上有的按 👍；沒有的查 Google 對到就帶地址存，對不到就只記名稱 */
export async function savePasted(
  db: SupabaseClient,
  pass: string,
  actor: string,
  names: string[],
  via: 'LINE' | '網頁',
): Promise<PasteSaveResult> {
  const lines: string[] = [];
  let saved = 0;
  let nameOnly = 0;
  let lookups = 0;
  let googleDown = false;
  for (const name of names) {
    try {
      const picked = decideWish(name, await searchWish(db, name));
      if (picked && picked !== 'ask') {
        const res = await keepExisting(db, pass, actor, picked);
        lines.push(firstLine(res.text));
        saved++;
        continue;
      }
      if (!googleDown && lookups < PASTE_LOOKUP_MAX) {
        lookups++;
        const found = await searchPlaces(db, name);
        if (found.failure) googleDown = true;
        const d = decideLink('search', found.places, name);
        if (d.sure) {
          const [c] = await withBadges(db, [d.sure]);
          const res = await saveCandidate(db, pass, actor, c, null, via);
          lines.push(firstLine(res.text));
          saved++;
          continue;
        }
      }
      const { data, error } = await db.rpc('dating_map_propose', {
        p_passphrase: pass,
        p_name: name,
        p_category: guessCategory(name),
        p_note: `📋 從貼文拆出來的（${via}）`,
        p_proposed_by: actor,
        p_status: 'proposed',
      });
      if (error) throw error;
      await ensureLike(db, pass, data as WishPlace, actor);
      lines.push(`📝 ${name}（還沒有地址）`);
      saved++;
      nameOnly++;
    } catch (err) {
      console.error('[line-webhook] 貼文收藏失敗', err instanceof Error ? err.message : JSON.stringify(err));
      lines.push(`⚠️ ${name} 沒存到`);
    }
  }
  return { lines, saved, nameOnly };
}

/** 收藏完的回覆（LINE 與網頁共用） */
export function pasteSavedText(res: PasteSaveResult): string {
  const head = res.saved ? `📋 收藏了 ${res.saved} 個到想做清單` : '📋 這次沒有存到';
  const tail = res.nameOnly ? `\n📝 的還沒有地址，到網站「提案中」補上就會出現在地圖` : '';
  return `${head}\n${res.lines.join('\n')}${tail}`;
}

/** 拆完的確認文字：列出名稱，網站上已經有的標出來 */
export function pasteListText(items: PasteItem[]): string {
  const rows = items.map((it, i) => {
    const mark = !it.existing ? '' : it.existing.status === 'done' ? '（去過了）' : it.existing.status === 'idea' ? '（在願望清單）' : '（已在清單）';
    return `${i + 1}. ${it.name}${mark}`;
  });
  return `📋 從貼文拆出 ${items.length} 個地點：\n${rows.join('\n')}\n\n按「全部收藏」，或一個個按 📌；不是地點的不用理它`;
}
