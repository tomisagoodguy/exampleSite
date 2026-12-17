/** 「一句話排出一天」與「排順序」的 LINE 排版：只把資料排成畫面，不查資料。顏色與按鈕樣式跟 cards.ts 一致 */
import type { Message } from './cards.ts';
import { ACT_RULE, hhmm } from './dayplan-parse.ts';
import { isWishPlace, type DayPlan, type DayPlanResult, type RouteResult, type TimedStop } from './dayplan.ts';
import { extraText, legText } from './route.ts';
import { isWet } from './suggest.ts';
import { honestLine } from './honest.ts';

type Flex = Record<string, unknown>;

const C = {
  paper: '#FFFCF6', ink: '#3E3A39', soft: '#6F6764', line: '#E6DDD0', sky: '#DDEFF5',
  yellow: '#FFE39A', green: '#D5E8CF', coral: '#B8432F', coralBg: '#FBE3DC',
};
const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六'];
const PLAN_LETTER = ['A', 'B', 'C'];
const ALT_MAX = 300;
const LABEL_MAX = 20;
const TEXT_MAX = 4500;
const CHECKED_CATEGORIES = new Set(['food', 'cafe', 'museum', 'shop', 'diy']);

const clip = (s: string, max: number) => (Array.from(s).length > max ? `${Array.from(s).slice(0, max - 1).join('')}…` : s);
const money = (n: number) => `$${n.toLocaleString('en-US')}`;
export const dayText = (date: string) =>
  `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()]}）`;

const text = (value: string, style: Flex = {}): Flex => ({ type: 'text', text: value, wrap: true, size: 'sm', color: C.ink, ...style });
const column = (contents: Flex[], style: Flex = {}): Flex => ({ type: 'box', layout: 'vertical', contents, ...style });
const row = (contents: Flex[], style: Flex = {}): Flex => ({ type: 'box', layout: 'horizontal', contents, ...style });
const note = (value: string, bg = C.sky, color = C.ink): Flex =>
  column([text(value, { color })], { backgroundColor: bg, cornerRadius: 'md', paddingAll: 'md', margin: 'md' });

function actionButton(label: string, action: Flex, bg: string): Flex {
  return column([text(label, { align: 'center', weight: 'bold', wrap: false, adjustMode: 'shrink-to-fit' })], {
    backgroundColor: bg,
    cornerRadius: 'lg',
    height: '46px',
    justifyContent: 'center',
    paddingStart: 'sm',
    paddingEnd: 'sm',
    flex: 1,
    action,
  });
}

const uriButton = (label: string, uri: string) => actionButton(label, { type: 'uri', label: clip(label, LABEL_MAX), uri }, C.yellow);
/** 按下跟「去哪玩」卡片的「📖 詳細」一樣，由 outing.ts 回懶人包全文 */
const guideButton = (id: number) =>
  actionButton('📖 原本的懶人包', { type: 'postback', label: '📖 原本的懶人包', data: JSON.stringify({ s: 'info', g: id }), displayText: '📖 原本的懶人包' }, C.sky);

export function weatherText(w: DayPlanResult['weather']): string | null {
  if (!w) return null;
  const icon = isWet(w) ? '☔' : w.rainChance >= 30 ? '🌦️' : '☀️';
  return `${icon} 降雨 ${w.rainChance}%・體感 ${w.feelsMin}–${w.feelsMax}°`;
}

function stopTags(s: TimedStop): string {
  const tags = [
    isWishPlace(s.place) ? '📝 想做清單' : '',
    s.place.status === 'done' ? '🏁 去過' : '',
  ].filter(Boolean);
  return tags.join('・');
}

