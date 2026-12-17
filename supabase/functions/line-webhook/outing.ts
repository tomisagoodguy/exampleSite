/** 出遊推薦的流程：收到按鈕或文字，查資料，交給 cards.ts 排版 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { blindFoodMessage, detailText, foodMenu, foodMessage, listMenu, multiTripMessage, planMessage, plansMessage, priceMenu, storyText, typeMenu, type Message, type OutingStep } from './cards.ts';
import { FOOD, PRICE_TIER, findFood, getSavedLocation, isValidCoord } from './food.ts';
import { isListPick, isMeal } from './foodrules.ts';
import { listedNearStops, listedNearText } from './foodlists.ts';
import { findBlindFood } from './pick.ts';
import { fetchGuideStories } from './stories.ts';
import { fetchGuide, isWet, planFor, suggest, suggestMulti, SUGGEST_LABEL, type DayWeather, type Plan } from './suggest.ts';
import { transitReport } from './tdx.ts';
import { shareLink, shareText } from './share-core.ts';

const PICKS_MAX = 5;
const WHY_MAX = 80;

const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;
const isIds = (v: unknown): v is number[] => Array.isArray(v) && v.every(isId);
const isKm = (v: unknown) => v === undefined || (typeof v === 'number' && Number.isFinite(v));
const isWhen = (v: unknown) => v === undefined || v === 'tmr' || v === 'wknd';
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const isCoord = (v: unknown) => Array.isArray(v) && v.length === 2 && isValidCoord(v[0], v[1]);

export function isOutingStep(data: unknown): data is OutingStep {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  if (d.s === 'go') {
    return (
      Object.hasOwn(SUGGEST_LABEL, String(d.k)) &&
      isIds(d.x) &&
      isKm(d.km) &&
      isWhen(d.w) &&
      (d.l === undefined || isId(d.l))
    );
  }
  if (d.s === 'type') return isIds(d.x) && isKm(d.km) && isWhen(d.w);
  if (d.s === 'info' || d.s === 'story' || d.s === 'share' || d.s === 'unshare') return isId(d.g);
  if (d.s === 'take' || d.s === 'like' || d.s === 'save') return isId(d.g) && isDate(d.d) && (d.l === undefined || isId(d.l));
  if (d.s === 'tr') return isCoord(d.p) && typeof d.n === 'string' && d.n.length <= 40;
  if (d.s === 'eat' || d.s === 'food' || d.s === 'price' || d.s === 'blind' || d.s === 'lists') {
    return (
      Object.hasOwn(FOOD, String(d.c)) && isCoord(d.p) && typeof d.n === 'string' &&
      (d.d === undefined || isDate(d.d)) && Number.isInteger(d.o) && (d.o as number) >= 0 &&
      (d.pr === undefined || Object.hasOwn(PRICE_TIER, String(d.pr))) &&
      (d.m === undefined || isMeal(d.m)) &&
      (d.l === undefined || isListPick(d.l)) &&
      (d.any === undefined || d.any === 1) &&
      (d.clr === undefined || d.clr === 1)
    );
  }
  return false;
}

/** 推薦紀錄記的天氣：會下雨 wet、不會 dry，查不到 undefined（情境喜好用） */
export const weatherTag = (w: DayWeather | null | undefined): 'wet' | 'dry' | undefined => (w ? (isWet(w) ? 'wet' : 'dry') : undefined);

/** 寫一筆推薦紀錄；失敗只記 console.error，絕不影響原本回覆 */
export async function logOuting(
  db: SupabaseClient,
  params: {
    kind: 'weekly' | 'suggest' | 'daily';
    guideId: number;
    targetDate: string;
    person: string;
    replacedLogId?: number;
    weather?: 'wet' | 'dry';
  },
  pass?: string
): Promise<number | undefined> {
  const secret = pass ?? Deno.env.get('DATING_MAP_PASSPHRASE') ?? '';
  if (!secret) {
    console.error('[line-webhook] 寫推薦紀錄失敗：DATING_MAP_PASSPHRASE 未設定');
    return undefined;
  }
  const args = {
    p_passphrase: secret,
    p_kind: params.kind,
    p_guide_id: params.guideId,
    p_target_date: params.targetDate,
    p_person: params.person,
    p_replaced_log_id: params.replacedLogId ?? null,
  };
  try {
    let { data, error } = await db.rpc('dating_map_log_outing', params.weather ? { ...args, p_weather: params.weather } : args);
    // SQL 還沒換成有 p_weather 的版本（PGRST202 找不到函式）：不帶天氣再寫一次
    if (error && params.weather && error.code === 'PGRST202') {
      ({ data, error } = await db.rpc('dating_map_log_outing', args));
    }
    if (error) {
      console.error('[line-webhook] 寫推薦紀錄失敗', error.message);
      return undefined;
    }
    const id = Number(data);
    return Number.isInteger(id) && id > 0 ? id : undefined;
  } catch (err) {
    console.error('[line-webhook] 寫推薦紀錄例外', err instanceof Error ? err.message : 'unknown');
    return undefined;
  }
}

