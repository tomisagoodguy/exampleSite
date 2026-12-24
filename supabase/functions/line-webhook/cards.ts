/** LINE 卡片（Flex Message）的排版：只把資料排成畫面，不查資料 */
import { nearLine, type NearShop } from './foodlists.ts';
import { FOOD, FOOD_PAGE, PRICE_TIER, type FoodKind, type FoodResult, type FoodStep, type NearListed, type PriceTier, type Restaurant } from './food.ts';
import { EXPERT, LISTS, LIST_ORDER, MEALS, MEAL_ORDER, fitText, kindsFor, listInfo, resolveWhen, taipeiClock, whenText, type Meal } from './foodrules.ts';
import { spansText, timeConflict, type HoursLookup } from './hours.ts';
import { mealGreeting, pickBlindKind, type BlindResult, type BlindStep } from './pick.ts';
import { aqiLevel } from './aqi.ts';
import { tdxConfigured } from './tdx.ts';
import { dryText, encodeKeep, encodeSwap, encodeUndo, needsPlanB, rainPackLine, swapFor, type RainCheck } from './rain.ts';
import {
  isDone,
  isLocated,
  isWet,
  isWindy,
  isWish,
  AQI_POOR,
  type DayWeather,
  SUGGEST_LABEL,
  withShown,
  type GuideRow,
  type LocatedPlace,
  type MultiTrip,
  type MultiTripDay,
  type Plan,
  type Stop,
  type SuggestKind,
  type SuggestWhen,
} from './suggest.ts';
import type { LightUpView } from './lightup.ts';
import type { MonthPick } from './month-picks.ts';
import { axisCountText, axisPercent, nextStepText, POINTS_RULE_TEXT, type ExploreResult } from './explore-rules.ts';
import { SITE_URL } from './richmenu.ts';
import { encodeVote, optionBy, optionTitle, resultText, ruleText, waitingText, type NameOf, type VoteState } from './vote-core.ts';
import { mealLines, type MealStop } from './mealstop.ts';
import { teaserBody, type GuideStories } from './stories.ts';
import { FEEDBACK_OPTIONS, type FeedbackItem } from './feedback-core.ts';
import { guideStopHonest, honestLine } from './honest.ts';
import {
  BUDGETS,
  FEAST_KINDS,
  FEAST_KIND_ORDER,
  FEAST_TITLE,
  ANY_DAY,
  EXPLORE_TEXT,
  reactionLabel,
  reactionText,
  type FeastReaction,
  daysLeftText,
  feastDay,
  feastDistanceText,
  holidayNote,
  kindPickLabel,
  type Budget,
  type FeastDate,
  type FeastKindPick,
  type FeastOrigin,
  type FeastPick,
  type FeastResult,
} from './feast-rules.ts';

/**
 * 卡片按鈕的 postback。go 再推薦一條（km 目前這條的距離、x 看過的、w 日期模式、l 被換掉的推薦紀錄 id）、info 詳細、story 聽故事、type 挑類型、eat 挑吃的、price 挑價位、food 找店、
 * take 就去這條（g 懶人包、d 出遊日、l 這張卡片的推薦紀錄 id；記成加分線索）。
 * 跟帳無關，不限誰按
 */
export type OutingStep =
  | { s: 'go'; k: SuggestKind; km?: number; x: number[]; w?: SuggestWhen; l?: number }
  | { s: 'info'; g: number }
  | { s: 'story'; g: number }
  /** 📤 傳給朋友（開分享連結＋乾淨文字）、🔒 關掉分享連結（share-core.ts） */
  | { s: 'share'; g: number }
  | { s: 'unshare'; g: number }
  | { s: 'take'; g: number; d: string; l?: number }
  /** 每日推播的 ❤️ 喜歡、📌 收藏（加分線索；收藏另外列在「我的收藏」） */
  | { s: 'like'; g: number; d: string; l?: number }
  | { s: 'save'; g: number; d: string; l?: number }
  | { s: 'type'; km?: number; x: number[]; w?: SuggestWhen }
  | (Omit<FoodStep, 's'> & { s: 'eat' })
  | (Omit<FoodStep, 's'> & { s: 'price' })
  /** 挑美食名單（米其林、必比登、500碗…） */
  | (Omit<FoodStep, 's'> & { s: 'lists' })
  | FoodStep
  | BlindStep
  /** tr 即時交通：p 座標、n 地名（卡片第一站或 LINE 定位） */
  | { s: 'tr'; p: [number, number]; n: string };

/** 週一要問的一條（和網頁回饋卡同一個形狀，feedback-core.ts） */
export type FeedbackDueItem = FeedbackItem;

/** 回饋選項：網頁懶人包分頁的回饋卡用同一份（feedback-core.ts） */
export { FEEDBACK_OPTIONS };

type Flex = Record<string, unknown>;
export type Message = { type: 'text'; text: string } | { type: 'flex'; altText: string; contents: Flex };

/** 破關地圖白天的日系繪本色；LINE 卡片不會跟著深色模式換色，所以每個顏色都寫明 */
const C = {
  paper: '#FFFCF6', ink: '#3E3A39', soft: '#6F6764', line: '#E6DDD0', sky: '#DDEFF5',
  yellow: '#FFE39A', green: '#D5E8CF', coral: '#B8432F', coralBg: '#FBE3DC', link: '#1F6E8C',
  lantern: '#F0894B',
};
const TEXT_MAX = 4500;
const ALT_MAX = 300;
const POSTBACK_MAX = 300;
const NAME_MAX = 20;
const CAROUSEL_MAX = 12;
const TEASER_MAX = 60;
const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];
const DURATION_TEXT: Record<string, string> = { half: '半日', day: '一日', multi: '多日' };
const SEASON_LABEL: Record<string, string> = { spring: '🌸 春', summer: '☀️ 夏', autumn: '🍁 秋', winter: '❄️ 冬' };

const clip = (s: string, max: number) => (Array.from(s).length > max ? `${Array.from(s).slice(0, max - 1).join('')}…` : s);
const seasonText = (seasons: string[] | null | undefined) =>
  seasons?.length ? seasons.map((s) => SEASON_LABEL[s] ?? s).join('・') : '四季皆宜';
const weekday = (date: string) => `週${WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()]}`;
const dayText = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${weekday(date).slice(1)}）`;
const mapUrl = (p: { lat: number; lng: number }) => `https://maps.google.com/?q=${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;

const text = (value: string, style: Flex = {}): Flex => ({ type: 'text', text: value, wrap: true, size: 'sm', color: C.ink, ...style });
const column = (contents: Flex[], style: Flex = {}): Flex => ({ type: 'box', layout: 'vertical', contents, ...style });
const row = (contents: Flex[], style: Flex = {}): Flex => ({ type: 'box', layout: 'horizontal', contents, ...style });
const line: Flex = { type: 'separator', color: C.line, margin: 'lg' };
const note = (value: string, bg = C.sky, color = C.ink): Flex =>
  column([text(value, { color })], { backgroundColor: bg, cornerRadius: 'md', paddingAll: 'md', margin: 'md' });

/** LINE postback data 上限 300 字元；超出時優先丟掉推薦紀錄 id（l）以免被 LINE 拒收 */
export function encodeOutingStep(step: OutingStep): string {
  const raw = JSON.stringify(step);
  if (raw.length <= POSTBACK_MAX) return raw;
  if ((step.s === 'go' || step.s === 'take') && step.l !== undefined) {
    const { l: _drop, ...rest } = step;
    return JSON.stringify(rest);
  }
  return raw;
}

/** 即時交通按鈕的 postback；座標取到小數 5 位，地名剪短，避免超過 300 字元 */
export const transitStep = (p: { lat: number; lng: number; name: string }): OutingStep => ({
  s: 'tr',
  p: [Number(p.lat.toFixed(5)), Number(p.lng.toFixed(5))],
  n: clip(p.name, NAME_MAX),
});

/** 高 44px 以上才好按；兩顆一排 */
function button(label: string, step: OutingStep, bg = C.yellow): Flex {
  return column([text(label, { align: 'center', weight: 'bold', wrap: false, adjustMode: 'shrink-to-fit' })], {
    backgroundColor: bg,
    cornerRadius: 'lg',
    height: '46px',
    justifyContent: 'center',
    paddingStart: 'sm',
    paddingEnd: 'sm',
    flex: 1,
    action: { type: 'postback', label: clip(label, NAME_MAX), data: encodeOutingStep(step), displayText: label },
  });
}

function rawPostbackButton(label: string, data: string, bg = C.sky): Flex {
  return column([text(label, { align: 'center', weight: 'bold', wrap: false, adjustMode: 'shrink-to-fit' })], {
    backgroundColor: bg,
    cornerRadius: 'lg',
    height: '46px',
    justifyContent: 'center',
    paddingStart: 'sm',
    paddingEnd: 'sm',
    flex: 1,
    action: { type: 'postback', label: clip(label, NAME_MAX), data, displayText: label },
  });
}

/** 跟 button 同樣式，但按下是送出文字指令；text 要跟 parse.ts 的 COMMANDS 一致 */
function sayButton(label: string, say: string, bg = C.sky): Flex {
  return column([text(label, { align: 'center', weight: 'bold', wrap: false, adjustMode: 'shrink-to-fit' })], {
    backgroundColor: bg,
    cornerRadius: 'lg',
    height: '46px',
    justifyContent: 'center',
    paddingStart: 'sm',
    paddingEnd: 'sm',
    flex: 1,
    action: { type: 'message', label: clip(label, NAME_MAX), text: say },
  });
}

const whenField = (when: SuggestWhen): { w?: SuggestWhen } => (when === 'wknd' ? { w: 'wknd' } : {});

function grid(buttons: Flex[], full?: Flex | Flex[]): Flex {
  const rows: Flex[] = [];
  for (let i = 0; i < buttons.length; i += 2) {
    const pair = buttons.slice(i, i + 2);
    rows.push(row(pair.length === 2 ? pair : [...pair, { type: 'filler' }], { spacing: 'sm' }));
  }
  const tail = Array.isArray(full) ? full : full ? [full] : [];
  if (tail.length) rows.push(row(tail, { spacing: 'sm' }));
  return column(rows, { spacing: 'sm', paddingAll: 'lg', paddingTop: 'md', backgroundColor: C.paper });
}

const bubble = (body: Flex[], buttons: Flex[], size: string, full?: Flex | Flex[]): Flex => ({
  type: 'bubble',
  size,
  body: column(body, { backgroundColor: C.paper, paddingAll: 'xl', paddingBottom: 'md' }),
  footer: grid(buttons, full),
  styles: { footer: { backgroundColor: C.paper } },
});

