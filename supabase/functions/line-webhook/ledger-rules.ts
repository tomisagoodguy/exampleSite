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
