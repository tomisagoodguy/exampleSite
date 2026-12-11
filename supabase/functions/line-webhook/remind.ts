/** 個人提醒：指令解析、存取與早上那則推播。只給 LINE_REMINDER_OWNER 用，內容不可寫進 log */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

export interface ReminderDraft {
  /** YYYY-MM-DD；每年的提醒只看月日 */
  dueOn: string;
  yearly: boolean;
  body: string;
  phrase: string | null;
}

export type ReminderCommand =
  | { type: 'add'; draft: ReminderDraft }
  | { type: 'usage' }
  | { type: 'list' }
  | { type: 'phrase'; body: string }
  | { type: 'phraseTooLong' }
  | { type: 'stats' };

/** 提醒的按鈕：id 是要完成的那一筆 */
export interface ReminderStep {
  s: 'rem';
  id: number;
}

export interface ReminderReply {
  text: string;
  buttons: { label: string; data: ReminderStep }[];
}

interface ListedReminder {
  id: number;
  body: string;
  yearly: boolean;
  next_on: string;
  total: number;
}

interface DueReminder {
  body: string;
  yearly: boolean;
  next_on: string;
}

type Prepared =
  | { sent: true }
  | { sent: false; retry_key: string; phrase: string | null; usable_left: number; reminders: DueReminder[] };

export interface Weather {
  min: number;
  max: number;
  rain: number;
}

const BODY_MAX = 100;
const PHRASE_MAX = 200;
const LOW_PHRASES = 4;
const WEEKDAY = ['一', '二', '三', '四', '五', '六', '日'];
const DAYS_AHEAD: Record<string, number> = { 今天: 0, 明天: 1, 後天: 2 };
const TAIPEI = { latitude: '25.0478', longitude: '121.5319' };
const USAGE = [
  '這樣記：',
  '記 12/15 還書',
  '記 明天 還書｜記得帶書',
  '記 每年 3/1 繳年費',
  '',
  `日期可以用 今天、明天、後天、週五、下週一、12/15。內容最多 ${BODY_MAX} 字，｜後面要說的話最多 ${PHRASE_MAX} 字。`,
].join('\n');

const chars = (text: string) => Array.from(text).length;

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** 週一是 0 */
const weekdayIndex = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

const dateLabel = (date: string) =>
  `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${WEEKDAY[weekdayIndex(date)]}）`;

/** M/D 取今天或之後最近的一次，2/29 會往後找到閏年；記帳的 resolveMonthDay 是往前找，不能共用 */
function nextMonthDay(token: string, today: string): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})$/.exec(token);
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  const thisYear = Number(today.slice(0, 4));
  for (let year = thisYear; year <= thisYear + 8; year++) {
    const utc = new Date(Date.UTC(year, month - 1, day));
    if (utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) continue;
    const date = utc.toISOString().slice(0, 10);
    if (date >= today) return date;
  }
  return null;
}

export function resolveFutureDate(token: string, today: string): string | null {
  if (Object.hasOwn(DAYS_AHEAD, token)) return addDays(today, DAYS_AHEAD[token]);
  const week = /^(下?)週([一二三四五六日])$/.exec(token);
  if (week) {
    const target = WEEKDAY.indexOf(week[2]);
    const current = weekdayIndex(today);
    return addDays(today, week[1] ? 7 - current + target : (target - current + 7) % 7);
  }
  return nextMonthDay(token, today);
}

function splitToken(text: string): [string, string] {
  const match = /^(\S+)\s+([\s\S]+)$/.exec(text);
  return match ? [match[1], match[2]] : [text, ''];
}

function parseDraft(text: string, today: string): ReminderDraft | null {
  let [token, rest] = splitToken(text);
  const yearly = token === '每年';
  if (yearly) [token, rest] = splitToken(rest);
  const dueOn = yearly ? nextMonthDay(token, today) : resolveFutureDate(token, today);
  if (!dueOn) return null;

  const cut = rest.search(/[｜|]/);
  const body = (cut < 0 ? rest : rest.slice(0, cut)).trim();
  const phrase = cut < 0 ? null : rest.slice(cut + 1).trim();
  if (!body || chars(body) > BODY_MAX) return null;
  if (phrase !== null && (!phrase || chars(phrase) > PHRASE_MAX)) return null;
  return { dueOn, yearly, body, phrase };
}