/** 整列都能點，不用對準圖示 */
function mapRow(left: Flex[], url: string | null): Flex {
  const pin = column([text('📍', { align: 'center', size: 'lg' }), text('地圖', { align: 'center', size: 'xxs', color: C.link })], {
    width: '40px',
    flex: 0,
    justifyContent: 'center',
  });
  return row([column(left, { flex: 1 }), ...(url ? [pin] : [])], {
    margin: 'lg',
    spacing: 'sm',
    ...(url ? { action: { type: 'uri', label: '地圖', uri: url } } : {}),
  });
}

/** 那一站開不開：一般說明與要注意的分開，注意的用珊瑚色 */
function openText(place: LocatedPlace, date: string, hours: HoursLookup, timeText: string | null): { info?: string; warn?: string } {
  if (hours.failure) return {};
  const h = hours.on(place.id, date);
  if (h.state === 'closed') {
    return { warn: h.reason === '公休' ? `⛔ ${weekday(date)}公休，這站要跳過` : `⛔ Google 標示${h.reason}，這站要跳過` };
  }
  if (h.state === 'open') {
    const conflict = timeConflict(timeText, h.spans);
    const span = spansText(h.spans);
    return { info: span === '24 小時' ? '24 小時開放' : `${span} 有開`, ...(conflict ? { warn: `⚠️ ${conflict}` } : {}) };
  }
  if (h.state === 'no-hours' && !place.is_indoor) return { info: 'Google 沒有標示封閉' };
  return { info: place.is_indoor ? '營業時間沒查到，出發前確認' : 'Google 查不到，出發前看有沒有封閉' };
}

function stopRow(s: Stop, index: number, date: string, hours: HoursLookup): Flex {
  const place = isLocated(s.place) ? s.place : null;
  const open = place ? openText(place, date, hours, s.time_text) : {};
  const info = [s.time_text, open.info].filter(Boolean).join('・');
  const tag = isWish(s.place) ? '　📝 想做清單' : isDone(s.place) ? '　🏁 去過' : '';
  return mapRow([
    text(`${index + 1}. ${s.label}${tag}`, { weight: 'bold', size: 'md' }),
    ...(info ? [text(info, { color: C.soft, margin: 'xs' })] : []),
    ...(open.warn ? [text(open.warn, { color: C.coral, margin: 'xs' })] : []),
  ], place && mapUrl(place));
}

/** 吃飯站：不編號，跟前後的站分得出來 */
function mealRow(m: MealStop): Flex {
  const { title, note: from, hours } = mealLines(m);
  return mapRow([
    text(title, { weight: 'bold', color: C.coral }),
    text(from, { size: 'xs', color: C.soft, margin: 'xs' }),
    text(hours, { size: 'xs', color: m.open === 'open' ? C.soft : C.coral, margin: 'xs' }),
  ], m.url);
}

/** 天氣小卡內容：降雨、體感、風；有氣象署特報與空品時各加一行 */
export function weatherLines(w: DayWeather, head: string): { text: string; warn: boolean } {
  const icon = isWet(w) ? '🌧' : w.rainChance >= 30 ? '🌦' : '🌤';
  const wind = isWindy(w) ? '・風很大' : w.gust >= 35 ? '・有點風' : '';
  const src = w.source === 'cwa' ? '（氣象署）' : '';
  const lines = [`${icon} ${head}`, `降雨 ${w.rainChance}%${src}・體感 ${w.feelsMin}–${w.feelsMax}°C${wind}`];
  if (w.alerts?.length) lines.push(`⚠️ 氣象署${w.alerts.join('、')}`);
  if (w.aqi != null) {
    const { label, color } = aqiLevel(w.aqi);
    const face = w.aqi > AQI_POOR ? '😷' : '🍃';
    lines.push(`${face} 空品${color}・AQI ${Math.round(w.aqi)} ${label}（${w.aqiFrom === 'now' ? '測站現在' : '環境部預報'}）`);
  }
  return { text: lines.join('\n'), warn: Boolean(w.alerts?.length) || (w.aqi ?? 0) > AQI_POOR };
}

function packing({ pick: { weather: w, candidate } }: Plan): string {
  const items: string[] = [];
  if (!w || w.rainChance >= 30) items.push(w && isWindy(w) ? '雨衣（風大傘會翻）' : '傘');
  if (w && w.feelsMin <= 18) items.push('外套');
  if (w && w.feelsMax >= 30 && candidate.outdoor.length) items.push('防曬、水');
  if (w && (w.aqi ?? 0) > AQI_POOR && candidate.outdoor.length) items.push('口罩');
  return items.join('、');
}

/** shown 是按下「換一個」時不要再出現的；why 是每週推播寫的推薦理由；logId 寫進「換一個」讓下次紀錄關聯被換掉的列 */
export function planBubble(
  plan: Plan,
  shown: number[],
  why?: string,
  size = 'giga',
  when: SuggestWhen = 'tmr',
  logId?: number,
  daily = false
): Flex {
  const { pick: { candidate: c, date, weather: w, notice }, backup, hours } = plan;
  const { guide } = c;
  const km = Math.round(c.km * 10) / 10;
  const x = withShown(shown, guide.id);
  const last = guide.stops.map((s) => s.place).filter(isLocated).at(-1)!;
  const dateLabel = when === 'tmr' ? `明天 ${dayText(date)}` : dayText(date);

  const body: Flex[] = [
    ...(notice ? [text(notice, { size: 'xs', color: C.coral, margin: 'none' })] : []),
    ...(plan.badges?.length ? [text(plan.badges.join('・'), { weight: 'bold', size: 'sm', color: C.coral, margin: notice ? 'sm' : 'none' })] : []),
    text(guide.title, { weight: 'bold', size: 'xl' }),
    text(`${dateLabel}・${DURATION_TEXT[guide.duration] ?? '一日'}・離${plan.originLabel || '士林'}約 ${Math.max(1, Math.round(c.km))} 公里`, { color: C.soft, margin: 'sm' }),
    ...(why ? [note(`👉 ${why}`, C.green)] : []),
    ...(c.wish.length ? [note(`📝 有你們想做清單的：${c.wish.join('、')}`, C.green)] : []),
    ...(plan.tasteHint ? [text(plan.tasteHint, { size: 'xs', color: C.soft, margin: 'md' })] : []),
  ];
  if (w) {
    const weatherDay = when === 'tmr' ? '明天' : dayText(date);
    const info = weatherLines(w, `${weatherDay}・${c.spot.name}`);
    body.push(note(info.text, info.warn ? C.coralBg : C.sky));
  } else {
    body.push(note('🌡 這次查不到天氣，出門前看一下', C.coralBg));
  }
  body.push(line, ...guide.stops.flatMap((s, i) => [
    stopRow(s, i, date, hours),
    ...(plan.meals ?? []).filter((m) => m.after === i).map(mealRow),
  ]), line);
  // 📖 景點故事：卡片只放第一個有故事那站的一句鉤子，完整故事按「📖 聽故事」
  const storied = plan.stories?.stops ?? [];
  if (storied.length) {
    body.push(text(`💬 你知道嗎？${clip(teaserBody(storied[0].story.teaser), TEASER_MAX)}`, { size: 'sm', color: C.soft, margin: 'lg' }));
  }

  if ((!w || w.rainChance >= 30) && c.outdoor.length) {
    const rain = c.indoorShare === 0 ? '整條都在戶外，下雨就改天' : `下雨就跳過：${c.outdoor.join('、')}`;
    body.push(text(`☔ ${rain}`, { margin: 'lg' }));
  }
  if (backup) {
    const open = openText(backup.place, date, hours, null);
    body.push(mapRow([
      text(`🏠 備案：${backup.place.name}`),
      text([`離${c.spot.name}約 ${Math.max(0.1, backup.km).toFixed(1)} 公里`, open.info].filter(Boolean).join('・'), { size: 'xs', color: C.soft, margin: 'xs' }),
    ], mapUrl(backup.place)));
  }
  if (plan.wishLeft?.length) {
    body.push(text(`📝 清單裡的${plan.wishLeft.join('、')}這次沒排到（沒有現成路線或天氣不合），按「換一個」或到網站排進懶人包`, { size: 'xs', color: C.soft, margin: 'lg' }));
  }
  const pack = packing(plan);
  if (pack) body.push(text(`🎒 ${pack}`, { margin: 'lg' }));
  body.push(hours.failure
    ? text(`⚠️ ${hours.failure}，這次沒確認有沒有開`, { size: 'xs', color: C.coral, margin: 'lg' })
    : text('營業時間來自 Google 地圖', { size: 'xxs', color: C.soft, margin: 'lg' }));

  const wf = whenField(when);
  const first = guide.stops.map((s) => s.place).filter(isLocated)[0];
  const l = logId ? { l: logId } : {};
  // 每日推播：喜歡、收藏放最前面，挑類型和找吃的留給主動問的時候
  const buttons: Flex[] = daily
    ? [
        button('❤️ 喜歡', { s: 'like', g: guide.id, d: date, ...l }, C.yellow),
        button('📌 收藏', { s: 'save', g: guide.id, d: date, ...l }, C.green),
        button('👍 就去這條', { s: 'take', g: guide.id, d: date, ...l }, C.green),
        button(SUGGEST_LABEL.any, { s: 'go', k: 'any', km, x, ...wf, ...l }),
        button('📖 詳細', { s: 'info', g: guide.id }, C.sky),
      ]
    : [
    button(SUGGEST_LABEL.any, { s: 'go', k: 'any', km, x, ...wf, ...(logId ? { l: logId } : {}) }),
    // 跟「換一個」並排：選了記加分、換掉記扣分，推薦才學得到兩邊
    button('👍 就去這條', { s: 'take', g: guide.id, d: date, ...(logId ? { l: logId } : {}) }, C.green),
    button('📖 詳細', { s: 'info', g: guide.id }, C.sky),
    button('🎯 挑類型', { s: 'type', km, x, ...wf }, C.sky),
    button('🍴 找吃的', { s: 'eat', c: 'cafe', p: [Number(last.lat.toFixed(5)), Number(last.lng.toFixed(5))], n: clip(last.name, NAME_MAX), d: date, o: 0 }, C.sky),
  ];
  return bubble(body, buttons, size, [
    ...(first && tdxConfigured() ? [button(`🚌 ${clip(first.name, 10)}即時交通`, transitStep(first), C.sky)] : []),
    ...(storied.length ? [button('📖 聽故事', { s: 'story', g: guide.id }, C.green)] : []),
  ]);
}

/** 每日去哪玩推播：一張卡片，看這週末，按鈕是喜歡、收藏、就去這條、換一個、詳細 */
export const dailyMessage = (plan: Plan, logId?: number): Message => ({
  type: 'flex',
  altText: clip(`☀️ 今天的靈感：${plan.pick.candidate.guide.title}（${dayText(plan.pick.date)}）`, ALT_MAX),
  contents: planBubble(plan, [], DAILY_WHY, 'giga', 'wknd', logId, true),
});

