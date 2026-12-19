/**
 * LINE 帳本補上網頁有的 🎯 分類月預算與 🧋 寶寶飲料每週上限：數字都從 ledger-rules.ts 算（網頁 ledger.ts 同一份），
 * 這裡只把結果寫成短短幾行文字（手機一眼看完）。純函式，不讀資料庫。
 * 語氣和網頁一樣：飲料超過只寫數字，不提醒、不寫責備的話
 */
import {
  BUDGET_TIGHT,
  budgetLeft,
  budgetUsedText,
  categoryBudgetUse,
  drinkFreeDays,
  drinkWeeks,
  expensesIn,
  LEDGER_DRINK_WEEKLY_LIMIT,
  sumAmount,
  type LedgerAmountRow,
} from './ledger-rules.ts';

export interface LedgerLineRow extends LedgerAmountRow {
  category: string | null;
  is_drink?: boolean | null;
}

export interface LedgerLineCategory {
  key: string;
  label: string;
  emoji: string;
  monthly_budget?: number | null;
}

const money = (n: number) => `$${n.toLocaleString('en-US')}`;

/** 🎯 預算：總預算一行（本月多寫剩幾天每天約多少），有設上限的分類各一行；都沒設回空陣列 */
export function budgetLines(rows: LedgerLineRow[], categories: LedgerLineCategory[], monthlyBudget: number | null, today: string): string[] {
  const month = today.slice(0, 7);
  const lines: string[] = [];
  if (monthlyBudget) {
    const spent = sumAmount(expensesIn(rows, month));
    const left = budgetLeft(spent, monthlyBudget, today);
    const tail = spent > monthlyBudget ? '' : `，剩 ${left.daysLeft} 天每天約 ${money(left.perDay)}`;
    lines.push(`總預算 ${money(spent)}／${money(monthlyBudget)}・${budgetUsedText(spent, monthlyBudget, money)}${tail}`);
  }
  const use = categoryBudgetUse(rows, month, categories.map((c) => ({ key: c.key, budget: c.monthly_budget })));
  for (const u of use) {
    const c = categories.find((x) => x.key === u.key);
    lines.push(`${c ? `${c.emoji} ${c.label}` : u.key} ${money(u.spent)}／${money(u.budget)}・${budgetUsedText(u.spent, u.budget, money)}`);
  }
  return lines.length ? ['🎯 預算', ...lines] : [];
}

/** 🧋 寶寶的飲料：本週幾次／上限，和距離上次喝幾天 */
export function drinkLine(rows: LedgerLineRow[], today: string): string {
  const count = drinkWeeks(rows, today, 1)[0].count;
  const free = drinkFreeDays(rows, today);
  const freeText = free == null ? '' : free ? `・🌱 已經 ${free} 天沒喝` : '・今天喝過';
  return `🧋 寶寶的飲料 本週 ${count}／${LEDGER_DRINK_WEEKLY_LIMIT}${freeText}`;
}

/**
 * 記一筆之後的補充：這筆分類或總預算用到 9 成以上提一句（和網頁流水頂端同一個門檻）；
 * 是飲料就附本週次數。沒有要說的回空陣列
 */
export function afterSaveLines(
  rows: LedgerLineRow[],
  categories: LedgerLineCategory[],
  monthlyBudget: number | null,
  today: string,
  saved: { category: string; drink: boolean; spentOn: string }
): string[] {
  const month = saved.spentOn.slice(0, 7);
  const out: string[] = [];
  if (month === today.slice(0, 7)) {
    const cat = categories.find((c) => c.key === saved.category);
    const [u] = cat ? categoryBudgetUse(rows, month, [{ key: cat.key, budget: cat.monthly_budget }]) : [];
    if (cat && u && u.spent >= u.budget * BUDGET_TIGHT) out.push(`🎯 ${cat.emoji} ${cat.label}這個月${budgetUsedText(u.spent, u.budget, money)}`);
    if (monthlyBudget) {
      const spent = sumAmount(expensesIn(rows, month));
      if (spent >= monthlyBudget * BUDGET_TIGHT) out.push(`🎯 這個月總共${budgetUsedText(spent, monthlyBudget, money)}`);
    }
  }
  if (saved.drink) out.push(drinkLine(rows, today));
  return out;
}