function stopRow(s: TimedStop, i: number): Flex {
  const rule = ACT_RULE[s.act];
  const lines: Flex[] = [];
  if (s.legKm != null) lines.push(text(`↓ ${legText(s.legKm)}`, { size: 'xs', color: C.soft }));
  lines.push(
    row([
      text(hhmm(s.arrive), { flex: 0, weight: 'bold', wrap: false }),
      text(`${i + 1}. ${s.place.name}`, { flex: 1, weight: 'bold', margin: 'md' }),
    ])
  );
  const tags = stopTags(s);
  lines.push(text([`${rule.emoji} ${rule.label}・待 ${s.minutes} 分`, tags].filter(Boolean).join('・'), { size: 'xs', color: C.soft }));
  if (s.hours?.warn) lines.push(text(`⚠️ ${s.hours.warn}（${s.hours.info}）`, { size: 'xs', color: C.coral }));
  else if (s.hours?.info) lines.push(text(s.hours.info, { size: 'xs', color: C.soft }));
  else if (CHECKED_CATEGORIES.has(s.place.category)) lines.push(text('營業時間沒查到，出門前看一下', { size: 'xs', color: C.soft }));
  if (s.hint) lines.push(text(`💡 ${clip(s.hint, 40)}`, { size: 'xs', color: C.soft }));
  if (s.honest?.length) lines.push(text(honestLine(s.honest), { size: 'xs', color: C.coral }));
  return column(lines, { margin: 'md', spacing: 'xs' });
}

function planBubble(plan: DayPlan, i: number, res: DayPlanResult): Flex {
  const { req } = res;
  const head: Flex[] = [
    text(`方案 ${PLAN_LETTER[i]}`, { size: 'xs', color: C.soft }),
    text(clip(plan.title, 40), { size: 'lg', weight: 'bold' }),
    text(`${dayText(req.date)} ${hhmm(plan.stops[0].arrive)}–${hhmm(plan.end)}・約 ${money(plan.cost)}（估）`, { size: 'sm', color: C.soft }),
  ];
  const weather = weatherText(res.weather);
  if (weather) head.push(text(weather, { size: 'sm', color: C.soft }));
  const body: Flex[] = [
    ...(i === 0 ? [column([text(introLines(res).join('\n'), { size: 'xs' })], { backgroundColor: C.sky, cornerRadius: 'md', paddingAll: 'md', margin: 'none' })] : []),
    column(head, { spacing: 'xs', margin: i === 0 ? 'lg' : 'none' }),
    { type: 'separator', color: C.line, margin: 'lg' },
  ];
  plan.stops.forEach((s, j) => body.push(stopRow(s, j)));
  if (plan.inBudget === true) body.push(note(`✅ 在預算 ${money(req.budget!)} 內（花費是估的）`, C.green));
  if (plan.inBudget === false) body.push(note(`⚠️ 大概會超過預算 ${money(req.budget!)}`, C.coralBg, C.coral));
  if (plan.overtime) body.push(note(`⏰ 會排到 ${hhmm(plan.end)}，比${req.window.label}晚一點`, C.coralBg, C.coral));
  if (plan.onWay.length) {
    const where = (after: number) =>
      after <= 0 ? '出發前' : after >= plan.stops.length ? `${plan.stops.at(-1)!.place.name}之後` : `${plan.stops[after - 1].place.name}之後`;
    const lines = plan.onWay.map((d) => `・${d.place.name}（${extraText(d.extraKm)}，${where(d.after)}）`);
    body.push(note(`🧭 順路還能去（想做清單）\n${lines.join('\n')}`));
  }
  if (plan.nearFood?.length) body.push(note(`🍜 附近名單美食\n${plan.nearFood.map((l) => `・${clip(l, 44)}`).join('\n')}`));
  const buttons: Flex[] = [];
  if (plan.mapUrl) buttons.push(uriButton('🗺️ 照這個順序走', plan.mapUrl));
  if (plan.guideId != null) buttons.push(guideButton(plan.guideId));
  return {
    type: 'bubble',
    size: 'mega',
    styles: { body: { backgroundColor: C.paper }, ...(buttons.length ? { footer: { backgroundColor: C.paper } } : {}) },
    body: column(body, { paddingAll: 'lg' }),
    ...(buttons.length ? { footer: column(buttons, { spacing: 'sm', paddingAll: 'md' }) } : {}),
  };
}