/**
 * 兩人都按了 ❤️ 或 📌 同一條：像配對成功，問要不要這週末就去（按「這週末就去」記成選了這條）。
 * 私訊給 partner（對方名字）；推到兩人群組時給 pair（兩個人的名字），只推一則
 */
export function matchMessage(m: { title: string; guide: number; partner?: string; pair?: [string, string]; date: string }): Message {
  const who = m.pair ? `${m.pair[0]}和${m.pair[1]}都想去這條` : `${m.partner ?? '對方'}也想去這條`;
  return {
    type: 'flex',
    altText: clip(`💞 你們都想去：${m.title}`, ALT_MAX),
    contents: bubble(
      [
        text('💞 你們都想去', { weight: 'bold', size: 'lg', color: C.coral }),
        text(m.title, { weight: 'bold', size: 'xl', margin: 'md' }),
        text(`${who}，要不要 ${dayText(m.date)}就去？`, { color: C.soft, margin: 'md' }),
      ],
      [
        button('👍 這週末就去', { s: 'take', g: m.guide, d: m.date }, C.green),
        button('📖 詳細', { s: 'info', g: m.guide }, C.sky),
      ],
      'mega',
    ),
  };
}

/** 一則輪播放幾條首選：LINE 上限 12 張、50 KB，留一張給「再看」 */
export const MONTH_PICK_PAGE = 9;

/** 🌟 本月首選：一次一批，還有就在最後加一張「再看」；順序跟網頁懶人包「這個月先去」同一份；不查天氣與營業時間，只放「📖 詳細」 */
export function monthPicksMessage(month: number, all: MonthPick[], page = 1): Message {
  const start = (page - 1) * MONTH_PICK_PAGE;
  const picks = all.slice(start, start + MONTH_PICK_PAGE);
  const left = all.length - start - picks.length;
  const bubbles = picks.map((p, i) => {
    const first = p.guides[0];
    const title = p.guides.length > 1 ? first.title.replace(/^Day\s*\d+\s*[：:]\s*/i, '') : first.title;
    return bubble(
      [
        text(`🌟 ${month}月先去・第 ${start + i + 1} 條`, { size: 'xs', color: C.soft }),
        text(p.label, { weight: 'bold', color: C.coral, margin: 'sm' }),
        text(title, { weight: 'bold', size: 'lg', margin: 'sm' }),
        ...(first.summary ? [text(clip(first.summary, 80), { color: C.soft, margin: 'md' })] : []),
        ...(p.reasons.length ? [text(p.reasons.join('・'), { size: 'xs', margin: 'md' })] : []),
      ],
      [button('📖 詳細', { s: 'info', g: p.id }, C.sky)],
      'kilo',
    );
  });
  if (left > 0) {
    bubbles.push(
      bubble(
        [
          text(`🌟 ${month}月先去`, { size: 'xs', color: C.soft }),
          text(`還有 ${left} 條`, { weight: 'bold', size: 'lg', margin: 'sm' }),
        ],
        [sayButton(`再看 ${Math.min(MONTH_PICK_PAGE, left)} 條`, `${month}月去哪玩 第${page + 1}批`, C.yellow)],
        'kilo',
      ),
    );
  }
  return {
    type: 'flex',
    altText: clip(`🌟 ${month}月先去：${picks.map((p) => p.guides[0].title).join('、')}`, ALT_MAX),
    contents: bubbles.length === 1 ? bubbles[0] : { type: 'carousel', contents: bubbles },
  };
}

export const DAILY_WHY = '☀️ 今天的靈感，喜歡按 ❤️、想留著按 📌，之後推得更準';

export const planMessage = (plan: Plan, shown: number[], when: SuggestWhen = 'tmr', logId?: number): Message => ({
  type: 'flex',
  altText: clip(`⭐ ${plan.pick.candidate.guide.title}（${when === 'tmr' ? '明天 ' : ''}${dayText(plan.pick.date)}）`, ALT_MAX),
  contents: planBubble(plan, shown, undefined, 'giga', when, logId),
});

/** 週一 10:00 詢問上週末推薦回饋：每人一則 Flex，每條懶人包一個區塊＋四個回饋按鈕 */
export function feedbackAskMessage(items: FeedbackDueItem[]): Message {
  const blocks: Flex[] = items.flatMap((item, idx) => {
    const btns = FEEDBACK_OPTIONS.map((o, i) =>
      rawPostbackButton(o.label, `fb:${item.log_id}:${o.rating}`, i === 0 ? C.yellow : C.sky)
    );
    return [
      ...(idx > 0 ? [line] : []),
      column([
        text(item.title, { weight: 'bold', size: 'md', margin: idx > 0 ? 'lg' : 'md' }),
        text(`${dayText(item.target_date)}・${item.kind === 'weekly' ? '每週推薦' : '去哪玩'}`, { color: C.soft, size: 'xs', margin: 'xs' }),
        row([btns[0], btns[1]], { spacing: 'sm', margin: 'md' }),
        row([btns[2], btns[3]], { spacing: 'sm', margin: 'sm' }),
      ]),
    ];
  });
  const firstTitle = items[0]?.title ?? '上週末路線';
  const alt = items.length === 1
    ? `📝 週末有去「${firstTitle}」嗎？`
    : `📝 週末有去「${firstTitle}」等 ${items.length} 條路線嗎？`;
  return {
    type: 'flex',
    altText: clip(alt, ALT_MAX),
    contents: {
      type: 'bubble',
      size: 'mega',
      body: column([
        text('📝 週末有去這些地方嗎？', { weight: 'bold', size: 'lg' }),
        text('點一下跟我說感覺如何，之後推薦會越挑越準', { color: C.soft, size: 'xs', margin: 'xs' }),
        ...blocks,
      ], { backgroundColor: C.paper, paddingAll: 'xl' }),
    },
  };
}

/** 偏好偵探二選一的一邊：side 是這邊代表什麼（⛰️ 山），data 是按「選這個」的 postback（td: 開頭，detective.ts 組） */
export interface DuelOption {
  side: string;
  title: string;
  detail: string;
  data: string;
}

export interface DuelCard {
  round: number;
  total: number;
  /** 稱呼玩的人，例如「寶寶」 */
  who: string;
  question: string;
  a: DuelOption;
  b: DuelOption;
  /** 「都不太想」的 postback：不記票，直接下一題 */
  skip: string;
}

function duelSide(o: DuelOption, bg: string): Flex {
  return column([
    text(o.side, { weight: 'bold', size: 'sm', color: C.coral }),
    text(clip(o.title, 40), { weight: 'bold', size: 'md', margin: 'sm', maxLines: 3 }),
    text(clip(o.detail, 60), { size: 'xs', color: C.soft, margin: 'sm', maxLines: 4 }),
    { type: 'filler' },
    {
      ...rawPostbackButton('👉 選這個', o.data, bg),
      flex: 0,
      margin: 'md',
      action: { type: 'postback', label: '選這個', data: o.data, displayText: clip(`選這個：${o.title}`, NAME_MAX * 2) },
    },
  ], { flex: 1, spacing: 'none', backgroundColor: C.paper, borderColor: C.line, borderWidth: '2px', cornerRadius: 'lg', paddingAll: 'md' });
}

/** 🕵️ 二選一偵探：兩條懶人包左右並排，各一顆「選這個」，底下「都不太想」跳過 */
export function duelMessage(d: DuelCard): Message {
  return {
    type: 'flex',
    altText: clip(`🕵️ 二選一 ${d.round}／${d.total}：${d.a.title} 還是 ${d.b.title}？`, ALT_MAX),
    contents: {
      type: 'bubble',
      size: 'giga',
      body: column([
        text(`🕵️ 二選一偵探　${d.round}／${d.total}`, { weight: 'bold', size: 'xs', color: C.soft }),
        text(d.question, { weight: 'bold', size: 'lg', margin: 'sm' }),
        text(`${d.who}，憑直覺選一個 👇`, { size: 'xs', color: C.soft, margin: 'xs' }),
        row([duelSide(d.a, C.yellow), duelSide(d.b, C.sky)], { spacing: 'md', margin: 'lg' }),
      ], { backgroundColor: C.paper, paddingAll: 'xl', paddingBottom: 'md' }),
      footer: column([row([rawPostbackButton('😶 都不太想，下一題', d.skip, C.line)])], {
        paddingAll: 'lg',
        paddingTop: 'sm',
        backgroundColor: C.paper,
      }),
      styles: { footer: { backgroundColor: C.paper } },
    },
  };
}

/** 每週推播：左右滑的幾張卡片，按「換一個」維持週末模式且不會再出現其中任何一條 */
export function plansMessage(plans: Plan[], whys: (string | undefined)[], shown: number[]): Message {
  const titles = plans.map((p) => p.pick.candidate.guide.title).join('、');
  return {
    type: 'flex',
    altText: clip(`🗺️ 這週去哪玩：${titles}`, ALT_MAX),
    contents: plans.length === 1
      ? planBubble(plans[0], shown, whys[0], 'giga', 'wknd')
      : { type: 'carousel', contents: plans.map((p, i) => planBubble(p, shown, whys[i], 'mega', 'wknd')) },
  };
}

function multiStopRow(s: Stop, index: number): Flex {
  const place = isLocated(s.place) ? s.place : null;
  const tag = isWish(s.place) ? '　📝 想做清單' : isDone(s.place) ? '　🏁 去過' : '';
  return mapRow([
    text(`${index + 1}. ${s.label}${tag}`, { weight: 'bold', size: 'md' }),
    ...(s.time_text ? [text(s.time_text, { color: C.soft, margin: 'xs' })] : []),
  ], place && mapUrl(place));
}

