/** LINE 卡片（Flex Message）的排版：只把資料排成畫面，不查資料 */
import { FOOD, FOOD_PAGE, type FoodKind, type FoodResult, type FoodStep } from './food.ts';
import { spansText, timeConflict, type HoursLookup } from './hours.ts';
import { isLocated, isWet, SUGGEST_LABEL, withShown, type GuideRow, type LocatedPlace, type Plan, type Stop, type SuggestKind, type When } from './suggest.ts';

/**
 * 卡片按鈕的 postback。go 再推薦一條（km 目前這條的距離、x 看過的、d: 't' 排明天，沒有就是週末）、info 詳細、type 挑類型、eat 挑吃的、food 找店。
 * 跟帳無關，不限誰按
 */
export type OutingStep =
  | { s: 'go'; k: SuggestKind; km?: number; x: number[]; d?: 't' }
  | { s: 'info'; g: number }
  | { s: 'type'; km?: number; x: number[]; d?: 't' }
  | (Omit<FoodStep, 's'> & { s: 'eat' })
  | FoodStep;

type Flex = Record<string, unknown>;
export type Message = { type: 'text'; text: string } | { type: 'flex'; altText: string; contents: Flex };

/** 破關地圖白天的日系繪本色；LINE 卡片不會跟著深色模式換色，所以每個顏色都寫明 */
const C = {
  paper: '#FFFCF6', ink: '#3E3A39', soft: '#6F6764', line: '#E6DDD0', sky: '#DDEFF5',
  yellow: '#FFE39A', green: '#D5E8CF', coral: '#B8432F', coralBg: '#FBE3DC', link: '#1F6E8C',
};
const TEXT_MAX = 4500;
const ALT_MAX = 300;
const NAME_MAX = 20;
const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];

const clip = (s: string, max: number) => (Array.from(s).length > max ? `${Array.from(s).slice(0, max - 1).join('')}…` : s);
const weekday = (date: string) => `週${WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()]}`;
const dayText = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${weekday(date).slice(1)}）`;
/** postback 裡的排明天標記；週末不寫，舊按鈕照樣是週末 */
export const whenFlag = (when: When | undefined) => (when === 'tomorrow' ? { d: 't' as const } : {});
const mapUrl = (p: { lat: number; lng: number }) => `https://maps.google.com/?q=${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;

const text = (value: string, style: Flex = {}): Flex => ({ type: 'text', text: value, wrap: true, size: 'sm', color: C.ink, ...style });
const column = (contents: Flex[], style: Flex = {}): Flex => ({ type: 'box', layout: 'vertical', contents, ...style });
const row = (contents: Flex[], style: Flex = {}): Flex => ({ type: 'box', layout: 'horizontal', contents, ...style });
const line: Flex = { type: 'separator', color: C.line, margin: 'lg' };
const note = (value: string, bg = C.sky, color = C.ink): Flex =>
  column([text(value, { color })], { backgroundColor: bg, cornerRadius: 'md', paddingAll: 'md', margin: 'md' });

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
    action: { type: 'postback', label: clip(label, NAME_MAX), data: JSON.stringify(step), displayText: label },
  });
}

function grid(buttons: Flex[]): Flex {
  const rows: Flex[] = [];
  for (let i = 0; i < buttons.length; i += 2) {
    const pair = buttons.slice(i, i + 2);
    rows.push(row(pair.length === 2 ? pair : [...pair, { type: 'filler' }], { spacing: 'sm' }));
  }
  return column(rows, { spacing: 'sm', paddingAll: 'lg', paddingTop: 'md', backgroundColor: C.paper });
}

