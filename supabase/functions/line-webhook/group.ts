/**
 * 兩人群組模式：阿康和寶寶把 bot 拉進同一個 LINE 群組，在群組打「綁定群組」後，
 * 兩人共用的通知（💞 你們都想去）改成推一則到群組；每日推播、記帳、各自的口味照舊在私訊。
 * 綁定存在 dating_map_settings 的 line_group（RPC dating_map_set_line_group）。
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

export interface LineGroup {
  id: string;
  by: string;
  at: string;
}

export const GROUP_ID_RE = /^C[0-9a-f]{32}$/;

export const GROUP_HELP =
  '👋 我是破關地圖小幫手\n\n' +
  '在這個群組打「綁定群組」，兩個人都想去的路線（💞 你們都想去）就會推到這裡，不用各收一則。\n' +
  '群組裡一樣可以打：去哪玩、找吃的、附近有什麼、想做清單、我的收藏，或丟 Google 地圖／IG 連結收藏、傳照片打卡。\n' +
  '記帳和每日推播還是在私訊。';

export function parseGroup(value: unknown): LineGroup | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== 'string' || !GROUP_ID_RE.test(v.id)) return null;
  return { id: v.id, by: typeof v.by === 'string' ? v.by : '', at: typeof v.at === 'string' ? v.at : '' };
}

/** 讀綁定的群組；沒綁或讀不到回 null（呼叫端改推私訊） */
export async function boundGroup(db: SupabaseClient): Promise<LineGroup | null> {
  const { data, error } = await db.from('dating_map_settings').select('value').eq('key', 'line_group').maybeSingle();
  if (error) {
    console.error('[line-webhook] 讀群組設定失敗', error.message);
    return null;
  }
  return parseGroup((data as { value?: unknown } | null)?.value);
}

export async function setGroup(db: SupabaseClient, pass: string, actor: string, groupId: string | null): Promise<void> {
  const { error } = await db.rpc('dating_map_set_line_group', { p_passphrase: pass, p_group_id: groupId, p_actor: actor });
  if (error) throw error;
}

/** 群組裡只回這些指令，避免把聊天內容當成記帳 */
export const GROUP_SILENT_TYPES = new Set(['draft', 'undo', 'month', 'balance', 'form']);

export function groupStatusText(group: LineGroup | null, here: string | null): string {
  if (!group) return '目前沒有綁定群組，💞 你們都想去會各自私訊。\n在你們兩人的群組裡打「綁定群組」就好。';
  const day = group.at ? `（${group.by || '有人'} 在 ${Number(group.at.slice(5, 7))}/${Number(group.at.slice(8, 10))} 綁定）` : '';
  if (here && here === group.id) return `✅ 就是這個群組${day}，💞 你們都想去會推到這裡`;
  return `已經綁定另一個群組${day}。要改成這裡就在這個群組打「綁定群組」`;
}
