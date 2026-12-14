/** 行程健檢用的日期小工具（沒有 import，parse.ts 也用） */

export const utcDay = (date: string) => Date.parse(`${date}T00:00:00Z`);
export const addDays = (date: string, days: number) => new Date(utcDay(date) + days * 86400_000).toISOString().slice(0, 10);
export const weekdayText = (date: string) => '日一二三四五六'[new Date(utcDay(date)).getUTCDay()];
export const shortDate = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

/** 「12/20」「明天」「後天」「週六」→ 今天以後最近的那天；看不懂回 null */
export function futureDate(token: string, today: string): string | null {
  const t = token.trim();
  const rel: Record<string, number> = { 今天: 0, 明天: 1, 後天: 2 };
  if (Object.hasOwn(rel, t)) return addDays(today, rel[t]);
  const week = /^(?:這|下)?(?:週|星期|禮拜)([一二三四五六日天])$/.exec(t);
  if (week) {
    const target = '日一二三四五六'.indexOf(week[1] === '天' ? '日' : week[1]);
    const now = new Date(utcDay(today)).getUTCDay();
    let diff = (target - now + 7) % 7;
    if (t.startsWith('下')) diff += 7;
    return addDays(today, diff);
  }
  const md = /^(\d{1,2})[/／月](\d{1,2})日?$/.exec(t);
  if (!md) return null;
  const year = Number(today.slice(0, 4));
  for (const y of [year, year + 1]) {
    const d = new Date(Date.UTC(y, Number(md[1]) - 1, Number(md[2])));
    if (d.getUTCMonth() !== Number(md[1]) - 1 || d.getUTCDate() !== Number(md[2])) return null;
    const iso = d.toISOString().slice(0, 10);
    if (iso >= today) return iso;
  }
  return null;
}