const bubble = (body: Flex[], buttons: Flex[], size: string): Flex => ({
  type: 'bubble',
  size,
  body: column(body, { backgroundColor: C.paper, paddingAll: 'xl', paddingBottom: 'md' }),
  footer: grid(buttons),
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
  return mapRow([
    text(`${index + 1}. ${s.label}`, { weight: 'bold', size: 'md' }),
    ...(info ? [text(info, { color: C.soft, margin: 'xs' })] : []),
    ...(open.warn ? [text(open.warn, { color: C.coral, margin: 'xs' })] : []),
  ], place && mapUrl(place));
}

function packing({ pick: { weather: w, candidate } }: Plan): string {
  const items: string[] = [];
  if (!w || w.rainChance >= 30) items.push(w && w.gust >= 50 ? '雨衣（風大傘會翻）' : '傘');
  if (w && w.feelsMin <= 18) items.push('外套');
  if (w && w.feelsMax >= 30 && candidate.outdoor.length) items.push('防曬、水');
  return items.join('、');
}

/** shown 是按下「換一個」時不要再出現的；why 是每週推播寫的推薦理由 */
export function planBubble(plan: Plan, shown: number[], why?: string, size = 'giga'): Flex {
  const { pick: { candidate: c, date, weather: w, notice }, backup, hours, when } = plan;
  const d = whenFlag(when);
  const { guide } = c;
  const km = Math.round(c.km * 10) / 10;
  const x = withShown(shown, guide.id);
  const last = guide.stops.map((s) => s.place).filter(isLocated).at(-1)!;

  const body: Flex[] = [
    ...(notice ? [text(notice, { size: 'xs', color: C.coral, margin: 'none' })] : []),
    text(guide.title, { weight: 'bold', size: 'xl' }),
    text(`${when === 'tomorrow' ? '明天 ' : ''}${dayText(date)}・${guide.duration === 'half' ? '半日' : '一日'}・離士林約 ${Math.max(1, Math.round(c.km))} 公里`, { color: C.soft, margin: 'sm' }),
    ...(why ? [note(`👉 ${why}`, C.green)] : []),
  ];
  if (w) {
    const icon = isWet(w) ? '🌧' : w.rainChance >= 30 ? '🌦' : '🌤';
    const wind = w.gust >= 50 ? '・風很大' : w.gust >= 35 ? '・有點風' : '';
    body.push(note(`${icon} ${c.spot.name}\n降雨 ${w.rainChance}%・體感 ${w.feelsMin}–${w.feelsMax}°C${wind}`));
  } else {
    body.push(note('🌡 這次查不到天氣，出門前看一下', C.coralBg));
  }
  body.push(line, ...guide.stops.map((s, i) => stopRow(s, i, date, hours)), line);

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
  const pack = packing(plan);
  if (pack) body.push(text(`🎒 ${pack}`, { margin: 'lg' }));
  body.push(hours.failure
    ? text(`⚠️ ${hours.failure}，這次沒確認有沒有開`, { size: 'xs', color: C.coral, margin: 'lg' })
    : text('營業時間來自 Google 地圖', { size: 'xxs', color: C.soft, margin: 'lg' }));

  return bubble(body, [
    button(SUGGEST_LABEL.any, { s: 'go', k: 'any', km, x, ...d }),
    button('📖 詳細', { s: 'info', g: guide.id }, C.sky),
    button('🎯 挑類型', { s: 'type', km, x, ...d }, C.sky),
    button('🍴 找吃的', { s: 'eat', c: 'cafe', p: [Number(last.lat.toFixed(5)), Number(last.lng.toFixed(5))], n: clip(last.name, NAME_MAX), d: date, o: 0 }, C.sky),
    // 換天數不沿用看過的：明天跟週末天氣不同，同一條可能變適合
    when === 'tomorrow'
      ? button('📅 改排週末', { s: 'go', k: 'any', x: [] }, C.sky)
      : button('📅 改排明天', { s: 'go', k: 'any', x: [], d: 't' }, C.sky),
  ], size);
}

export const planMessage = (plan: Plan, shown: number[]): Message => ({
  type: 'flex',
  altText: clip(`⭐ ${plan.pick.candidate.guide.title}（${dayText(plan.pick.date)}）`, ALT_MAX),
  contents: planBubble(plan, shown),
});

/** 每週推播：左右滑的幾張卡片，按「換一個」不會再出現其中任何一條 */
export function plansMessage(plans: Plan[], whys: (string | undefined)[], shown: number[]): Message {
  const titles = plans.map((p) => p.pick.candidate.guide.title).join('、');
  return {
    type: 'flex',
    altText: clip(`🗺️ 這週去哪玩：${titles}`, ALT_MAX),
    contents: plans.length === 1
      ? planBubble(plans[0], shown, whys[0])
      : { type: 'carousel', contents: plans.map((p, i) => planBubble(p, shown, whys[i], 'mega')) },
  };
}

export function typeMenu(km: number | undefined, x: number[], when?: When): Message {
  const kinds: SuggestKind[] = ['in', 'near', 'far', 'act', 'calm', 'any'];
  return {
    type: 'flex',
    altText: '想要哪一種？',
    contents: bubble(
      [
        text(`🎯 ${when === 'tomorrow' ? '明天' : '這週末'}想要哪一種？`, { weight: 'bold', size: 'lg' }),
        text('動態＝爬山、運動、動手做\n靜態＝看展、咖啡、散步', { color: C.soft, margin: 'sm' }),
      ],
      kinds.map((k) => button(SUGGEST_LABEL[k], { s: 'go', k, ...(km == null ? {} : { km }), x, ...whenFlag(when) }, k === 'any' ? C.yellow : C.sky)),
      'mega'
    ),
  };
}

export function foodMenu({ p, n, d }: Pick<FoodStep, 'p' | 'n' | 'd'>): Message {
  return {
    type: 'flex',
    altText: '想吃什麼？',
    contents: bubble(
      [text('🍴 想吃什麼？', { weight: 'bold', size: 'lg' }), text(`找「${n}」附近的店`, { color: C.soft, margin: 'sm' })],
      (Object.keys(FOOD) as FoodKind[]).map((c) => button(FOOD[c].label, { s: 'food', c, p, n, ...(d ? { d } : {}), o: 0 }, C.sky)),
      'mega'
    ),
  };
}

const distance = (km: number) => (km < 1 ? `${Math.max(50, Math.round(km * 20) * 50)} 公尺` : `${km.toFixed(1)} 公里`);

export function foodMessage(step: FoodStep, result: FoodResult): Message {
  const { label } = FOOD[step.c];
  const day = result.today ? '今天' : weekday(result.date);
  const again: OutingStep = { ...step, s: 'eat', o: 0 };
  if (!result.items.length) {
    return {
      type: 'flex',
      altText: `${step.n}附近沒找到`,
      contents: bubble(
        [text(`${label}`, { weight: 'bold', size: 'lg' }), text(`「${step.n}」5 公里內，${day}沒找到還有開的`, { margin: 'sm' })],
        [button('🍴 換一種', again)],
        'mega'
      ),
    };
  }
  const rows = result.items.map((r) => {
    const hours = r.hours.state === 'open' ? `🕒 ${day} ${spansText(r.hours.spans)}` : '🕒 營業時間沒查到';
    const rating = r.rating == null ? '沒有評分' : `★ ${r.rating.toFixed(1)}（${r.reviews.toLocaleString('en-US')}）`;
    return mapRow([
      ...(r.saved ? [text('⭐ 你們存過的', { size: 'xs', color: C.coral, weight: 'bold' })] : []),
      text(r.name, { weight: 'bold', size: 'md', maxLines: 2 }),
      text([rating, r.type, distance(r.km)].filter(Boolean).join('・'), { color: C.soft, margin: 'xs' }),
      text(hours, { color: C.soft, margin: 'xs' }),
    ], r.url);
  });
  const more = result.total > FOOD_PAGE;
  return {
    type: 'flex',
    altText: clip(`${label}：${result.items.map((r) => r.name).join('、')}`, ALT_MAX),
    contents: bubble([
      ...(result.notice ? [text(result.notice, { size: 'xs', color: C.coral })] : []),
      text(label, { weight: 'bold', size: 'xl' }),
      text(`${step.n}附近・${day}有開・直線距離`, { color: C.soft, margin: 'sm' }),
      line,
      ...rows,
      text('評分與營業時間來自 Google 地圖', { size: 'xxs', color: C.soft, margin: 'lg' }),
    ], [
      ...(more ? [button('🔄 再 3 家', { ...step, o: result.next })] : []),
      button('🍴 換一種', again, C.sky),
    ], 'giga'),
  };
}

/** 「📖 詳細」：卡片放不下的交通、說明、必點、花費 */
export function detailText(guide: GuideRow, withTips = true): string {
  const lines = [`📖 ${guide.title}`];
  if (guide.summary) lines.push('', guide.summary);
  guide.stops.forEach((s, i) => {
    lines.push('', `${i + 1}. ${[s.time_text, s.label].filter(Boolean).join(' ')}`);
    if (s.transit) lines.push(/^\p{Extended_Pictographic}/u.test(s.transit) ? s.transit : `🚌 ${s.transit}`);
    if (s.tip && withTips) lines.push(s.tip);
    if (s.must_try) lines.push(`👍 ${s.must_try}`);
    if (s.cost) lines.push(`💰 ${s.cost}`);
  });
  const full = lines.join('\n');
  if (full.length <= TEXT_MAX) return full;
  return withTips ? detailText(guide, false) : `${full.slice(0, TEXT_MAX - 1)}…`;
}