function multiDayBubble(
  day: MultiTripDay,
  trip: MultiTrip,
  shown: number[],
  index: number,
  totalCards: number,
  size: string,
  when: SuggestWhen
): Flex {
  const { guide, weather: w, spot, date, km, dayLabel } = day;
  const x = withShown(shown, trip.repId);
  const wf = whenField(when);
  const last = guide.stops.map((s) => s.place).filter(isLocated).at(-1) ?? null;
  const metaParts = [
    dayLabel ? `🧳 ${dayLabel}` : '🧳 多日',
    guide.region || null,
    seasonText(trip.seasons),
    km != null ? `離士林約 ${Math.max(1, Math.round(km))} 公里` : null,
  ].filter(Boolean);

  const body: Flex[] = [
    ...(index === 0 && trip.notice ? [text(trip.notice, { size: 'xs', color: C.coral, margin: 'none' })] : []),
    text(guide.title, { weight: 'bold', size: 'xl' }),
    text(metaParts.join('・'), { color: C.soft, margin: 'sm' }),
    ...(guide.summary ? [note(clip(guide.summary, 140), C.green)] : []),
  ];
  if (w && spot) {
    const info = weatherLines(w, `參考天氣（${dayText(date)}）・${spot.name}`);
    body.push(note(info.text, info.warn ? C.coralBg : C.sky));
  }
  body.push(line, ...guide.stops.map((s, i) => multiStopRow(s, i)), line);
  body.push(
    text(
      totalCards > 1 && index === 0
        ? `左右滑看其他天（共 ${totalCards} 張）・出發前再確認營業時間`
        : '多日行程不預查當日營業，出發前再確認',
      { size: 'xxs', color: C.soft, margin: 'lg' }
    )
  );

  const fourth = last
    ? button('🍴 找吃的', {
        s: 'eat',
        c: 'cafe',
        p: [Number(last.lat.toFixed(5)), Number(last.lng.toFixed(5))],
        n: clip(last.name, NAME_MAX),
        d: date,
        o: 0,
      }, C.sky)
    : button('🗺️ 改看一日', { s: 'go', k: 'any', x: [], ...wf }, C.sky);

  return bubble(body, [
    button('🔄 換一趟', { s: 'go', k: 'multi', x, ...wf }),
    button('📖 詳細', { s: 'info', g: guide.id }, C.sky),
    button('🎯 挑類型', { s: 'type', x, ...wf }, C.sky),
    fourth,
  ], size);
}

/** 多日行程卡片：同一趟多天用左右滑 Carousel，單筆多日用單張 giga 卡片 */
export function multiTripMessage(trip: MultiTrip, shown: number[], when: SuggestWhen = 'tmr'): Message {
  const days = trip.days.slice(0, CAROUSEL_MAX);
  const firstTitle = days[0]?.guide.title ?? '多日行程';
  const alt = days.length > 1
    ? `✈️ ${firstTitle}（共 ${trip.totalDays ?? days.length} 天）`
    : `✈️ ${firstTitle}（多日行程）`;
  return {
    type: 'flex',
    altText: clip(alt, ALT_MAX),
    contents: days.length === 1
      ? multiDayBubble(days[0], trip, shown, 0, 1, 'giga', when)
      : { type: 'carousel', contents: days.map((d, i) => multiDayBubble(d, trip, shown, i, days.length, 'mega', when)) },
  };
}

export function typeMenu(km: number | undefined, x: number[], when: SuggestWhen = 'tmr'): Message {
  const kinds: SuggestKind[] = ['in', 'near', 'far', 'act', 'calm', 'multi'];
  const wf = whenField(when);
  const anyBtn = button(SUGGEST_LABEL.any, { s: 'go', k: 'any', ...(km == null ? {} : { km }), x, ...wf }, C.yellow);
  const switchBtn = when === 'wknd'
    ? button('📅 改看明天', { s: 'go', k: 'any', x: [] }, C.green)
    : button('🗓️ 改看這週末', { s: 'go', k: 'any', x: [], w: 'wknd' }, C.green);
  return {
    type: 'flex',
    altText: '想要哪一種？',
    contents: bubble(
      [
        text('🎯 想要哪一種？', { weight: 'bold', size: 'lg' }),
        text(`目前看${when === 'wknd' ? '這週末' : '明天'}的天氣與營業時間`, { color: C.ink, margin: 'sm' }),
        text('動態＝爬山、運動、動手做\n靜態＝看展、咖啡、散步\n多日＝整趟過夜／離島行程', { color: C.soft, margin: 'xs' }),
      ],
      [
        ...kinds.map((k) =>
          button(
            SUGGEST_LABEL[k],
            k === 'multi'
              ? { s: 'go', k: 'multi', x, ...wf }
              : { s: 'go', k, ...(km == null ? {} : { km }), x, ...wf },
            C.sky
          )
        ),
        anyBtn,
        switchBtn,
      ],
      'mega'
    ),
  };
}

/** 按「去哪玩」先給選：跟記一筆頁面的去哪玩分頁同一組，前兩顆黃色的直接推一條行程 */
export const GO_OPTIONS: { label: string; text: string }[] = [
  { label: '🎲 明天隨便挑', text: '明天隨便挑' },
  { label: '🗓️ 這週末去哪玩', text: '週末去哪玩' },
  { label: '🎪 最近活動', text: '最近活動' },
  { label: '📆 週末活動', text: '週末活動' },
  { label: '🖼️ 展覽快閃', text: '展覽' },
  { label: '🛍️ 週末市集', text: '市集' },
  { label: '🌸 花季限定', text: '花季' },
  { label: '🎵 演出講座', text: '演出' },
  { label: '☔ 室內行程', text: '室內的' },
  { label: '🚇 近一點', text: '近一點' },
  { label: '🧳 遠一點', text: '遠一點' },
  { label: '🏃 動態的', text: '動態的' },
  { label: '🛋 靜態的', text: '靜態的' },
  { label: '✈️ 多日行程', text: '多日行程' },
];

export function goMenu(): Message {
  return {
    type: 'flex',
    altText: '🗺️ 想去哪玩？',
    contents: bubble(
      [
        text('🗺️ 想去哪玩？', { weight: 'bold', size: 'lg' }),
        text('可挑一日／多日行程懶人包，或直接看雙北近期展覽、市集、花季與演出', { color: C.soft, margin: 'sm' }),
      ],
      GO_OPTIONS.map((o, i) => sayButton(o.label, o.text, i < 2 ? C.yellow : C.sky)),
      'mega'
    ),
  };
}

const placeHeading = (name: string) =>
  name === '目前位置' ? '你目前位置附近' : name === '兩人中間' ? '兩人中間點附近' : `「${name}」附近`;
const placeSub = (name: string) =>
  name === '目前位置' ? '目前位置附近' : name === '兩人中間' ? '兩人中間點附近' : `${name}附近`;

function uriButton(label: string, uri: string, bg = C.yellow): Flex {
  return column([text(label, { align: 'center', weight: 'bold', wrap: false, adjustMode: 'shrink-to-fit' })], {
    backgroundColor: bg,
    cornerRadius: 'lg',
    height: '46px',
    justifyContent: 'center',
    paddingStart: 'sm',
    paddingEnd: 'sm',
    flex: 1,
    action: { type: 'uri', label: clip(label, NAME_MAX), uri },
  });
}

/** 早午晚餐小按鈕：選了就看那一餐的時間有沒有開；目前這一餐亮黃色 */
function mealChips(base: Omit<FoodStep, 's'>, selected: Meal | null): Flex {
  const chips = MEAL_ORDER.map((m) =>
    column([text(MEALS[m].short, { align: 'center', size: 'xs', weight: 'bold', wrap: false, adjustMode: 'shrink-to-fit' })], {
      backgroundColor: m === selected ? C.yellow : C.sky,
      cornerRadius: 'md',
      paddingTop: 'sm',
      paddingBottom: 'sm',
      flex: 1,
      action: {
        type: 'postback',
        label: MEALS[m].short,
        data: encodeOutingStep({ ...base, s: 'eat', m, o: 0 }),
        displayText: `找${MEALS[m].short}`,
      },
    })
  );
  return row(chips, { spacing: 'xs', margin: 'md' });
}

/** 去掉名單、價位以外的欄位，換分類或換時段時共用 */
const foodBase = ({ c, p, n, d, pr, m }: Pick<FoodStep, 'c' | 'p' | 'n' | 'd' | 'pr' | 'm'>): Omit<FoodStep, 's'> => ({
  c, p, n, ...(d ? { d } : {}), ...(pr ? { pr } : {}), ...(m ? { m } : {}), o: 0,
});

export function foodMenu(
  { c, p, n, d, pr, m }: Pick<FoodStep, 'p' | 'n' | 'd' | 'pr' | 'm'> & { c?: FoodKind },
  opts?: { subtitle?: string; showMidMap?: boolean; now?: Date }
): Message {
  const now = opts?.now ?? new Date();
  const when = resolveWhen(now, m, d);
  const base = foodBase({ c: c ?? 'cafe', p, n, d, pr, m });
  const sub = [`找${placeHeading(n)}的店`, whenText(when, taipeiClock(now).date), pr ? PRICE_TIER[pr].short : ''].filter(Boolean).join('・');
  const body: Flex[] = [
    text(opts?.showMidMap ? '📍 找到兩人中間點了！' : '🍴 想吃什麼？', { weight: 'bold', size: 'lg' }),
    text(sub, { color: C.soft, margin: 'sm' }),
    mealChips(base, when.meal),
    text('只推那個時間有開的店', { size: 'xxs', color: C.soft, margin: 'xs' }),
  ];
  if (opts?.subtitle) {
    body.push(note(opts.subtitle, C.green));
  }
  const kinds = when.meal ? kindsFor(when.meal) : (Object.keys(FOOD) as FoodKind[]);
  const buttons: Flex[] = kinds.map((k) => button(FOOD[k].label, { ...base, s: 'food', c: k }, C.sky));
  // 米其林、必比登、500碗…六份名單併成一顆；要只看一份，在結果卡片按「只看一份名單」
  buttons.push(button(EXPERT.label, { ...base, s: 'food', l: 'expert' }, C.green));
  buttons.push(
    button(
      '🎲 隨便盲抽',
      { s: 'blind', c: pickBlindKind(now, undefined, Math.random, when.meal ?? undefined), p, n, ...(d ? { d } : {}), ...(pr ? { pr } : {}), ...(m ? { m } : {}), o: 0, any: 1 },
      C.yellow
    )
  );
  buttons.push(feastButton(FEAST_TITLE, { o: '-' }, C.coralBg));
  const full = opts?.showMidMap
    ? uriButton('📍 在 Google 地圖看中間點', mapUrl({ lat: p[0], lng: p[1] }), C.green)
    : undefined;
  return {
    type: 'flex',
    altText: opts?.showMidMap ? '📍 兩人中間點想吃什麼？' : '想吃什麼？',
    contents: bubble(body, buttons, 'mega', full),
  };
}

/** 🏅 只看一份名單：每份名單一顆按鈕（最上面是六份一起看），下面附名單整理頁連結 */
export function listMenu({ c, p, n, d, pr, m }: Pick<FoodStep, 'c' | 'p' | 'n' | 'd' | 'pr' | 'm'>, now: Date = new Date()): Message {
  const when = resolveWhen(now, m, d);
  const base = foodBase({ c, p, n, d, pr, m });
  return {
    type: 'flex',
    altText: '🏅 只看哪一份名單？',
    contents: bubble(
      [
        text('🏅 只看哪一份名單？', { weight: 'bold', size: 'lg' }),
        text(`${placeHeading(n)}・${whenText(when, taipeiClock(now).date)}有開的`, { color: C.soft, margin: 'sm' }),
        ...LIST_ORDER.map((k) =>
          text(`${LISTS[k].label}：看整份名單`, {
            size: 'xs',
            color: C.link,
            margin: 'sm',
            decoration: 'underline',
            action: { type: 'uri', label: clip(LISTS[k].short, NAME_MAX), uri: LISTS[k].url },
          })
        ),
      ],
      [
        button(`${EXPERT.label}（全部）`, { ...base, s: 'food', l: 'expert' }, C.green),
        ...LIST_ORDER.map((k) => button(LISTS[k].label, { ...base, s: 'food', l: k }, C.sky)),
        button('🍴 改挑種類', { ...base, s: 'eat' }, C.yellow),
      ],
      'mega'
    ),
  };
}