function summaryLine(res: DayPlanResult): string {
  const acts = res.req.acts.map((a) => ACT_RULE[a].label).join('、');
  const budget = res.req.budget != null ? `，預算 ${money(res.req.budget)}` : '';
  return `${dayText(res.req.date)}${res.req.window.label}${acts ? `：${acts}` : ''}${budget}`;
}

/** 排不出來時給的話：說清楚是缺什麼，並給下一步 */
export function noPlanText(res: DayPlanResult): string {
  const lines = [`🗓️ ${summaryLine(res)}`, '這次湊不出符合的行程。'];
  if (res.notices.length) lines.push(...res.notices.map((n) => `・${n}`));
  lines.push('可以少一件事、換個地區，或打「去哪玩」挑現成的懶人包。');
  return lines.join('\n');
}

/** 第一張卡片最上面：使用者說了什麼、怎麼排的、有什麼例外 */
function introLines(res: DayPlanResult): string[] {
  return [
    `🗓️ ${summaryLine(res)}`,
    `排了 ${res.plans.length} 套，從${res.originLabel}附近找；${res.req.fixedOrder ? '照你說的先後排' : '順序排成最順的走法'}，花費是估的。`,
    ...res.notices.map((n) => `・${n}`),
    ...(res.hoursFailure ? [`・營業時間沒查到：${res.hoursFailure}`] : []),
  ];
}

export function dayPlanMessage(res: DayPlanResult): Message {
  if (!res.plans.length) return { type: 'text', text: noPlanText(res) };
  const head = introLines(res).join('\n');
  return {
    type: 'flex',
    altText: clip(`${head}\n${res.plans.map((p, i) => `${PLAN_LETTER[i]}. ${p.title}`).join('\n')}`, ALT_MAX),
    contents: { type: 'carousel', contents: res.plans.map((p, i) => planBubble(p, i, res)) },
  };
}

export function routeText(res: RouteResult): string {
  const lines: string[] = [];
  if (res.stops.length < 2) {
    if (res.date == null && !res.missing.length && !res.noCoords.length && !res.stops.length) {
      return '行程裡還沒有排日期的地點。\n打「排順序 地點A、地點B、地點C」，我幫你排最順的走法。';
    }
    lines.push('要兩個以上有座標的地點才排得出順序。');
  } else {
    const from = res.startLabel ? `從${res.startLabel}出發，` : '';
    const title = res.date ? `🧭 ${dayText(res.date)}的行程，最順的走法` : '🧭 最順的走法';
    lines.push(`${title}（${from}大約 ${res.km.toFixed(1)} 公里）`);
    res.stops.forEach((p, i) => lines.push(`${i + 1}. ${p.name}`));
    if (res.givenKm != null && res.givenKm - res.km >= 0.3) lines.push(`比你列的順序少走約 ${(res.givenKm - res.km).toFixed(1)} 公里`);
    if (res.givenKm != null && res.givenKm - res.km < 0.3) lines.push('你列的順序已經很順了');
  }
  if (res.onWay.length) {
    lines.push('', '順路還能去（想做清單）：');
    for (const d of res.onWay) {
      const after = d.after <= 0 ? '出發後先去' : `接在 ${res.stops[d.after - 1]?.name ?? '最後'} 後面`;
      lines.push(`・${d.place.name}（${extraText(d.extraKm)}，${after}）`);
    }
  }
  if (res.missing.length) lines.push('', `地圖上找不到：${res.missing.join('、')}`);
  if (res.noCoords.length) lines.push(`沒有座標、沒排進去：${res.noCoords.join('、')}`);
  if (res.mapUrl && res.stops.length >= 2) lines.push('', `🗺️ ${res.mapUrl}`);
  return clip(lines.join('\n'), TEXT_MAX);
}
