/**
 * 公帳金額規則：LINE「餘額」「本月」和網頁 💰 公帳共用這一份（網頁從 src/apps/adventure-map/ledger.ts import）
 * 純函式，不可用 Deno 全域或 npm: 值 import，網頁才能直接打包
 */

export interface LedgerAmountRow {
  kind: string;
  amount: number;
  method: string;
  checked: boolean;
  spent_on: string;
}

/** 流水顯示的正負：入金、調整照正負；支出是負的（退款是負數支出，顯示成 +） */
export const signedAmount = (e: LedgerAmountRow): number => (e.kind === 'expense' ? -e.amount : e.amount);

/** 自己付（method own）：錢沒從公帳帳戶出去，算付款人自己出的。checked 是舊規則「已從公帳轉回」，那筆公帳確實付過 */
export const isSelfPaid = (e: LedgerAmountRow): boolean => e.kind === 'expense' && e.method === 'own' && !e.checked;

/** 對公帳餘額的影響：自己付不算，其他照 signedAmount */
export const potEffect = (e: LedgerAmountRow): number => (isSelfPaid(e) ? 0 : signedAmount(e));

/** 某天（含）為止帳上的公帳餘額 */
export function balanceThrough<T extends LedgerAmountRow>(entries: T[], date: string): number {
  return entries.filter((e) => e.spent_on <= date).reduce((s, e) => s + potEffect(e), 0);
}

/** 某月（YYYY-MM）的支出（含自己付、退款為負數支出） */
export function expensesIn<T extends LedgerAmountRow>(entries: T[], month: string): T[] {
  return entries.filter((e) => e.kind === 'expense' && e.spent_on.startsWith(month));
}

/** 金額合計 */
export const sumAmount = <T extends { amount: number }>(list: T[]): number => list.reduce((s, e) => s + e.amount, 0);

/** 某月支出依分類小計，金額大的在前；沒分類算 other */
export function spendByCategory<T extends LedgerAmountRow & { category: string | null }>(
  entries: T[],
  month: string
): { key: string; amount: number }[] {
  const by = new Map<string, number>();
  for (const e of expensesIn(entries, month)) {
    const key = e.category ?? 'other';
    by.set(key, (by.get(key) ?? 0) + e.amount);
  }
  return [...by.entries()].sort((a, b) => b[1] - a[1]).map(([key, amount]) => ({ key, amount }));
}

// ───────────────────────── 🎯 預算（網頁回顧／流水頂端、LINE「本月」「餘額」同一份）─────────────────────────

/** 每月總預算的備援值：dating_map_settings.ledger_monthly_budget 讀不到時用；null＝不設 */
export const LEDGER_MONTHLY_BUDGET: number | null = 20000;

/** 用到這個比例以上就在流水頂端（網頁）／記帳回覆（LINE）提一句 */
export const BUDGET_TIGHT = 0.9;

/**
 * 從 dating_map_settings 讀到的列取每月總預算：沒有這列回 fallback；value 是 null 代表刻意不設；
 * 不是正數就當沒讀到，沿用 fallback
 */
export function monthlyBudgetFrom(rows: { key: string; value: unknown }[], fallback: number | null = LEDGER_MONTHLY_BUDGET): number | null {
  const row = rows.find((r) => r.key === 'ledger_monthly_budget');
  if (!row) return fallback;
  if (row.value === null) return null;
  return typeof row.value === 'number' && Number.isFinite(row.value) && row.value > 0 ? row.value : fallback;
}

export interface BudgetUse {
  key: string;
  budget: number;
  spent: number;
}

/** 有設每月上限（monthly_budget）的分類，這個月各用了多少；沒設的不列 */
export function categoryBudgetUse<T extends LedgerAmountRow & { category: string | null }>(
  entries: T[],
  month: string,
  categories: { key: string; budget: number | null | undefined }[]
): BudgetUse[] {
  const cur = expensesIn(entries, month);
  return categories
    .filter((c) => c.budget)
    .map((c) => ({ key: c.key, budget: c.budget as number, spent: sumAmount(cur.filter((e) => e.category === c.key)) }));
}

/** 「已用 62%」「超過預算 $1,200」 */
export const budgetUsedText = (spent: number, budget: number, money: (n: number) => string): string =>
  spent > budget ? `超過預算 ${money(spent - budget)}` : `已用 ${Math.round((spent / budget) * 100)}%`;

/** 這個月（today 所在月）還能花多少、剩幾天（含今天）、每天約多少；超過時 perDay 為 0 */
export function budgetLeft(spent: number, budget: number, today: string): { remain: number; daysLeft: number; perDay: number } {
  const [y, m, d] = today.split('-').map(Number);
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const daysLeft = dim - d + 1;
  const remain = budget - spent;
  return { remain, daysLeft, perDay: remain > 0 ? Math.floor(remain / daysLeft) : 0 };
}

// ───────────────────────── 🧋 寶寶的飲料（網頁、LINE 同一份）─────────────────────────

/** 🧋 寶寶一週喝幾次飲料以內（週一到週日） */
export const LEDGER_DRINK_WEEKLY_LIMIT = 2;

const isoDay = (date: string) => new Date(`${date}T00:00:00Z`);

/** 日期字串加減天數（YYYY-MM-DD，用 UTC 算，不受時區影響） */
export function addDaysIso(date: string, n: number): string {
  const d = isoDay(date);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 這天所在那週的週一 */
export function weekStart(date: string): string {
  return addDaysIso(date, -((isoDay(date).getUTCDay() + 6) % 7));
}

export const daysBetweenIso = (from: string, to: string): number => Math.round((isoDay(to).getTime() - isoDay(from).getTime()) / 86400000);

/** 標了飲料的支出算一次；退款是負數，不算喝了一次 */
export const isDrink = (e: { kind: string; amount: number; is_drink?: boolean | null }): boolean =>
  e.kind === 'expense' && e.is_drink === true && e.amount >= 0;

/** 最近幾週（舊到新，最後一格是這週）的次數；跨全部流水算，跨月的週不會被切斷 */
export function drinkWeeks<T extends { kind: string; amount: number; is_drink?: boolean | null; spent_on: string }>(
  entries: T[],
  today: string,
  weeks: number
): { start: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const e of entries) {
    if (!isDrink(e)) continue;
    const start = weekStart(e.spent_on);
    counts.set(start, (counts.get(start) || 0) + 1);
  }
  const thisWeek = weekStart(today);
  return Array.from({ length: weeks }, (_, i) => {
    const start = addDaysIso(thisWeek, (i - weeks + 1) * 7);
    return { start, count: counts.get(start) || 0 };
  });
}

/** 距離上次喝幾天（0＝今天喝過）；未來日期不算，從沒標記過回 null */
export function drinkFreeDays<T extends { kind: string; amount: number; is_drink?: boolean | null; spent_on: string }>(
  entries: T[],
  today: string
): number | null {
  const last = entries.filter((e) => isDrink(e) && e.spent_on <= today).map((e) => e.spent_on).sort().pop();
  return last ? daysBetweenIso(last, today) : null;
}