export function priceMenu({ c, p, n, d, pr, m }: Pick<FoodStep, 'c' | 'p' | 'n' | 'd' | 'pr' | 'm'>): Message {
  const base = { s: 'food' as const, c, p, n, ...(d ? { d } : {}), ...(m ? { m } : {}), o: 0 };
  const tiers: PriceTier[] = ['low', 'mid', 'high'];
  return {
    type: 'flex',
    altText: '要找什麼價位？',
    contents: bubble(
      [
        text('💰 要找什麼價位？', { weight: 'bold', size: 'lg' }),
        text(`${FOOD[c].label}・${placeHeading(n)}`, { color: C.ink, margin: 'sm' }),
        text('選價位時，Google 沒標價位的小店會被隱藏', { color: C.soft, size: 'xs', margin: 'xs' }),
      ],
      [
        button('✨ 不限', base, pr ? C.sky : C.yellow),
        ...tiers.map((tier) => button(PRICE_TIER[tier].label, { ...base, pr: tier }, pr === tier ? C.yellow : C.sky)),
      ],
      'mega'
    ),
  };
}

const distance = (km: number) => (km < 1 ? `${Math.max(50, Math.round(km * 20) * 50)} 公尺` : `${km.toFixed(1)} 公里`);

function savedBadge(r: Restaurant): Flex | null {
  const gList = r.googleLists[0] ? clip(r.googleLists[0], 14) : null;
  if (r.inDatingMap && gList) {
    return text(`⭐ 你們存過的・📌 ${gList}`, { size: 'xs', color: C.coral, weight: 'bold' });
  }
  if (r.inDatingMap) {
    return text('⭐ 你們存過的', { size: 'xs', color: C.coral, weight: 'bold' });
  }
  if (gList) {
    return text(`📌 Google 收藏・${gList}`, { size: 'xs', color: C.link, weight: 'bold' });
  }
  if (r.saved) {
    return text('⭐ 你們存過的', { size: 'xs', color: C.coral, weight: 'bold' });
  }
  return null;
}

/** 美食名單徽章（米其林、必比登、500碗…），最多兩個 */
function listBadge(r: Restaurant): Flex | null {
  if (!r.listBadges.length) return null;
  return text(clip(r.listBadges.slice(0, 2).join('・'), 30), { size: 'xs', color: C.lantern, weight: 'bold' });
}

/** 一家店的營業狀態那一行：「🟢 現在有開・11:00–21:00」「⏰ 快打烊，14:30 關」 */
export const restaurantHours = (r: Restaurant, result: Pick<FoodResult, 'when'>): string =>
  fitText(r.fit, result.when, r.hours.state === 'open' ? spansText(r.hours.spans) : null);

export function foodMessage(step: FoodStep, result: FoodResult): Message {
  const list = step.l ? listInfo(step.l) : null;
  const expert = step.l === 'expert';
  const label = list ? list.label : FOOD[step.c].label;
  const when = whenText(result.when, result.todayDate);
  const priceShort = !list && step.pr ? PRICE_TIER[step.pr].short : null;
  const base: FoodStep = {
    s: 'food',
    c: step.c,
    p: step.p,
    n: step.n,
    ...(step.d ? { d: step.d } : {}),
    ...(step.pr ? { pr: step.pr } : {}),
    ...(step.m ? { m: step.m } : {}),
    ...(step.l ? { l: step.l } : {}),
    o: 0,
  };
  const { l: _l, ...noList } = base;
  const again: OutingStep = { ...noList, s: 'eat' };
  const pickList: OutingStep = { ...noList, s: 'lists' };
  const pickPrice: OutingStep = { ...noList, s: 'price' };
  const listLink = list?.url ? [uriButton(`📖 整份${list.short}名單`, list.url, C.green)] : undefined;
  /** 專家推薦是六份一起，換成「只看一份」；單一份名單是「換名單」 */
  const listSwitch = button(expert ? '🏅 只看一份名單' : '🏅 換名單', pickList, C.sky);
  if (!result.items.length) {
    const { pr: _pr, ...anyPrice } = base;
    const msg = list
      ? `${placeHeading(step.n)} 20 公里內的${list.short}，${when}都沒開`
      : priceShort
        ? `${placeHeading(step.n)} 5 公里內，${when}沒找到「${priceShort}」有開的`
        : `${placeHeading(step.n)} 5 公里內，${when}沒找到有開的`;
    return {
      type: 'flex',
      altText: `${placeSub(step.n)}沒找到`,
      contents: bubble(
        [
          ...(result.notice ? [text(result.notice, { size: 'xs', color: C.coral })] : []),
          text(label, { weight: 'bold', size: 'lg' }),
          text(msg, { margin: 'sm' }),
          text('上面的早午晚餐可以換個時段再找', { size: 'xs', color: C.soft, margin: 'sm' }),
          ...nearListedRows(result.nearListed),
        ],
        [
          ...(priceShort ? [button('✨ 不限價位', anyPrice)] : []),
          button('🕒 換時段・換一種', again, priceShort ? C.sky : C.yellow),
          ...(list ? [listSwitch] : []),
        ],
        'mega',
        listLink
      ),
    };
  }
  const rows = result.items.map((r) => {
    const rating = r.rating == null ? '沒有評分' : `★ ${r.rating.toFixed(1)}（${r.reviews.toLocaleString('en-US')}）`;
    const badge = savedBadge(r);
    const listed = listBadge(r);
    return mapRow([
      ...(badge ? [badge] : []),
      ...(listed ? [listed] : []),
      text(r.name, { weight: 'bold', size: 'md', maxLines: 2 }),
      text([rating, r.price, r.type, distance(r.km)].filter(Boolean).join('・'), { color: C.soft, margin: 'xs' }),
      text(restaurantHours(r, result), { color: r.fit.fit === 'open' ? C.soft : C.coral, margin: 'xs' }),
    ], r.url);
  });
  const more = result.total > FOOD_PAGE;
  const subParts = [placeSub(step.n), when, priceShort, '直線距離'].filter(Boolean).join('・');
  return {
    type: 'flex',
    altText: clip(`${label}：${result.items.map((r) => r.name).join('、')}`, ALT_MAX),
    contents: bubble([
      ...(result.notice ? [text(result.notice, { size: 'xs', color: C.coral })] : []),
      text(label, { weight: 'bold', size: 'xl' }),
      text(subParts, { color: C.soft, margin: 'sm' }),
      line,
      ...rows,
      text('點店名開 Google 地圖；評分、價位與營業時間來自 Google 地圖', { size: 'xxs', color: C.soft, margin: 'lg' }),
      ...(!list && result.items.some((r) => r.listBadges.length)
        ? [text('🏅 名單店排前面：米其林、必比登、黃仁勳吃過、500碗／盤／甜', { size: 'xxs', color: C.soft, margin: 'xs' })]
        : []),
      ...(expert ? [text('專家名單：米其林、必比登、黃仁勳吃過、500碗／盤／甜', { size: 'xxs', color: C.soft, margin: 'xs' })] : []),
      ...nearListedRows(result.nearListed),
    ], [
      ...(more ? [button(`🔄 再 ${FOOD_PAGE} 家`, { ...base, o: result.next })] : []),
      ...(list
        ? [listSwitch]
        : [button(priceShort ? `💰 ${priceShort}` : '💰 價位', pickPrice, priceShort ? C.green : C.sky)]),
      button('🕒 換時段・換一種', again, C.sky),
    ], 'giga', listLink),
  };
}

/** 「附近也有專家名單店」：一般找吃的結果下面，最多 3 家，整列點開 Google 地圖 */
function nearListedRows(near: NearListed[] | undefined): Flex[] {
  if (!near?.length) return [];
  return [
    line,
    text(`🏅 附近 1 公里也有專家說好吃的`, { weight: 'bold', size: 'sm', color: C.lantern, margin: 'lg' }),
    ...near.map((x) =>
      mapRow([
        text(x.badge, { size: 'xs', color: C.lantern, weight: 'bold' }),
        text(x.name, { weight: 'bold', size: 'sm', maxLines: 2 }),
        text([distance(x.km), x.hours].filter(Boolean).join('・'), { color: C.soft, size: 'xs', margin: 'xs' }),
      ], x.url)
    ),
    ...(near.some((x) => !x.hours) ? [text('沒寫營業時間的是還沒查過，出發前看一下', { size: 'xxs', color: C.soft, margin: 'sm' })] : []),
  ];
}

/** 盲抽卡片上的一行：「🏅 附近也有：阿明豬心冬粉（必比登）300 公尺」 */
export const nearListedLine = (near: NearListed[]): string =>
  `🏅 附近也有專家名單：${near
    .slice(0, 2)
    .map((x) => `${x.name}（${x.badge.replace(/^\p{Extended_Pictographic}️?\s*/u, '')}）${distance(x.km)}`)
    .join('、')}`;

