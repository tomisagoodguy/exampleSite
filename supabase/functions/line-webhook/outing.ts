/** 出遊推薦的流程：收到按鈕或文字，查資料，交給 cards.ts 排版 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { blindFoodMessage, detailText, foodMenu, foodMessage, multiTripMessage, planMessage, plansMessage, priceMenu, storyText, typeMenu, type Message, type OutingStep } from './cards.ts';
import { FOOD, PRICE_TIER, findFood, getSavedLocation, isValidCoord } from './food.ts';
import { findBlindFood } from './pick.ts';
import { fetchGuideStories } from './stories.ts';
import { fetchGuide, planFor, suggest, suggestMulti, SUGGEST_LABEL, type Plan } from './suggest.ts';
import { transitReport } from './tdx.ts';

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
  if (d.s === 'info' || d.s === 'story') return isId(d.g);
  if (d.s === 'tr') return isCoord(d.p) && typeof d.n === 'string' && d.n.length <= 40;
  if (d.s === 'eat' || d.s === 'food' || d.s === 'price' || d.s === 'blind') {
    return (
      Object.hasOwn(FOOD, String(d.c)) && isCoord(d.p) && typeof d.n === 'string' &&
      (d.d === undefined || isDate(d.d)) && Number.isInteger(d.o) && (d.o as number) >= 0 &&
      (d.pr === undefined || Object.hasOwn(PRICE_TIER, String(d.pr))) &&
      (d.any === undefined || d.any === 1) &&
      (d.clr === undefined || d.clr === 1)
    );
  }
  return false;
}

/** 寫一筆推薦紀錄；失敗只記 console.error，絕不影響原本回覆 */
export async function logOuting(
  db: SupabaseClient,
  params: {
    kind: 'weekly' | 'suggest';
    guideId: number;
    targetDate: string;
    person: string;
    replacedLogId?: number;
  },
  pass?: string
): Promise<number | undefined> {
  const secret = pass ?? Deno.env.get('DATING_MAP_PASSPHRASE') ?? '';
  if (!secret) {
    console.error('[line-webhook] 寫推薦紀錄失敗：DATING_MAP_PASSPHRASE 未設定');
    return undefined;
  }
  try {
    const { data, error } = await db.rpc('dating_map_log_outing', {
      p_passphrase: secret,
      p_kind: params.kind,
      p_guide_id: params.guideId,
      p_target_date: params.targetDate,
      p_person: params.person,
      p_replaced_log_id: params.replacedLogId ?? null,
    });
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
            })
          : undefined;
        return planMessage(plan, step.x, step.w, logId);
      }
    case 'type':
      return typeMenu(step.km, step.x, step.w);
    case 'eat':
      return foodMenu(step);
    case 'price':
      return priceMenu(step);
    case 'info': {
      const guide = await fetchGuide(db, step.g);
      if (!guide) return { type: 'text', text: '這條懶人包已經刪掉了，按「換一個」看別的' };
      // 故事讀不到就不標，詳細照常
      const stories = await fetchGuideStories(db, guide);
      const storied = new Set((stories?.stops ?? []).map((s) => s.story.place_id));
      return { type: 'text', text: detailText(guide, true, storied) };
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
      return 'failure' in result ? { type: 'text', text: `⚠️ ${result.failure}，晚點再試` } : foodMessage(step, result);
    }
    case 'tr':
      return { type: 'text', text: await transitReport({ lat: step.p[0], lng: step.p[1], name: step.n }, now) };
    case 'blind': {
      const result = await findBlindFood(db, step, now);
      return 'failure' in result ? { type: 'text', text: `⚠️ ${result.failure}，晚點再試` } : blindFoodMessage(step, result, now);
    }
  }
}

export interface WeeklyPick {
  guide: number;
  date: string;
  why?: string;
}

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