/** 不是提醒指令就回 null，交回原本的流程 */
export function parseReminder(text: string, today: string): ReminderCommand | null {
  const trimmed = text.trim();
  if (trimmed === '提醒') return { type: 'list' };
  if (trimmed === '句子') return { type: 'stats' };

  const match = /^(記|句子)\s+([\s\S]+)$/.exec(trimmed);
  if (!match) return null;
  if (match[1] === '句子') {
    return chars(match[2]) > PHRASE_MAX ? { type: 'phraseTooLong' } : { type: 'phrase', body: match[2] };
  }
  const draft = parseDraft(match[2], today);
  return draft ? { type: 'add', draft } : { type: 'usage' };
}

/** 資料庫的錯誤訊息可能帶到提醒內容，所以只留錯誤代碼 */
async function callRpc<T>(db: SupabaseClient, name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(`dating_map_reminder_${name}`, args);
  if (error) throw new Error(`提醒 ${name} 失敗 ${error.code ?? ''}`);
  return data as T;
}

async function replyList(db: SupabaseClient, key: string, today: string): Promise<ReminderReply> {
  const rows = await callRpc<ListedReminder[]>(db, 'list', { p_key: key, p_today: today });
  if (!rows.length) return { text: '目前沒有提醒。打「記 明天 還書」就能新增。', buttons: [] };

  const lines = rows.map((r, i) => {
    const mark = r.yearly ? '🔁 ' : r.next_on < today ? '⚠️ ' : '';
    return `${i + 1}. ${mark}${dateLabel(r.next_on)} ${r.body}`;
  });
  const more = rows[0].total - rows.length;
  if (more > 0) lines.push(`…還有 ${more} 件`);
  return {
    text: ['📌 提醒', ...lines, '', '做完就按下面的按鈕；🗑 是刪掉每年的提醒'].join('\n'),
    buttons: rows.map((r, i) => ({
      label: `${r.yearly ? '🗑' : '✅'} ${i + 1}. ${r.body}`,
      data: { s: 'rem', id: r.id },
    })),
  };
}

export async function runReminder(
  db: SupabaseClient,
  key: string,
  command: ReminderCommand,
  messageId: string,
  today: string
): Promise<ReminderReply> {
  const plain = (text: string): ReminderReply => ({ text, buttons: [] });
  switch (command.type) {
    case 'usage':
      return plain(USAGE);
    case 'phraseTooLong':
      return plain(`句子最多 ${PHRASE_MAX} 字，這句沒有存`);
    case 'list':
      return await replyList(db, key, today);
    case 'stats': {
      const usable = await callRpc<number>(db, 'phrase_stats', { p_key: key, p_today: today });
      return plain(`💬 還有 ${usable} 句可以用。打「句子 早安」就能新增。`);
    }
    case 'phrase': {
      const [row] = await callRpc<{ created: boolean; usable: number }[]>(db, 'add_phrase', {
        p_key: key,
        p_today: today,
        p_body: command.body,
      });
      return plain(`${row.created ? '💬 存好了' : '這句已經有了'}，還有 ${row.usable} 句可以用`);
    }
    case 'add': {
      const { dueOn, yearly, body, phrase } = command.draft;
      const id = await callRpc<number>(db, 'add', {
        p_key: key,
        p_message_id: messageId,
        p_due_on: dueOn,
        p_yearly: yearly,
        p_body: body,
        p_phrase: phrase,
      });
      const lines = [`📌 ${yearly ? '每年，下次 ' : ''}${dateLabel(dueOn)} ${body}`];
      if (phrase) lines.push(`當天可以說：${phrase}`);
      return { text: lines.join('\n'), buttons: [{ label: '↩️ 取消', data: { s: 'rem', id } }] };
    }
  }
}

export async function finishReminder(db: SupabaseClient, key: string, id: number): Promise<string> {
  const body = await callRpc<string | null>(db, 'finish', { p_key: key, p_id: id });
  return body === null ? '這件已經不在了' : `✅ 已移除：${body}`;
}