/** 附近美食單家盲抽卡片：幫選擇困難的兩個人直接決定一家 */
export function blindFoodMessage(step: BlindStep, result: BlindResult, now: Date = new Date()): Message {
  const kind = result.kind;
  const { label } = FOOD[kind];
  const when = whenText(result.when, result.todayDate);
  const priceShort = step.pr ? PRICE_TIER[step.pr].short : null;
  const listStep: FoodStep = {
    s: 'food',
    c: kind,
    p: step.p,
    n: step.n,
    ...(step.d ? { d: step.d } : {}),
    ...(step.pr ? { pr: step.pr } : {}),
    ...(step.m ? { m: step.m } : {}),
    o: 0,
  };
  const nextKind = pickBlindKind(now, kind, Math.random, step.m ?? result.when.meal ?? undefined);
  const switchKindStep: BlindStep = {
    s: 'blind',
    c: nextKind,
    p: step.p,
    n: step.n,
    ...(step.d ? { d: step.d } : {}),
    ...(step.pr ? { pr: step.pr } : {}),
    ...(step.m ? { m: step.m } : {}),
    o: 0,
    any: 1,
  };

  if (!result.item) {
    const anyPriceStep: BlindStep = {
      s: 'blind',
      c: kind,
      p: step.p,
      n: step.n,
      ...(step.d ? { d: step.d } : {}),
      ...(step.m ? { m: step.m } : {}),
      o: 0,
      ...(step.any ? { any: 1 } : {}),
    };
    const msg = priceShort
      ? `${placeHeading(step.n)} 5 公里內，${when}沒抽到「${priceShort}」有開的 ${label}`
      : `${placeHeading(step.n)} 5 公里內，${when}沒抽到有開的 ${label}`;
    return {
      type: 'flex',
      altText: `${placeSub(step.n)}沒抽到店家`,
      contents: bubble(
        [text('🎲 沒抽到有開的店', { weight: 'bold', size: 'lg' }), text(msg, { margin: 'sm' })],
        [
          ...(step.pr ? [button('✨ 不限價位再抽', anyPriceStep, C.yellow)] : []),
          button('🎲 換種料理抽', switchKindStep, step.pr ? C.sky : C.yellow),
          button('🍴 自己選分類', { ...listStep, s: 'eat' }, C.sky),
        ],
        'mega'
      ),
    };
  }

  const r = result.item;
  const hours = restaurantHours(r, result);
  const rating = r.rating == null ? '沒有評分' : `★ ${r.rating.toFixed(1)}（${r.reviews.toLocaleString('en-US')} 則）`;
  const badge = savedBadge(r);
  const subParts = [label, placeSub(step.n), when, priceShort].filter(Boolean).join('・');
  const metaLine = [rating, r.price, r.type, `直線 ${distance(r.km)}`].filter(Boolean).join('・');

  const body: Flex[] = [
    ...(result.notice ? [text(result.notice, { size: 'xs', color: C.coral })] : []),
    text(mealGreeting(now, result.when.meal), { weight: 'bold', size: 'lg' }),
    text(subParts, { color: C.soft, size: 'xs', margin: 'xs' }),
    column(
      [
        ...(badge ? [badge] : []),
        ...(listBadge(r) ? [listBadge(r)!] : []),
        text(r.name, { weight: 'bold', size: 'xl', margin: badge || listBadge(r) ? 'xs' : 'none', maxLines: 2 }),
        text(metaLine, { color: C.soft, size: 'xs', margin: 'sm' }),
        text(hours, { color: C.ink, size: 'sm', margin: 'xs' }),
      ],
      { backgroundColor: C.yellow, cornerRadius: 'lg', paddingAll: 'lg', margin: 'lg' }
    ),
    ...(result.nearListed?.length ? [text(nearListedLine(result.nearListed), { size: 'xs', color: C.lantern, margin: 'md' })] : []),
    text('評分、價位與營業時間來自 Google 地圖', { size: 'xxs', color: C.soft, margin: 'lg' }),
  ];

  const rerollStep: BlindStep =
    result.total > 1
      ? { ...step, c: kind, o: result.next }
      : switchKindStep;

  const buttons: Flex[] = [
    uriButton('📍 導航去這家', r.url, C.yellow),
    button(result.total > 1 ? '🔄 換一家' : '🎲 換種料理', rerollStep, C.sky),
    button(`📋 看附近 ${FOOD_PAGE} 家`, listStep, C.sky),
    ...(step.any === 1 && result.total > 1
      ? [button('🎲 換種料理', switchKindStep, C.green)]
      : [button(priceShort ? `💰 ${priceShort}` : '💰 換價位', { ...listStep, s: 'price' }, priceShort ? C.green : C.sky)]),
  ];

  return {
    type: 'flex',
    altText: clip(`🎲 就吃這家：${r.name}（${label}）`, ALT_MAX),
    contents: bubble(body, buttons, 'mega'),
  };
}

/** 「📖 詳細」：卡片放不下的交通、說明、必點、花費；storied 是有景點故事的地點 id，那站標「📖」 */
export function detailText(
  guide: GuideRow,
  withTips = true,
  storied: ReadonlySet<number> = new Set(),
  nearFood: ReadonlyMap<number, NearShop[]> = new Map()
): string {
  const lines = [`📖 ${guide.title}`];
  if (guide.summary) lines.push('', guide.summary);
  guide.stops.forEach((s, i) => {
    const tag = s.place && storied.has(s.place.id) ? '　📖' : '';
    lines.push('', `${i + 1}. ${[s.time_text, s.label].filter(Boolean).join(' ')}${tag}`);
    if (s.transit) lines.push(/^\p{Extended_Pictographic}/u.test(s.transit) ? s.transit : `🚌 ${s.transit}`);
    if (s.tip && withTips) lines.push(s.tip);
    if (s.must_try) lines.push(`👍 ${s.must_try}`);
    if (s.cost) lines.push(`💰 ${s.cost}`);
    const honest = honestLine(guideStopHonest(s));
    if (honest) lines.push(honest);
    const food = nearFood.get(i);
    if (food?.length) lines.push(nearLine(food));
  });
  if (storied.size) lines.push('', '📖 標記的站有景點故事，按卡片上的「📖 聽故事」');
  if (nearFood.size) lines.push('', '🍜 附近名單＝米其林、必比登、黃仁勳吃過、500碗／盤／甜，800 公尺內');
  const full = lines.join('\n');
  if (full.length <= TEXT_MAX) return full;
  return withTips ? detailText(guide, false, storied, nearFood) : `${full.slice(0, TEXT_MAX - 1)}…`;
}

/**
 * 「📖 聽故事」：開場＋依路線順序每站一段故事，出處用〔編號〕，網址統一列在最後（同一個來源只列一次）。
 * 太長時依序拿掉「💡 小知識」、開場、最後幾站，絕不截斷故事或網址
 */
export function storyText(guide: GuideRow, stories: GuideStories): string {
  const build = (stops: GuideStories['stops'], withIntro: boolean, withFacts: boolean): string => {
    const urls: { title: string; url: string }[] = [];
    const ref = (sources: { title: string; url: string }[]) =>
      sources.map((src) => {
        let n = urls.findIndex((u) => u.url === src.url);
        if (n < 0) n = urls.push(src) - 1;
        return `〔${n + 1}〕`;
      }).join('');
    const lines = [`📖 ${guide.title}・故事模式`];
    if (withIntro && stories.intro) lines.push('', stories.intro.text, `出處 ${ref(stories.intro.sources)}`);
    for (const { index, label, story } of stops) {
      lines.push('', `${index + 1}. ${label}`, story.story.trim());
      if (withFacts && story.fun_fact?.trim()) lines.push(`💡 ${story.fun_fact.trim()}`);
      lines.push(`出處 ${ref(story.sources)}`);
    }
    const left = stories.stops.length - stops.length;
    if (left > 0) lines.push('', `還有 ${left} 站的故事放不下，到網站懶人包展開「📖 故事」看`);
    lines.push('', '──────', '📚 出處（依這些頁面改寫，開放時間與現況以官方公告為準）');
    urls.forEach((u, i) => lines.push(`〔${i + 1}〕${u.title}`, u.url));
    return lines.join('\n');
  };
  const tries: [boolean, boolean][] = [[true, true], [true, false], [false, false]];
  for (const [withIntro, withFacts] of tries) {
    const full = build(stories.stops, withIntro, withFacts);
    if (full.length <= TEXT_MAX) return full;
  }
  for (let n = stories.stops.length - 1; n >= 1; n--) {
    const full = build(stories.stops.slice(0, n), false, false);
    if (full.length <= TEXT_MAX) return full;
  }
  return build(stories.stops.slice(0, 1), false, false).slice(0, TEXT_MAX);
}

/** 「點亮」：🏮 點亮台灣進度、還沒去的縣市、下一塊拼圖；按鈕看那裡的懶人包詳細（沿用「📖 詳細」的 info postback） */
export function lightUpMessage(view: LightUpView): Message {
  const count = view.lit.length;
  const total = count + view.unlit.length;
  const pct = total ? Math.max(4, Math.round((count / total) * 100)) : 0;
  const bar = column([column([{ type: 'filler' }], { width: `${pct}%`, height: '10px', backgroundColor: C.lantern, cornerRadius: 'md' })], {
    backgroundColor: C.line,
    cornerRadius: 'md',
    height: '10px',
    margin: 'md',
  });
  const name = (k: string) => (k === '連江縣' ? '馬祖' : k);
  const next = view.next;
  const body: Flex[] = [
    text(`🏮 點亮台灣 ${count}／${total}`, { weight: 'bold', size: 'lg' }),
    bar,
    text(`🏝️ ${view.badges.map((b) => `${b.lit ? b.stamp : '・'}${b.key}`).join('　')}`, { color: C.soft, size: 'xs', margin: 'md' }),
    ...(count ? [text(`✅ 已點亮：${view.lit.map(name).join('、')}`, { margin: 'md' })] : []),
    text(view.unlit.length ? `⬜ 還沒去：${view.unlit.map(name).join('、')}` : '🎉 22 縣市全部點亮了', { margin: 'sm', color: C.soft }),
    ...(view.homeUnlit ? [note('🏠 台北市是我們的主場，到網頁成就分頁「🏮 點亮台灣」蓋個章就亮了', C.green)] : []),
    ...(next
      ? [
          line,
          text(`🧩 下一塊拼圖：${next.stamp} ${next.name}`, { weight: 'bold', size: 'md', margin: 'lg' }),
          text(next.when, { color: C.coral, margin: 'xs' }),
          text(next.why.join('\n'), { color: C.soft, size: 'xs', margin: 'sm' }),
          ...(next.official ? [] : [text('當天來回、兩天一夜配最近的週末；要排三天的才配國定連假（人事行政總處 116 年辦公日曆表）', { color: C.soft, size: 'xxs', margin: 'sm' })]),
        ]
      : []),
  ];
  const buttons = (next?.guides ?? []).map((g, i) => button(`📖 ${g.title}`, { s: 'info', g: g.id }, i === 0 ? C.yellow : C.sky));
  return {
    type: 'flex',
    altText: clip(`🏮 點亮台灣 ${count}／${total}${next ? `，下一塊拼圖：${next.name}` : ''}`, ALT_MAX),
    contents: bubble(body, buttons.length ? buttons : [sayButton('🗺️ 去哪玩', '去哪玩', C.yellow)], 'mega'),
  };
}

// ───────────────────────── 📊 探索雷達與等級卡 ─────────────────────────

/** 網頁的雷達圖：成就分頁，?tab=explore 直接打開並捲到等級卡 */
export const EXPLORE_WEB_URL = `${SITE_URL}?tab=explore`;

/** 進度條：底色＋填色，寬度至少 4% 才看得到 */
function meter(pct: number, color: string, margin = 'none'): Flex {
  const width = pct > 0 ? Math.max(4, Math.min(100, pct)) : 0;
  return column(width ? [column([{ type: 'filler' }], { width: `${width}%`, height: '8px', backgroundColor: color, cornerRadius: 'md' })] : [{ type: 'filler' }], {
    backgroundColor: C.line,
    cornerRadius: 'md',
    height: '8px',
    margin,
  });
}