export async function outingMessage(
  db: SupabaseClient,
  step: OutingStep,
  actor?: string,
  now: Date = new Date()
): Promise<Message> {
  switch (step.s) {
    case 'go':
      if (step.k === 'multi') {
        const trip = await suggestMulti(db, { shown: step.x, when: step.w }, now);
        return trip
          ? multiTripMessage(trip, step.x, step.w)
          : { type: 'text', text: '目前還沒有多日行程懶人包，可以先傳「明天隨便挑」看一日行程' };
      } {
        const saved = actor
          ? await getSavedLocation(db, actor).catch((err) => {
              console.error('[line-webhook] 讀取定位例外', err instanceof Error ? err.message : 'unknown');
              return null;
            })
          : null;
        const origin = saved ? { lat: saved.lat, lng: saved.lng, label: '目前位置' } : undefined;
        const plan = await suggest(db, { kind: step.k, km: step.km, shown: step.x, when: step.w, origin, person: actor }, now);
        const logId = actor
          ? await logOuting(db, {
              kind: 'suggest',
              guideId: plan.pick.candidate.guide.id,
              targetDate: plan.pick.date,
              person: actor,
              replacedLogId: step.l,
              weather: weatherTag(plan.pick.weather),
            })
          : undefined;
        return planMessage(plan, step.x, step.w, logId);
      }
    case 'take':
      return { type: 'text', text: actor ? await takeGuide(db, actor, step) : '這個按鈕只記得 LINE 帳號有登記的人' };
    case 'like':
    case 'save':
      return { type: 'text', text: actor ? await reactGuide(db, actor, step.s, step) : '這個按鈕只記得 LINE 帳號有登記的人' };
    case 'type':
      return typeMenu(step.km, step.x, step.w);
    case 'eat':
      return foodMenu(step, { now });
    case 'lists':
      return listMenu(step, now);
    case 'price':
      return priceMenu(step);
    case 'info': {
      const guide = await fetchGuide(db, step.g);
      if (!guide) return { type: 'text', text: '這條懶人包已經刪掉了，按「換一個」看別的' };
      // 故事讀不到就不標，詳細照常
      const stories = await fetchGuideStories(db, guide);
      const storied = new Set((stories?.stops ?? []).map((s) => s.story.place_id));
      // 每站 800 公尺內名氣最高的名單美食；名單讀不到就不加
      const nearFood = await listedNearStops(db, guide.stops.map((s) => ({ lat: s.place?.lat ?? null, lng: s.place?.lng ?? null })));
      return { type: 'text', text: detailText(guide, true, storied, nearFood) };
    }
    case 'share': {
      if (!actor) return { type: 'text', text: '這個按鈕只給 LINE 帳號有登記的人用' };
      const guide = await fetchGuide(db, step.g);
      if (!guide) return { type: 'text', text: '這條懶人包已經刪掉了，按「換一個」看別的' };
      const token = await openShareLink(db, guide.id, actor);
      return { type: 'text', text: shareText(guide, shareLink(token)) };
    }
    case 'unshare': {
      if (!actor) return { type: 'text', text: '這個按鈕只給 LINE 帳號有登記的人用' };
      const closed = await closeShareLink(db, step.g);
      if (closed === null) return { type: 'text', text: '沒關成功，等一下再按一次' };
      return { type: 'text', text: closed ? '🔒 分享連結關掉了，之前傳出去的連結打不開了；要再分享按「📤 傳給朋友」會換新網址' : '這條本來就沒有開分享連結' };
    }
    case 'story': {
      const guide = await fetchGuide(db, step.g);
      if (!guide) return { type: 'text', text: '這條懶人包已經刪掉了，按「換一個」看別的' };
      const stories = await fetchGuideStories(db, guide);
      if (!stories) return { type: 'text', text: '📖 景點故事暫時讀不到，晚點再試；行程照卡片走就好' };
      if (!stories.stops.length) {
        return { type: 'text', text: '📖 這條路線還沒有寫好的景點故事（故事都要找到可靠出處才會寫），先看「📖 詳細」' };
      }
      return { type: 'text', text: storyText(guide, stories) };
    }
    case 'food': {
      const result = await findFood(db, step, now);
      if (!('failure' in result)) return foodMessage(step, result);
      // Google 查不到（例如今天配額用完）時，改列資料庫裡附近的名單美食，不用 Google
      const listed = await listedNearText(db, { lat: step.p[0], lng: step.p[1] }, step.n, 1.5, 5);
      return {
        type: 'text',
        text: listed.count
          ? `⚠️ ${result.failure}，營業時間查不到，先給你附近名單上的店：\n\n${listed.text}`
          : `⚠️ ${result.failure}，晚點再試`,
      };
    }
    case 'tr':
      return { type: 'text', text: await transitReport({ lat: step.p[0], lng: step.p[1], name: step.n }, now) };
    case 'blind': {
      const result = await findBlindFood(db, step, now);
      return 'failure' in result ? { type: 'text', text: `⚠️ ${result.failure}，晚點再試` } : blindFoodMessage(step, result, now);
    }
  }
}

