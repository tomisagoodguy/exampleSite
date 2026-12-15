/**
 * 💧 喝水提醒：pg_cron 每天台北 10–22 點整點呼叫 /water-remind，給開著提醒的人推「一句喝水的話＋一張 LINE 官方會動貼圖」。
 * 句子：10 點早安組、22 點晚安組、其他時段從 30 句裡輪流（同一天不重複，隔天同一小時換一句）。
 * 設定存在 dating_map_settings.water_reminder（recipients／hours／reserve），網頁和 LINE 共用；紀錄在 dating_map_water_log。
 * 這支只放不連網的規則（挑句子、挑貼圖、解析指令、算 LINE 剩餘則數），推播與資料庫在 index.ts。
 */

export const WATER_JOB = 'line-water-remind';
export const DEFAULT_HOURS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
export const DEFAULT_RESERVE = 40;

/** 早上第一則 */
export const MORNING_LINES = [
  '早安寶寶☀️ 起床先喝一杯水，把身體叫醒！',
  '新的一天開始囉～第一杯水先喝下去 💧',
  '早安！今天的喝水任務開始，先來一杯 🥛',
  '寶寶早～睡了一整晚身體好渴，快喝水 💦',
  '早安喝水打卡時間到！一杯溫開水走起 ☀️',
];

/** 晚上最後一則 */
export const NIGHT_LINES = [
  '今天最後一次提醒💧 睡前喝幾口水就好，晚安寶寶 🌙',
  '晚安前小口喝點水，明天皮膚會謝謝你 ✨',
  '今天辛苦了！喝口水再去睡，晚安 🌙',
  '最後一杯水時間～小小口就好，不然半夜要跑廁所 🤭',
  '睡前補一點水，今天的喝水任務完成 🎉 晚安',
];

/** 10 點與 22 點之外的時段輪流用 */
export const DAY_LINES = [
  '寶寶～喝水時間到囉 💧',
  '叮咚！你的水杯在等你 🥤',
  '休息一下，喝口水再繼續 💦',
  '提醒寶寶：現在、立刻、馬上喝水 💧',
  '阿康派我來盯你喝水，快喝 👀',
  '水水不喝，皮膚會哭哭 😢 快補水！',
  '喝水小精靈報到 🧚 來一杯吧',
  '今天的你很棒，喝口水會更棒 ✨',
  '你多久沒喝水了？現在補一杯 💧',
  '拿起水杯，咕嚕咕嚕咕嚕 🥤',
  '小提醒：身體 70% 是水，要記得補貨 💦',
  '忙歸忙，水還是要喝喔 💧',
  '寶寶喝水了沒？沒有的話現在喝 😤',
  '一口也好，喝水時間到 🥛',
  '補水補起來！喝完按「💧 喝了」讓我知道 💪',
  '嘴巴乾乾的嗎？那就是在叫你喝水 💦',
  '喝水比滑手機重要一點點，先喝再滑 📱💧',
  '叮！整點喝水鬧鐘響了 ⏰',
  '來，乾杯！跟白開水乾杯 🥂',
  '水杯舉起來～喝水運動開始 💧',
  '今天的水量目標還沒達成喔，加油 💪',
  '寶寶的專屬喝水提醒又來了 💌',
  '喝水會變可愛，雖然你已經很可愛 🥰',
  '整點報時：喝水的時間到了 🕐',
  '別讓水杯孤單，陪它喝一口 🥤',
  '補充水分，元氣滿滿 ⚡',
  '咕嚕一下！喝完再繼續忙 💦',
  '提醒一下下：喝水、喝水、喝水 💧💧💧',
  '下午容易累，喝口水提提神 ☕💧',
  '有人在想你，也有人想要你喝水 💧',
];

/**
 * LINE 開放給機器人傳的官方貼圖（developers.line.biz 的 sticker list），只挑會動的三組：
 * 11537 熊大兔兔莎莉、11538 CHOCO & Friends、11539 BT21
 */