/**
 * 「探索」：等級、風格、10 類探索度（同網頁雷達圖的數字，LINE 卡片不能畫雷達，用長條）、最快補強。
 * 按鈕開網頁看雷達圖、存成分享圖
 */
export function exploreMessage(r: ExploreResult): Message {
  const rows = r.axes.map((a) =>
    row([
      text(`${a.emoji} ${a.label}`, { flex: 5, size: 'xs', wrap: false, adjustMode: 'shrink-to-fit' }),
      column([meter(axisPercent(a), C.lantern)], { flex: 5, justifyContent: 'center' }),
      text(axisCountText(a), { flex: 3, size: 'xxs', color: C.soft, align: 'end', wrap: false }),
    ], { spacing: 'sm', margin: 'sm', alignItems: 'center' })
  );
  const body: Flex[] = [
    text('📊 我們的探索等級', { weight: 'bold', size: 'sm', color: C.soft }),
    text(`Lv${r.level} ${r.title}`, { weight: 'bold', size: 'xl', margin: 'sm' }),
    text(r.style ? `風格：${r.style}` : '還沒有足跡，第一站要去哪？', { color: C.coral, margin: 'xs' }),
    meter(Math.round(r.levelProgress * 100), C.lantern, 'md'),
    text(r.next ? `${r.points} 點，再 ${r.next.need} 點升 Lv${r.next.level}「${r.next.title}」` : `${r.points} 點，已經是最高等級`, { size: 'xs', color: C.soft, margin: 'sm' }),
    line,
    text('10 類探索度', { weight: 'bold', size: 'sm', margin: 'lg' }),
    ...rows,
    note(`🧭 最快補強：${r.weakest.emoji} ${r.weakest.tip}`, C.green),
    text(`點數：${POINTS_RULE_TEXT}。探索度＝√(數量÷滿分)`, { size: 'xxs', color: C.soft, margin: 'md' }),
  ];
  return {
    type: 'flex',
    altText: clip(`📊 探索等級 Lv${r.level} ${r.title}，${r.points} 點。${nextStepText(r)}`, ALT_MAX),
    contents: bubble(body, [uriButton('📊 看雷達圖・存成圖', EXPLORE_WEB_URL, C.yellow), sayButton('🏮 點亮台灣', '點亮', C.sky)], 'mega'),
  };
}

// ───────────────────────── ☔ 雨天 B 計畫 ─────────────────────────

/** 雨天卡片只列 B 計畫前幾站，卡片保持精簡 */
const B_STOPS_MAX = 5;

/** 雨天卡的說法：前一晚（明天）或當天早上（今天）；swapId 有值＝早上已經自動換成 B 計畫 */
export interface RainCardOptions {
  when?: '明天' | '今天';
  swapIds?: Map<string, number>;
}

/** 一張雨天卡：會下雨多少、原本要去哪、雨停時段、要帶什麼、B 計畫的站、換不換的按鈕 */
function rainBubble(r: RainCheck, size: string, opts: RainCardOptions = {}): Flex {
  const { plan, forecast, dry, b, hours } = r;
  const w = forecast!.day;
  const { date } = plan;
  const when = opts.when ?? '明天';
  const swapId = opts.swapIds?.get(plan.key);
  const wind = w.gust >= 50 ? '・風很大' : w.gust >= 35 ? '・有點風' : '';
  const body: Flex[] = [
    text(swapId != null ? `☔ ${when} ${w.rainChance}% 會下雨，已換成室內版` : `☔ ${when} ${w.rainChance}% 會下雨，B 計畫在這`, { weight: 'bold', size: 'lg' }),
    text(`原本：${plan.title}（${dayText(date)}・${plan.source === 'itinerary' ? '行程' : '推薦路線'}）`, { color: C.soft, margin: 'sm' }),
    note(`🌧 ${plan.anchorLabel}一帶 9–18 點\n降雨 ${w.rainChance}%・約 ${Math.round(w.rainMm * 10) / 10} mm・體感 ${w.feelsMin}–${w.feelsMax}°C${wind}`),
    text(dryText(dry, plan.outdoor[0]?.name), { margin: 'md' }),
    text(rainPackLine(w), { margin: 'sm' }),
    line,
  ];

  let eatAt: { lat: number; lng: number; name: string } = { ...plan.anchor, name: plan.anchorLabel };
  if (b?.kind === 'guide') {
    const c = b.candidate;
    const g = c.guide;
    const linked = g.stops.filter((s) => s.place);
    const indoor = linked.filter((s) => s.place?.is_indoor === true).length;
    const last = g.stops.map((s) => s.place).filter(isLocated).at(-1);
    if (last) eatAt = last;
    body.push(
      text(`🏠 ${swapId != null ? '換成' : 'B 計畫'}：${g.title}`, { weight: 'bold', size: 'lg', margin: 'lg' }),
      text(`${DURATION_TEXT[g.duration] ?? '一日'}・離原行程約 ${Math.max(1, Math.round(c.km))} 公里・室內 ${indoor}／${linked.length} 站`, { color: C.soft, margin: 'sm' }),
      ...(c.wish.length ? [note(`📝 有你們想做清單的：${c.wish.join('、')}`, C.green)] : []),
      ...g.stops.slice(0, B_STOPS_MAX).map((s, i) => stopRow(s, i, date, hours)),
      ...(g.stops.length > B_STOPS_MAX ? [text(`…還有 ${g.stops.length - B_STOPS_MAX} 站，按「📖 詳細」看全部`, { size: 'xs', color: C.soft, margin: 'sm' })] : []),
    );
  } else if (b?.kind === 'places') {
    body.push(text(`🏠 ${swapId != null ? '換成' : 'B 計畫'}：附近的室內好去處`, { weight: 'bold', size: 'lg', margin: 'lg' }));
    for (const { place, km } of b.places) {
      const open = openText(place, date, hours, null);
      body.push(mapRow([
        text(place.name, { weight: 'bold', size: 'md' }),
        text([`離戶外站約 ${Math.max(0.1, km).toFixed(1)} 公里`, open.info].filter(Boolean).join('・'), { size: 'xs', color: C.soft, margin: 'xs' }),
      ], mapUrl(place)));
    }
  } else {
    body.push(note('附近 15 公里內沒找到室內為主的懶人包或地點，按「☔ 室內的」我再幫你找', C.coralBg));
  }
  body.push(line, hours.failure
    ? text(`⚠️ ${hours.failure}，這次沒確認有沒有開`, { size: 'xs', color: C.coral, margin: 'lg' })
    : text('天氣來自 Open-Meteo，營業時間來自 Google 地圖', { size: 'xxs', color: C.soft, margin: 'lg' }));

  const swap = swapFor(r);
  const eat = button('🍴 找吃的', {
    s: 'eat', c: 'cafe', p: [Number(eatAt.lat.toFixed(5)), Number(eatAt.lng.toFixed(5))], n: clip(eatAt.name, NAME_MAX), d: date, o: 0,
  }, C.sky);
  const buttons = [
    ...(swapId != null
      ? [rawPostbackButton('↩️ 換回原計畫', encodeUndo(swapId), C.sky)]
      : [
          ...(swap ? [rawPostbackButton('📅 換成 B 計畫', encodeSwap(swap), C.yellow)] : []),
          rawPostbackButton('☀️ 照原計畫', encodeKeep(w.rainChance, date, plan.key), C.sky),
        ]),
    eat,
    b?.kind === 'guide' ? button('📖 詳細', { s: 'info', g: b.candidate.guide.id }, C.sky) : sayButton('☔ 室內的', '室內的'),
  ];
  return bubble(body, buttons, size);
}

/** 會下雨又戶外為主的計畫才出卡片；一個計畫一張，多個左右滑。沒有就回 null */
export function rainPlanMessage(checks: RainCheck[], opts: RainCardOptions = {}): Message | null {
  const wet = checks.filter((r) => needsPlanB(r)).slice(0, CAROUSEL_MAX);
  if (!wet.length) return null;
  const top = Math.max(...wet.map((r) => r.forecast!.day.rainChance));
  const when = opts.when ?? '明天';
  const swapped = wet.find((r) => opts.swapIds?.has(r.plan.key));
  return {
    type: 'flex',
    altText: clip(
      swapped
        ? `☔ ${when} ${top}% 會下雨，「${swapped.plan.title}」已換成室內版，不想換按「↩️ 換回原計畫」`
        : `☔ ${when} ${top}% 會下雨，「${wet[0].plan.title}」的 B 計畫在這`,
      ALT_MAX,
    ),
    contents: wet.length === 1
      ? rainBubble(wet[0], 'giga', opts)
      : { type: 'carousel', contents: wet.map((r) => rainBubble(r, 'mega', opts)) },
  };
}

/** 手動問「明天會下雨嗎」但不用換的：每個計畫一行 */
export function rainStatusText(checks: RainCheck[], date: string): string {
  const lines = checks.filter((r) => !needsPlanB(r)).map(({ plan, forecast, wet }) => {
    if (!forecast) return `🌡 「${plan.title}」那邊的天氣查不到，出門前再看一下`;
    const w = forecast.day;
    if (wet) return `🌧 「${plan.title}」降雨 ${w.rainChance}%，不過大多在室內，照原計畫，${rainPackLine(w).replace('🎒 ', '')}`;
    const icon = w.rainChance >= 30 ? '🌦' : '🌤';
    return `${icon} 「${plan.title}」降雨 ${w.rainChance}%・體感 ${w.feelsMin}–${w.feelsMax}°C，照原計畫沒問題${w.rainChance >= 30 ? '，帶把傘以防萬一' : ''}`;
  });
  return [`明天 ${dayText(date)}`, ...lines].join('\n');
}

// ───────────────────────── 🗳️ 意見不同時投票 ─────────────────────────