/** 「👍 就去這條」：記成選了這條（加分線索），週一會一起問玩得如何 */
async function takeGuide(db: SupabaseClient, actor: string, step: { g: number; d: string; l?: number }): Promise<string> {
  const pass = Deno.env.get('DATING_MAP_PASSPHRASE') ?? '';
  if (!pass) return '沒記到，等一下再按一次';
  try {
    const { data: title, error } = await db.rpc('dating_map_outing_pick', {
      p_passphrase: pass,
      p_person: actor,
      p_guide_id: step.g,
      p_target_date: step.d,
      p_log_id: step.l ?? null,
    });
    if (error) throw error;
    const day = `${Number(step.d.slice(5, 7))}/${Number(step.d.slice(8, 10))}`;
    // 週一的回饋詢問只問上週六日的推薦
    const dow = new Date(`${step.d}T00:00:00Z`).getUTCDay();
    const ask = dow === 0 || dow === 6 ? '；玩完隔週一會問你們覺得如何' : '';
    return `👍 就去「${title || '這條'}」（${day}）！記下了，之後會多推這類的${ask}`;
  } catch (err) {
    console.error('[line-webhook] 記錄選擇失敗', err instanceof Error ? err.message : JSON.stringify(err));
    return '沒記到，等一下再按一次';
  }
}

/** ❤️ 喜歡／📌 收藏的回覆 */
export function reactText(reaction: 'like' | 'save', title: string): string {
  return reaction === 'like'
    ? `❤️ 記下了，之後多推「${title}」這類的`
    : `📌 收進收藏了：「${title}」。想看收藏的路線傳「我的收藏」`;
}

/** 每日推播的 ❤️ 喜歡、📌 收藏：記在推薦紀錄（加分線索），重按不改 */
async function reactGuide(db: SupabaseClient, actor: string, reaction: 'like' | 'save', step: { g: number; d: string; l?: number }): Promise<string> {
  const pass = Deno.env.get('DATING_MAP_PASSPHRASE') ?? '';
  if (!pass) return '沒記到，等一下再按一次';
  try {
    const { data: title, error } = await db.rpc('dating_map_outing_react', {
      p_passphrase: pass,
      p_person: actor,
      p_guide_id: step.g,
      p_target_date: step.d,
      p_reaction: reaction,
      p_log_id: step.l ?? null,
    });
    if (error) throw error;
    return reactText(reaction, String(title || '這條'));
  } catch (err) {
    console.error('[line-webhook] 記錄喜歡／收藏失敗', err instanceof Error ? err.message : JSON.stringify(err));
    return '沒記到，等一下再按一次';
  }
}

import type { WeeklyPick } from './saved.ts';
export type { WeeklyPick };

export function isWeeklyPicks(v: unknown): v is WeeklyPick[] {
  return (
    Array.isArray(v) && v.length > 0 && v.length <= PICKS_MAX &&
    v.every((p) => isId(p?.guide) && isDate(p.date) && (p.why === undefined || (typeof p.why === 'string' && p.why.length <= WHY_MAX)))
  );
}

/** 推播前先讓排程知道哪一站沒開、哪裡沒查到，它才能換掉 */
function report({ pick: { candidate, date, weather }, hours }: Plan) {
  const names = (state: string) =>
    candidate.guide.stops.filter((s) => s.place && hours.on(s.place.id, date).state === state).map((s) => s.label);
  return { guide: candidate.guide.id, date, weather, closed: names('closed'), unknown: names('unknown'), failure: hours.failure };
}

export async function weeklyMessage(db: SupabaseClient, picks: WeeklyPick[]) {
  const plans = await planFor(db, picks);
  const message = plansMessage(plans, picks.map((p) => p.why), picks.map((p) => p.guide));
  return { message, report: plans.map(report) };
}

/** 開（或拿回原本的）分享連結；SQL 還沒跑或失敗回 null，照樣分享文字 */
export async function openShareLink(db: SupabaseClient, guideId: number, actor: string): Promise<string | null> {
  const pass = Deno.env.get('DATING_MAP_PASSPHRASE') ?? '';
  if (!pass) return null;
  try {
    const { data, error } = await db.rpc('dating_map_share_guide', { p_passphrase: pass, p_guide_id: guideId, p_by: actor });
    if (error) throw error;
    return typeof data === 'string' ? data : null;
  } catch (err) {
    console.error('[line-webhook] 開分享連結失敗', err instanceof Error ? err.message : 'unknown');
    return null;
  }
}

/** 關掉分享連結：true 關了、false 本來就沒開、null 失敗 */
async function closeShareLink(db: SupabaseClient, guideId: number): Promise<boolean | null> {
  const pass = Deno.env.get('DATING_MAP_PASSPHRASE') ?? '';
  if (!pass) return null;
  try {
    const { data, error } = await db.rpc('dating_map_unshare_guide', { p_passphrase: pass, p_guide_id: guideId });
    if (error) throw error;
    return data === true;
  } catch (err) {
    console.error('[line-webhook] 關分享連結失敗', err instanceof Error ? err.message : 'unknown');
    return null;
  }
}
