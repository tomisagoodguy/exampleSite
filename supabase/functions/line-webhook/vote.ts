/** 🗳️ 意見不同時投票：呼叫 SQL RPC（規則都在 SQL），LINE 與網頁（經 /web）走同一組 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import type { Choice, VoteStart, VoteState } from './vote-core.ts';

export async function startVote(db: SupabaseClient, pass: string, date: string, by: string | null): Promise<VoteStart> {
  const { data, error } = await db.rpc('dating_map_vote_start', { p_passphrase: pass, p_target_date: date, p_by: by });
  if (error) throw error;
  return data as VoteStart;
}

export async function castVote(db: SupabaseClient, pass: string, id: number, person: string, choice: Choice): Promise<VoteState> {
  const { data, error } = await db.rpc('dating_map_vote_cast', { p_passphrase: pass, p_vote_id: id, p_person: person, p_choice: choice });
  if (error) throw error;
  return data as VoteState;
}

export async function currentVote(db: SupabaseClient, pass: string): Promise<VoteState | null> {
  const { data, error } = await db.rpc('dating_map_vote_current', { p_passphrase: pass });
  if (error) throw error;
  return (data as VoteState | null) ?? null;
}

export async function cancelVote(db: SupabaseClient, pass: string, id: number): Promise<boolean> {
  const { data, error } = await db.rpc('dating_map_vote_cancel', { p_passphrase: pass, p_vote_id: id });
  if (error) throw error;
  return data === true;
}

/** 投票要配的週末：今天起最近的週六（週六當天下午三點前算今天）；沒有就下週六 */
export function voteDate(weekend: string[]): string | null {
  return weekend[0] ?? null;
}