/** 投票卡：兩條各自是誰最想去、兩顆投票鈕、各自的 📖 詳細；決定了就只剩結果 */
export function voteMessage(v: VoteState, nameOf: NameOf, me: string | null): Message {
  const mine = me ? v.votes[me] : undefined;
  const option = (c: 'a' | 'b'): Flex[] => {
    const by = optionBy(v, c);
    const picked = Object.entries(v.votes).filter(([, x]) => x === c).map(([p]) => p);
    return [
      text(`${c === 'a' ? '🅰️' : '🅱️'} ${optionTitle(v, c)}`, { weight: 'bold', size: 'md', margin: 'lg' }),
      text([by ? `${nameOf(by)}最想去` : '', v.status === 'decided' && picked.length ? `${picked.map(nameOf).join('、')}選這條` : '']
        .filter(Boolean).join('・') || ' ', { color: C.soft, size: 'xs', margin: 'xs' }),
      row([
        ...(v.status === 'open'
          ? [rawPostbackButton(mine === c ? '✅ 已選這條' : '🗳️ 選這條', encodeVote(v.id, c), mine === c ? C.green : C.yellow)]
          : []),
        button('📖 詳細', { s: 'info', g: c === 'a' ? v.option_a : v.option_b }, C.sky),
      ], { spacing: 'sm', margin: 'sm' }),
    ];
  };
  const body: Flex[] = v.status === 'decided'
    ? [
        text('🗳️ 投票結果', { weight: 'bold', size: 'lg' }),
        text(resultText(v, nameOf), { margin: 'md' }),
      ]
    : [
        text(`🗳️ ${dayText(v.target_date)} 去哪？`, { weight: 'bold', size: 'lg' }),
        text('你們最近想去的不一樣，各選一條', { color: C.soft, margin: 'sm' }),
        ...option('a'),
        line,
        ...option('b'),
        note(`${ruleText(v, nameOf)}\n${waitingText(v, nameOf)}${mine ? '（改主意可以再按另一條）' : ''}`),
      ];
  const buttons = v.status === 'decided' && v.winner != null
    ? [button('📖 看這條', { s: 'info', g: v.winner }, C.yellow), sayButton('🌙 出發前檢查', '出發前檢查', C.sky)]
    : [sayButton('🔄 看最新票數', '投票', C.sky)];
  return {
    type: 'flex',
    altText: clip(v.status === 'decided' ? resultText(v, nameOf).replace('\n', '，') : `🗳️ ${dayText(v.target_date)} 去哪？「${v.a_title}」還是「${v.b_title}」`, ALT_MAX),
    contents: bubble(body, buttons, 'mega'),
  };
}

// ───────────── 🥂 吃大餐（feast.ts；規則在 feast-rules.ts） ─────────────

/** 第一則卡片：說明＋最多前 11 家（LINE 一則最多 12 張、50 KB，太大就少放幾張）；其他的放第二則清單，一張 10 家 */
const FEAST_CARDS = 11;
const FEAST_MAX_BYTES = 48_000;
const FEAST_ROWS = 10;

const feastButton = (label: string, step: { o?: string; k?: FeastKindPick; b?: Budget }, bg = C.sky): Flex =>
  rawPostbackButton(label, JSON.stringify({ s: 'ft', ...step }), bg);

const feastMenu = (title: string, sub: string, buttons: Flex[]): Message => ({
  type: 'flex',
  altText: clip(`${FEAST_TITLE}：${title}`, ALT_MAX),
  contents: bubble([text(`${FEAST_TITLE}`, { weight: 'bold', size: 'lg' }), text(title, { margin: 'sm' }), text(sub, { color: C.soft, size: 'xs', margin: 'sm' })], buttons, 'mega'),
});

const dayLabel = (day: FeastDate | null): string => (day ? `${day.emoji} ${day.label} ${feastDay(day.date)}` : ANY_DAY);

export const feastDateMenu = (dates: FeastDate[]): Message =>
  feastMenu('要過哪個日子？', '生日、紀念日在破關地圖網頁「🥂 吃大餐」裡存，兩個人都看得到', [
    ...dates.slice(0, 12).map((d) => feastButton(`${d.emoji} ${d.label} ${feastDay(d.date)}`, { o: d.key }, d.daysLeft <= 21 ? C.yellow : C.sky)),
    feastButton(ANY_DAY, { o: '-' }, C.green),
  ]);

export const feastKindMenu = (o: string, day: FeastDate | null): Message =>
  feastMenu('想吃哪一種？', [dayLabel(day), day ? daysLeftText(day.daysLeft) : ''].filter(Boolean).join('・'), [
    ...FEAST_KIND_ORDER.map((k) => feastButton(FEAST_KINDS[k], { o, k })),
    feastButton(kindPickLabel('all'), { o, k: 'all' }, C.yellow),
    feastButton(day ? '📅 換日子' : '📅 要過節？挑日子', {}, C.green),
  ]);

function feastBubble(p: FeastPick, size: string, origin?: FeastOrigin): Flex {
  const far = feastDistanceText(p.km, origin);
  const link = (s: { title: string; url: string }) =>
    text(`🔗 ${s.title}`, { size: 'xs', color: C.link, margin: 'sm', decoration: 'underline', action: { type: 'uri', label: clip(s.title, NAME_MAX), uri: encodeURI(decodeURI(s.url)) } });
  const rx = reactionText(p.reactions);
  const react = (label: string, r: FeastReaction | 'ate', bg: string): Flex => rawPostbackButton(label, JSON.stringify({ s: 'fr', k: p.keys[0], r }), bg);
  const body: Flex[] = [
    ...(p.explore ? [text(EXPLORE_TEXT, { size: 'xs', color: C.coral, weight: 'bold' })] : []),
    text(p.name, { weight: 'bold', size: 'lg' }),
    ...(rx ? [text(rx, { size: 'xs', color: C.coral, weight: 'bold', margin: 'xs' })] : []),
    text([p.area, p.kinds.map((k) => FEAST_KINDS[k]).join('・')].filter(Boolean).join('｜'), { size: 'xs', color: C.soft, margin: 'xs' }),
    ...(far ? [text(far, { size: 'xs', color: C.soft, margin: 'xs' })] : []),
    ...(p.badges.length ? [text(p.badges.join('・'), { size: 'xs', color: C.coral, weight: 'bold', margin: 'sm' })] : []),
    text(`💰 ${p.price}`, { margin: 'md' }),
    ...(p.reason ? [text(p.reason, { margin: 'md' })] : []),
    ...(p.buzz ? [text(`💬 ${p.buzz}（討論量，不是評分）`, { size: 'xs', color: C.soft, margin: 'sm' })] : []),
    ...(p.closedText ? [text(`🗓️ ${p.closedText}`, { size: 'xs', color: C.soft, margin: 'sm' })] : []),
    ...(p.closedUnknown ? [text('公休日沒確認，訂位時問一下', { size: 'xs', color: C.coral, margin: 'sm' })] : []),
    line,
    ...p.sources.map(link),
    ...(p.checkedAt ? [text(`${p.checkedAt} 查的，訂位時再確認`, { size: 'xxs', color: C.soft, margin: 'sm' })] : []),
  ];
  const buttons = [
    ...(p.phone ? [uriButton('📞 訂位', `tel:${p.phone.replace(/\D/g, '')}`)] : []),
    uriButton('📍 地圖', p.url, C.green),
    react(reactionLabel('want'), 'want', C.yellow),
    react('😋 吃過了', 'ate', C.yellow),
    react(reactionLabel('nope'), 'nope', C.sky),
  ];
  return bubble(body, buttons, size);
}

/** 剩下的店一次列完：一家兩行，點店名開地圖 */
function feastListBubbles(picks: FeastPick[], offset: number): Flex[] {
  const pages = Array.from({ length: Math.min(12, Math.ceil(picks.length / FEAST_ROWS)) }, (_, i) => picks.slice(i * FEAST_ROWS, (i + 1) * FEAST_ROWS));
  return pages.map((page, i) => {
    const from = offset + i * FEAST_ROWS;
    const card = bubble(
      [
        text(`第 ${from + 1}–${from + page.length} 家（點店名看地圖）`, { weight: 'bold' }),
        ...page.flatMap((p) => [
          text(p.name, { margin: 'lg', color: C.link, decoration: 'underline', action: { type: 'uri', label: clip(p.name, NAME_MAX), uri: p.url } }),
          text([p.area, p.km == null ? '' : `${p.km < 10 ? p.km.toFixed(1) : Math.round(p.km)} 公里`, p.kinds.map((k) => FEAST_KINDS[k]).join('・'), p.badges.join('・'), reactionText(p.reactions), p.explore ? EXPLORE_TEXT : ''].filter(Boolean).join('｜'), { size: 'xxs', color: C.soft }),
        ]),
      ],
      [],
      'mega',
    );
    delete card.footer;
    return card;
  });
}

export function feastResultMessage(
  result: FeastResult,
  opts: { day: FeastDate | null; kind: FeastKindPick; budget: Budget; missing: string | null; origin?: FeastOrigin },
): Message[] {
  const all = [...result.picks, ...result.unknownPrice];
  const none = !result.picks.length;
  const head = [
    `${dayLabel(opts.day)}・${kindPickLabel(opts.kind)}・${BUDGETS[opts.budget].label}`,
    none
      ? `沒有符合的店${opts.budget === 'any' ? '，換個類型看看' : '，可以按下面「💰 不限預算」'}${all.length ? `；下面 ${all.length} 家價格沒查到，先給你參考` : ''}`
      : `符合的有 ${result.picks.length} 家${result.unknownPrice.length ? `，另外 ${result.unknownPrice.length} 家價格沒查到排後面` : ''}`,
    result.closed.length ? `那天公休，先拿掉：${result.closed.join('、')}` : '',
    result.hidden.length ? `👎 不要的 ${result.hidden.length} 家沒列，到網頁可以改回來` : '',
    holidayNote(opts.day?.date ?? null) ?? '',
    `📍 距離從${opts.origin?.label ?? '士林站'}算（直線）${opts.origin ? '' : '，傳定位再打一次就從你那裡算'}`,
    opts.missing ?? '',
  ].filter(Boolean);
  if (!all.length) return [{ type: 'text', text: [FEAST_TITLE, ...head].join('\n') }];
  const carousel = (names: FeastPick[], contents: Flex[]): Message => ({
    type: 'flex',
    altText: clip(`${FEAST_TITLE}：${names.map((p) => p.name).join('、')}`, ALT_MAX),
    contents: { type: 'carousel', contents },
  });
  const cards = (count: number): Message => {
    const page = all.slice(0, count);
    const rest = all.length - page.length;
    const intro = bubble(
      [
        text(FEAST_TITLE, { weight: 'bold', size: 'lg' }),
        ...head.map((h, i) => text(h, { margin: 'md', ...(i ? { size: 'xs' } : {}) })),
        text(rest ? `👉 往左滑看前 ${page.length} 家，其他 ${rest} 家在下面那則清單` : `👉 往左滑看全部 ${page.length} 家`, { margin: 'lg', weight: 'bold', color: C.link }),
      ],
      [],
      'mega',
    );
    delete intro.footer;
    return carousel(page, [intro, ...page.map((p) => feastBubble(p, 'mega', opts.origin))]);
  };
  let count = Math.min(FEAST_CARDS, all.length);
  let first = cards(count);
  while (count > 1 && new TextEncoder().encode(JSON.stringify(first)).length > FEAST_MAX_BYTES) first = cards(--count);
  const out = [first];
  const rest = all.slice(count);
  if (rest.length) out.push(carousel(rest, feastListBubbles(rest, count)));
  return out;
}