/** 查不到就回 null，早上那則照送 */
export async function fetchTaipeiWeather(today: string): Promise<Weather | null> {
  const params = new URLSearchParams({
    ...TAIPEI,
    daily: 'temperature_2m_min,temperature_2m_max,precipitation_probability_max',
    timezone: 'Asia/Taipei',
    forecast_days: '1',
  });
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { daily } = (await res.json()) as { daily?: Record<string, unknown[]> };
    const [min, max, rain] = [
      daily?.temperature_2m_min?.[0],
      daily?.temperature_2m_max?.[0],
      daily?.precipitation_probability_max?.[0],
    ];
    if (daily?.time?.[0] !== today || typeof min !== 'number' || typeof max !== 'number' || typeof rain !== 'number') {
      throw new Error('回應格式不符');
    }
    return { min: Math.round(min), max: Math.round(max), rain };
  } catch (err) {
    console.error('[line-webhook] 早上天氣查詢失敗', err instanceof Error ? err.message : 'unknown');
    return null;
  }
}

type FlexComponent = Record<string, unknown>;

const flexText = (text: string, extra: FlexComponent = {}): FlexComponent => ({ type: 'text', text, wrap: true, ...extra });

const flexSection = (title: string, lines: string[]): FlexComponent[] =>
  lines.length
    ? [
        {
          type: 'box',
          layout: 'vertical',
          spacing: 'xs',
          contents: [
            flexText(title, { size: 'sm', weight: 'bold', color: '#8C7A5B' }),
            ...lines.map((line) => flexText(`・${line}`)),
          ],
        },
      ]
    : [];

export function buildSummary(
  data: { phrase: string | null; usable_left: number; reminders: DueReminder[] },
  weather: Weather | null,
  today: string
): FlexComponent {
  const { phrase, usable_left: left, reminders } = data;
  const within = (from: number, to: number) =>
    reminders.filter((r) => {
      const days = daysBetween(today, r.next_on);
      return days >= from && days <= to;
    });
  const dated = (r: DueReminder) => `${dateLabel(r.next_on)} ${r.body}`;

  const contents: FlexComponent[] = [flexText(`早安，今天 ${dateLabel(today)}`, { weight: 'bold', size: 'lg' })];
  if (weather) {
    const icon = weather.rain >= 60 ? '🌧' : weather.rain >= 30 ? '🌦' : '🌤';
    contents.push(flexText(`${icon} 台北 ${weather.min}–${weather.max}°C，降雨 ${weather.rain}%`));
  }
  contents.push(
    ...flexSection('今天', within(0, 0).map((r) => r.body)),
    ...flexSection('明天', within(1, 1).map((r) => r.body)),
    ...flexSection('還沒做', within(-7, -1).map(dated)),
    ...flexSection('快到了', within(7, 7).filter((r) => r.yearly).map(dated))
  );

  if (phrase) {
    contents.push({ type: 'separator' }, flexText('可以這樣說', { size: 'sm', color: '#8C7A5B' }), flexText(phrase));
    if (left <= LOW_PHRASES) {
      contents.push(flexText(`句庫剩 ${left} 句，打「句子 早安」可以補`, { size: 'xs', color: '#999999' }));
    }
  } else {
    contents.push(
      { type: 'separator' },
      flexText('句庫用完了，打「句子 早安」可以補', { size: 'xs', color: '#999999' })
    );
  }

  return {
    type: 'flex',
    // 會出現在鎖定畫面，不放內容
    altText: '早安提醒',
    contents: {
      type: 'bubble',
      body: { type: 'box', layout: 'vertical', spacing: 'md', contents },
      ...(phrase
        ? {
            footer: {
              type: 'box',
              layout: 'vertical',
              contents: [
                { type: 'button', style: 'secondary', action: { type: 'clipboard', label: '複製', clipboardText: phrase } },
              ],
            },
          }
        : {}),
    },
  };
}

/** 一天只送一則；LINE 用同一個 retry key 擋重複，回 409 代表先前那次其實有送到 */
export async function sendMorning(
  db: SupabaseClient,
  config: { key: string; userId: string; token: string; today: string }
): Promise<'sent' | 'already'> {
  const { key, userId, token, today } = config;
  const run = await callRpc<Prepared>(db, 'prepare', { p_key: key, p_today: today });
  if (run.sent) return 'already';

  const message = buildSummary(run, await fetchTaipeiWeather(today), today);
  const res = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Line-Retry-Key': run.retry_key,
    },
    body: JSON.stringify({ to: userId, messages: [message] }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok && res.status !== 409) throw new Error(`早上推播失敗 ${res.status}`);
  await callRpc<null>(db, 'mark_sent', { p_key: key, p_today: today });
  return 'sent';
}