export const WATER_STICKERS: { packageId: string; stickerId: string }[] = [
  ...['52002734', '52002735', '52002736', '52002737', '52002738'].map((stickerId) => ({ packageId: '11537', stickerId })),
  ...['51626494', '51626495', '51626496', '51626497', '51626498'].map((stickerId) => ({ packageId: '11538', stickerId })),
  ...['52114110', '52114111', '52114112', '52114113', '52114114'].map((stickerId) => ({ packageId: '11539', stickerId })),
];

/** 按「喝了」之後回的話 */
export const CHEER_LINES = [
  '好棒！今天第 {n} 杯 💧',
  '收到～第 {n} 杯，繼續保持 💪',
  '寶寶真乖，已經喝了 {n} 杯 🥰',
  '第 {n} 杯達成！皮膚在發光 ✨',
  '咕嚕成功 🎉 今天第 {n} 杯',
];

export interface WaterSettings {
  recipients: string[];
  hours: number[];
  reserve: number;
}

/** 讀 dating_map_settings.water_reminder；欄位壞掉就用預設（收件人預設空：誰都不推） */
export function parseWaterSettings(value: unknown): WaterSettings {
  const v = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const recipients = Array.isArray(v.recipients)
    ? [...new Set(v.recipients.filter((r): r is string => typeof r === 'string' && !!r.trim()).map((r) => r.trim()))]
    : [];
  const hours = Array.isArray(v.hours)
    ? [...new Set(v.hours.filter((h): h is number => Number.isInteger(h) && h >= 0 && h <= 23))].sort((a, b) => a - b)
    : [];
  const reserve = typeof v.reserve === 'number' && Number.isInteger(v.reserve) && v.reserve >= 0 ? v.reserve : DEFAULT_RESERVE;
  return { recipients, hours: hours.length ? hours : DEFAULT_HOURS, reserve };
}

/** 台北的日期與整點（cron 可能晚幾秒到，取當下的小時） */
export function taipeiClock(now: Date): { day: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return { day: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) };
}

