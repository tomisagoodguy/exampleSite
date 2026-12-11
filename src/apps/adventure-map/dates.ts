/** 日期小工具：從 ledger.ts 拆出來，讓主程式不用為了算「今天」就先載入整個記帳程式 */
const pad = (n: number) => String(n).padStart(2, '0');

export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function currentMonth(): string {
  return localDate().slice(0, 7);
}