/** 1970-01-01 起算第幾天，拿來讓每天的句子錯開 */
export function dayNumber(day: string): number {
  return Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * 這一則用哪句話：當天第一個時段用早安組、最後一個時段用晚安組，其他從 DAY_LINES 輪：
 * (天數 × 11 + 小時) mod 30，同一天的連續小時一定不同句，隔天同一小時往後跳 11 句
 */
export function pickLine(day: string, hour: number, hours: number[] = DEFAULT_HOURS): string {
  const d = dayNumber(day);
  if (hours.length > 1 && hour === hours[0]) return MORNING_LINES[mod(d, MORNING_LINES.length)];
  if (hours.length > 1 && hour === hours[hours.length - 1]) return NIGHT_LINES[mod(d, NIGHT_LINES.length)];
  return DAY_LINES[mod(d * 11 + hour, DAY_LINES.length)];
}

/** 這一則配哪張貼圖：每小時跳 4 張（15 張裡 4 與 15 互質），同一天 13 則都不同張、三組角色輪流出現 */
export function pickSticker(day: string, hour: number): { packageId: string; stickerId: string } {
  return WATER_STICKERS[mod(dayNumber(day) * 7 + hour * 4, WATER_STICKERS.length)];
}

/** 推播文字：今天已經按過「喝了」就附上杯數 */
export function reminderText(day: string, hour: number, drank: number, hours: number[] = DEFAULT_HOURS): string {
  const line = pickLine(day, hour, hours);
  return drank > 0 ? `${line}\n（今天喝了 ${drank} 杯了 👍）` : line;
}

export function cheerText(count: number, now: Date = new Date()): string {
  return CHEER_LINES[mod(Math.floor(now.getTime() / 1000) + count, CHEER_LINES.length)].replace('{n}', String(count));
}

/** 這小時要不要推：在設定的時段裡才推 */
export const isWaterHour = (hour: number, settings: WaterSettings) => settings.hours.includes(hour);

/**
 * LINE 本月還能推幾則：quota 是 { type: 'none' | 'limited', value? }，consumption 是 { totalUsage }。
 * 沒上限回 Infinity；讀不到回 null（不擋，照推）
 */
export function lineRemaining(quota: unknown, consumption: unknown): number | null {
  const q = quota as { type?: unknown; value?: unknown } | null;
  const c = consumption as { totalUsage?: unknown } | null;
  if (!q || typeof q !== 'object') return null;
  if (q.type === 'none') return Infinity;
  if (q.type !== 'limited' || typeof q.value !== 'number') return null;
  if (!c || typeof c.totalUsage !== 'number') return null;
  return q.value - c.totalUsage;
}

export type WaterCommand =
  | { a: 'drank' }
  | { a: 'snooze' }
  | { a: 'set'; on: boolean; who: 'self' | 'baby' }
  | { a: 'status' };

const strip = (text: string) => text.replace(/[\s！!。～~💧🥤🙅😴]/gu, '');

const COMMANDS: Record<string, WaterCommand> = {
  喝了: { a: 'drank' },
  喝水了: { a: 'drank' },
  我喝了: { a: 'drank' },
  我喝水了: { a: 'drank' },
  喝完了: { a: 'drank' },
  今天先停: { a: 'snooze' },
  今天喝夠了: { a: 'snooze' },
  今天不用提醒喝水: { a: 'snooze' },
  今天不要提醒喝水: { a: 'snooze' },
  停止喝水提醒: { a: 'set', on: false, who: 'self' },
  關閉喝水提醒: { a: 'set', on: false, who: 'self' },
  關掉喝水提醒: { a: 'set', on: false, who: 'self' },
  不要提醒我喝水: { a: 'set', on: false, who: 'self' },
  開啟喝水提醒: { a: 'set', on: true, who: 'self' },
  開始喝水提醒: { a: 'set', on: true, who: 'self' },
  打開喝水提醒: { a: 'set', on: true, who: 'self' },
  提醒我喝水: { a: 'set', on: true, who: 'self' },
  停止寶寶喝水提醒: { a: 'set', on: false, who: 'baby' },
  關閉寶寶喝水提醒: { a: 'set', on: false, who: 'baby' },
  開啟寶寶喝水提醒: { a: 'set', on: true, who: 'baby' },
  開始寶寶喝水提醒: { a: 'set', on: true, who: 'baby' },
  提醒寶寶喝水: { a: 'set', on: true, who: 'baby' },
  喝水提醒: { a: 'status' },
};

/** 喝水相關的文字指令；不是就回 null，交給其他指令 */
export function parseWaterCommand(text: string): WaterCommand | null {
  return COMMANDS[strip(text)] ?? null;
}

/** 名字在 LINE 文字裡的稱呼 */
export const callName = (person: string) => (person === '小黃' ? '寶寶' : person);

/** 「喝水提醒」查狀態的回覆 */
export function statusText(settings: WaterSettings, me: string, drank: number, snoozed: boolean): string {
  const hours = settings.hours;
  const span = hours.length ? `${hours[0]}–${hours[hours.length - 1]} 點，共 ${hours.length} 次` : '沒有設定時段';
  const people = settings.recipients.length ? settings.recipients.map(callName).join('、') : '沒有人';
  const mine = settings.recipients.includes(me)
    ? snoozed
      ? '你今天按了先停，明天早上再開始'
      : '你的提醒開著'
    : '你的提醒關著，打「開啟喝水提醒」就會開始';
  return `💧 喝水提醒：每天 ${span}\n目前會收到的人：${people}\n${mine}\n今天喝了 ${drank} 杯`;
}

/** 推播底下的兩顆按鈕：按了會傳文字回來，由 parseWaterCommand 接 */
export const WATER_BUTTONS = [
  { type: 'action', action: { type: 'message', label: '💧 喝了', text: '💧 喝了' } },
  { type: 'action', action: { type: 'message', label: '😴 今天先停', text: '今天先停' } },
] as const;

export type WaterMessage =
  | { type: 'text'; text: string }
  | { type: 'sticker'; packageId: string; stickerId: string; quickReply?: { items: typeof WATER_BUTTONS } };

/** 一則提醒＝文字＋貼圖（LINE 算一則），按鈕掛在最後一個泡泡 */
export function waterMessages(text: string, sticker: { packageId: string; stickerId: string }): WaterMessage[] {
  return [
    { type: 'text', text },
    { type: 'sticker', packageId: sticker.packageId, stickerId: sticker.stickerId, quickReply: { items: WATER_BUTTONS } },
  ];
}
