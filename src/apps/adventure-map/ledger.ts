import { BankBalance, BankData, BankTx, BankTxKind, PersonalSpend, PersonalSpendCategory, PlaceEntry } from '../../shared/types';
import {
  BANK_ESTIMATED,
  BANK_INSTITUTION,
  BANK_NOT_INCLUDED,
  BANK_TX_KIND,
  PERSONAL_SPEND_CATEGORY,
  LEDGER_BIG_EXPENSE,
  LEDGER_CARD_CLOSING_DAY,
  LEDGER_CATEGORY,
  LEDGER_CURRENCY,
  LEDGER_METHOD,
  LEDGER_DRINK_WEEKLY_LIMIT,
  LEDGER_MONTHLY_BUDGET,
  LEDGER_SHOW_SPECIAL,
  LedgerCategory,
  LedgerCategoryConfig,
  ledgerCategory,
  ledgerCategoryForPlace,
} from './data';
import {
  IDENTITIES,
  Identity,
  LedgerBalance,
  LedgerEntry,
  LedgerHistory,
  LedgerInput,
  LedgerKind,
  LedgerMethod,
  Trip,
} from './supabase';
import { esc, openModal, showToast } from './ui';

/** 💰 公帳分頁：📒 流水（本月逐日）、📅 月曆（每天花多少、去了哪）、✅ 核對（對信用卡帳單）、📊 回顧（月報） */
export type LedgerView = 'list' | 'calendar' | 'check' | 'review';

export interface LedgerState {
  /** YYYY-MM */
  month: string;
  view: LedgerView;
}

export interface LedgerHandlers {
  /** preset 用於「記入金」這類預先帶好欄位的入口 */
  onAdd: (preset?: Partial<LedgerInput>) => void;
  onEdit: (entry: LedgerEntry) => void;
  onSetChecked: (ids: number[], checked: boolean) => void;
  onDeleteMany: (ids: number[]) => void;
  onStateChange: (state: LedgerState) => void;
  onSaveBalance: (input: { checked_on: string; bank: number; card_owed: number; note: string | null }) => void;
  onDeleteBalance: (id: number) => void;
  /** 打開「🕘 改帳紀錄」（全部帳，含刪掉的） */
  onOpenHistory: () => void;
}

const WEEKDAY = '日一二三四五六';
const pad = (n: number) => String(n).padStart(2, '0');

function money(n: number): string {
  return `${n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('zh-TW')}`;
}

/** 本機日期 YYYY-MM-DD；toISOString 是 UTC，台灣早上 8 點前會變成昨天 */
export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function currentMonth(): string {
  return localDate().slice(0, 7);
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${y} 年 ${m} 月`;
}

/** withYear：不是今年才在前面加年份（跨月搜尋結果用） */
function dayLabel(date: string, withYear = false): string {
  const [y, m, d] = date.split('-').map(Number);
  const year = withYear && y !== new Date().getFullYear() ? `${y}/` : '';
  return `${year}${m}/${d}（${WEEKDAY[new Date(y, m - 1, d).getDay()]}）`;
}

/** 某月的結帳日 YYYY-MM-DD；結帳日大於當月天數就算月底。delta 用來往前後推月份 */
function closingIn(month: string, delta = 0): string {
  const ym = shiftMonth(month, delta);
  return `${ym}-${pad(Math.min(LEDGER_CARD_CLOSING_DAY, daysInMonth(ym)))}`;
}

/** 這筆刷卡會出現在哪一期帳單，回傳那期的結帳日 */
function statementClose(date: string): string {
  const close = closingIn(date.slice(0, 7));
  return date <= close ? close : closingIn(date.slice(0, 7), 1);
}

/** 帳單期間「9/16–10/15」：上一期結帳日隔天到這期結帳日 */
function periodLabel(close: string): string {
  const [py, pm, pd] = closingIn(close.slice(0, 7), -1).split('-').map(Number);
  const start = new Date(py, pm - 1, pd + 1);
  const [, m, d] = close.split('-').map(Number);
  return `${start.getMonth() + 1}/${start.getDate()}–${m}/${d}`;
}

const sum = (list: LedgerEntry[]) => list.reduce((s, e) => s + e.amount, 0);

const expensesIn = (entries: LedgerEntry[], month: string) =>
  entries.filter((e) => e.kind === 'expense' && e.spent_on.startsWith(month));

/** 流水顯示的正負：入金、調整照正負；支出是負的（退款是負數支出，顯示成 +） */
const signed = (e: LedgerEntry) => (e.kind === 'expense' ? -e.amount : e.amount);

/** 自己付（method own）：錢沒從公帳帳戶出去，算付款人自己出的。checked 是舊規則「已從公帳轉回」，那筆公帳確實付過 */
const isSelfPaid = (e: LedgerEntry) => e.kind === 'expense' && e.method === 'own' && !e.checked;

/** 對公帳餘額的影響：自己付不算，其他照 signed */
const potEffect = (e: LedgerEntry) => (isSelfPaid(e) ? 0 : signed(e));

/** 某天（含）為止帳上的公帳餘額 */
function balanceThrough(entries: LedgerEntry[], date: string): number {
  return entries.filter((e) => e.spent_on <= date).reduce((s, e) => s + potEffect(e), 0);
}

/** 月底為止的公帳餘額（銀行帳戶＋信用卡未繳合計）；字串比較時 -31 對所有月份都成立 */
function balanceAt(entries: LedgerEntry[], month: string): number {
  return balanceThrough(entries, `${month}-31`);
}

/** 每人到某天（含）為止出了多少：入金＋自己付。只是參考，沒有規定一次要存多少 */
function contributions(entries: LedgerEntry[], date: string): { who: Identity; deposit: number; self: number; total: number }[] {
  return IDENTITIES.map((who) => {
    const mine = entries.filter((e) => e.paid_by === who && e.spent_on <= date);
    const deposit = sum(mine.filter((e) => e.kind === 'deposit'));
    const self = sum(mine.filter(isSelfPaid));
    return { who, deposit, self, total: deposit + self };
  });
}

/** 🤝 誰出了多少：各自合計＋差額，想打平就由少的人記一筆入金 */
function contributionHTML(entries: LedgerEntry[], date: string, label: string): string {
  const rows = contributions(entries, date);
  const [a, b] = [...rows].sort((x, y) => y.total - x.total);
  const gap = a && b ? a.total - b.total : 0;
  return `
    ${rows
      .map((r) => `<p class="adv-ledger-sub">${esc(r.who)} 出了 <b>${money(r.total)}</b>（入金 ${money(r.deposit)}${r.self ? `＋自己付 ${money(r.self)}` : ''}）</p>`)
      .join('')}
    <p class="adv-ledger-sub">${label}${
      gap ? `${esc(a.who)}多出 <b>${money(gap)}</b>，${esc(b.who)}想打平可以存 ${money(gap)} 進公帳` : '兩人出的一樣多'
    }</p>`;
}

// ───────────────────────── 💳 阿康這個月流出多少 ─────────────────────────

/** 個人卡消費只有阿康有（dating_map_personal_spend 只匯入阿康的國泰、富邦卡） */
const PERSONAL_OWNER: Identity = '阿康';

interface MonthOutflow {
  /** 個人卡合計（刷退為負） */
  personal: number;
  byCategory: { key: PersonalSpendCategory; amount: number }[];
  /** 掏進公帳：當月阿康的入金 */
  deposit: number;
  /** 掏進公帳：當月阿康自己付的公帳支出，扣掉用個人卡刷的（那些已算在 personal） */
  self: number;
  /** 自己付裡用個人卡刷的合計：只算一次，歸在個人卡 */
  selfOnCard: number;
  /** 用個人卡刷的自己付（ledger id → 對到的個人卡那筆） */
  onCard: Map<number, PersonalSpend>;
  shared: number;
  total: number;
  /** 公帳當月兩人總支出（含自己付），對照用 */
  sharedExpenses: number;
  hasPersonal: boolean;
  /** 逐筆明細：個人卡消費、掏進公帳（入金＋自己付），依日期新到舊 */
  cardRows: PersonalSpend[];
  sharedRows: LedgerEntry[];
}

const PERSONAL_CARD_LABEL: Record<PersonalSpend['card'], string> = { cathay: '國泰', fubon: '富邦' };

const dayNo = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000);

/**
 * 自己付的公帳支出如果是用個人卡刷的，個人卡那邊也有一筆，流出會算兩次。
 * 沒有欄位記錄刷哪張卡，所以用「金額相同、日期差一天以內」配對，每筆個人卡最多配一筆
 */
function matchSelfOnCard(selfRows: LedgerEntry[], personal: PersonalSpend[]): Map<number, PersonalSpend> {
  const used = new Set<number>();
  const out = new Map<number, PersonalSpend>();
  for (const e of [...selfRows].sort((a, b) => a.spent_on.localeCompare(b.spent_on) || a.id - b.id)) {
    const day = dayNo(e.spent_on);
    const hit = personal
      .filter((p) => !used.has(p.id) && p.amount === e.amount && Math.abs(dayNo(p.spent_on) - day) <= 1)
      .sort((a, b) => Math.abs(dayNo(a.spent_on) - day) - Math.abs(dayNo(b.spent_on) - day))[0];
    if (hit) {
      used.add(hit.id);
      out.set(e.id, hit);
    }
  }
  return out;
}

/** 流出＝個人卡＋掏進公帳（入金＋自己付，扣掉用個人卡刷的），只限在單月 */
function monthOutflow(entries: LedgerEntry[], personal: PersonalSpend[], month: string): MonthOutflow {
  const cards = personal.filter((p) => p.spent_on.startsWith(month));
  const byCat = new Map<PersonalSpendCategory, number>();
  for (const p of cards) byCat.set(p.category, (byCat.get(p.category) || 0) + p.amount);
  const order = Object.keys(PERSONAL_SPEND_CATEGORY);
  const byCategory = [...byCat]
    .map(([key, amount]) => ({ key, amount }))
    .sort((a, b) => b.amount - a.amount || order.indexOf(a.key) - order.indexOf(b.key));

  const mine = entries.filter((e) => e.paid_by === PERSONAL_OWNER && e.spent_on.startsWith(month));
  const deposit = sum(mine.filter((e) => e.kind === 'deposit'));
  const selfRows = mine.filter(isSelfPaid);
  const onCard = matchSelfOnCard(selfRows, personal);
  const self = sum(selfRows.filter((e) => !onCard.has(e.id)));
  const personalTotal = cards.reduce((s, p) => s + p.amount, 0);
  return {
    personal: personalTotal,
    byCategory,
    deposit,
    self,
    selfOnCard: sum(selfRows.filter((e) => onCard.has(e.id))),
    onCard,
    shared: deposit + self,
    total: personalTotal + deposit + self,
    sharedExpenses: sum(expensesIn(entries, month)),
    hasPersonal: cards.length > 0,
    cardRows: [...cards].sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.auth_time.localeCompare(a.auth_time)),
    sharedRows: mine
      .filter((e) => e.kind === 'deposit' || isSelfPaid(e))
      .sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.id - a.id),
  };
}

/** 個人卡依分類分組、組內新到舊；掏進公帳另列一組 */
function outflowDetailHTML(o: MonthOutflow): string {
  const count = o.cardRows.length + o.sharedRows.length;
  if (!count) return '';
  const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
  const row = (when: string, what: string, amount: number, uncounted = false) => `
    <li class="adv-ledger-outflow__row${uncounted ? ' is-uncounted' : ''}">
      <span class="adv-ledger-outflow__when">${when}</span>
      <span class="adv-ledger-outflow__what">${what}</span>
      <span class="adv-ledger-outflow__amt">${money(amount)}</span>
    </li>`;
  const cardIsSelf = new Set([...o.onCard.values()].map((p) => p.id));
  const groups = o.byCategory.map((c) => {
    const cfg = PERSONAL_SPEND_CATEGORY[c.key] || PERSONAL_SPEND_CATEGORY.other;
    const rows = o.cardRows.filter((p) => p.category === c.key).map((p) =>
      row(
        `${md(p.spent_on)} ${esc(p.auth_time)}`,
        `${esc(p.merchant)}<small>${PERSONAL_CARD_LABEL[p.card] || esc(p.card)}${cardIsSelf.has(p.id) ? '・公帳自己付' : ''}</small>`,
        p.amount,
      ),
    ).join('');
    return `<div class="adv-ledger-outflow__group">${cfg.emoji} ${cfg.label}・${money(c.amount)}</div><ul class="adv-ledger-outflow__list">${rows}</ul>`;
  });
  if (o.sharedRows.length) {
    const rows = o.sharedRows.map((e) => {
      const what = e.kind === 'deposit'
        ? `入金${e.note ? `・${esc(e.note)}` : ''}`
        : `${ledgerCategory(e.category).emoji} ${esc(e.note || ledgerCategory(e.category).label)}<small>${
          o.onCard.has(e.id) ? '自己付・個人卡刷的，已算在個人卡' : '自己付'
        }</small>`;
      return row(md(e.spent_on), what, e.amount, o.onCard.has(e.id));
    }).join('');
    groups.push(`<div class="adv-ledger-outflow__group">💰 掏進公帳・${money(o.shared)}</div><ul class="adv-ledger-outflow__list">${rows}</ul>`);
  }
  return `
    <details class="adv-ledger-done adv-ledger-outflow__detail">
      <summary>📋 逐筆明細（${count} 筆）</summary>
      ${groups.join('')}
    </details>`;
}

/** personal 為 null＝個人卡讀取失敗：有公帳流出時仍顯示，並標示個人卡沒讀到；兩邊都沒有就不顯示 */
function outflowBoxHTML(entries: LedgerEntry[], personal: PersonalSpend[] | null, month: string): string {
  const o = monthOutflow(entries, personal || [], month);
  if (!o.hasPersonal && !o.shared) return '';
  const maxCat = Math.max(1, ...o.byCategory.map((c) => c.amount));
  const bars = o.byCategory.map((c) => {
    const cfg = PERSONAL_SPEND_CATEGORY[c.key] || PERSONAL_SPEND_CATEGORY.other;
    const share = o.personal > 0 ? Math.round((c.amount / o.personal) * 100) : 0;
    return `
      <div class="adv-ledger-bar" style="--cat-color:${cfg.color}">
        <span class="adv-ledger-bar__label">${cfg.emoji} ${cfg.label}</span>
        <span class="adv-ledger-bar__track"><span class="adv-ledger-bar__fill" style="width:${Math.max(0, (c.amount / maxCat) * 100)}%"></span></span>
        <span class="adv-ledger-bar__amt">${money(c.amount)}<small>${c.amount < 0 ? '刷退' : `${share}%`}</small></span>
      </div>`;
  }).join('');
  const sharedDetail = o.shared
    ? `（入金 ${money(o.deposit)}${o.self ? `＋自己付 ${money(o.self)}` : ''}）`
    : '';
  return `
    <section class="adv-ledger-box adv-ledger-outflow">
      <h4 class="adv-ledger-box__title">💳 ${esc(PERSONAL_OWNER)}這個月流出多少</h4>
      <p class="adv-ledger-big">${money(o.total)}</p>
      <p class="adv-ledger-sub">個人卡 <b>${money(o.personal)}</b>＋掏進公帳 <b>${money(o.shared)}</b>${sharedDetail}</p>
      ${o.selfOnCard ? `<p class="adv-ledger-sub">自己付另有 ${money(o.selfOnCard)} 是用個人卡刷的，只算在個人卡</p>` : ''}
      ${personal === null ? '<p class="adv-ledger-sub">⚠️ 個人卡消費沒讀到，上面只算了公帳的部分</p>' : ''}
      ${bars ? `<div class="adv-ledger-bars">${bars}</div>` : ''}
      <p class="adv-ledger-sub">公帳這個月兩人共花 ${money(o.sharedExpenses)}</p>
      ${outflowDetailHTML(o)}
    </section>`;
}

// ───────────────────────── 🏦 阿康的錢（銀行對帳單） ─────────────────────────

interface NetWorth {
  total: number;
  deposit: number;
  securities: number;
  loan: number;
  /** 這個月沒有對帳單、沿用較早餘額的機構與月份（例如 玉山 7 月） */
  carried: { name: string; month: number }[];
}

/** 每個帳戶取月底以前最近一筆餘額；完全沒有餘額就回 null */
function netWorthAt(balances: BankBalance[], month: string): NetWorth | null {
  const end = `${month}-31`;
  const latest = new Map<string, BankBalance>();
  for (const b of balances) {
    if (b.as_of > end) continue;
    const key = `${b.institution}|${b.account}`;
    const cur = latest.get(key);
    if (!cur || b.as_of > cur.as_of) latest.set(key, b);
  }
  if (!latest.size) return null;
  const nw: NetWorth = { total: 0, deposit: 0, securities: 0, loan: 0, carried: [] };
  const carried = new Map<string, number>();
  for (const b of latest.values()) {
    nw[b.kind] += b.balance;
    if (!b.as_of.startsWith(month)) {
      const name = BANK_INSTITUTION[b.institution] || b.institution;
      carried.set(name, Math.min(carried.get(name) ?? 12, Number(b.as_of.slice(5, 7))));
    }
  }
  nw.total = nw.deposit + nw.securities - nw.loan;
  nw.carried = [...carried].map(([name, m]) => ({ name, month: m }));
  return nw;
}

/** 依 kind 加總（金額取絕對值），大到小 */
function bankKindTotals(rows: BankTx[]): { kind: BankTxKind; amount: number }[] {
  const by = new Map<BankTxKind, number>();
  for (const t of rows) by.set(t.kind, (by.get(t.kind) || 0) + Math.abs(t.amount));
  return [...by].map(([kind, amount]) => ({ kind, amount })).sort((a, b) => b.amount - a.amount);
}

/** 近 12 個月（從第一筆餘額那個月起）月底淨值折線；少於 2 個月不畫 */
function netWorthChartHTML(balances: BankBalance[], month: string): string {
  const first = balances.reduce((m, b) => (b.as_of.slice(0, 7) < m ? b.as_of.slice(0, 7) : m), month);
  const months: string[] = [];
  for (let m = month, i = 0; i < 12 && m >= first; m = shiftMonth(m, -1), i++) months.unshift(m);
  const values = months.map((m) => netWorthAt(balances, m)?.total ?? 0);
  if (months.length < 2) return '';
  const min = Math.min(0, ...values);
  const max = Math.max(1, ...values);
  const plotH = CHART_H - CHART_TOP - CHART_BOTTOM;
  const y = (v: number) => CHART_TOP + ((max - v) / (max - min || 1)) * plotH;
  const slot = CHART_W / months.length;
  const x = (i: number) => slot * i + slot / 2;
  const last = months.length - 1;
  return `
    <svg class="adv-trend" viewBox="0 0 ${CHART_W} ${CHART_H}" role="img" aria-label="近 ${months.length} 個月月底淨值折線圖">
      ${min < 0 ? `<line class="adv-trend__target" x1="0" x2="${CHART_W}" y1="${y(0)}" y2="${y(0)}" />` : ''}
      <polyline class="adv-trend__line" points="${values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}" />
      ${months.map((m, i) => `
        <g class="adv-trend__col ${m === month ? 'is-current' : ''}" data-ledger-goto="${m}">
          <title>${monthLabel(m)}月底淨值：${money(values[i])}</title>
          <rect class="adv-trend__hit" x="${slot * i}" y="0" width="${slot}" height="${CHART_H}" />
          <circle class="adv-trend__dot" cx="${x(i)}" cy="${y(values[i])}" r="${m === month ? 5 : 3.5}" />
          ${i === last || m === month ? `<text x="${x(i) - 7}" y="${y(values[i]) - 7}" text-anchor="end">${moneyShort(values[i])}</text>` : ''}
          <text class="adv-trend__month" x="${x(i)}" y="${CHART_H - 4}" text-anchor="middle">${Number(m.slice(5))}月</text>
        </g>`).join('')}
    </svg>`;
}

/** bank 為 null＝讀取失敗；這個月沒有交易也算不出淨值就不顯示 */
function bankBoxHTML(bank: BankData | null, month: string): string {
  const title = `<h4 class="adv-ledger-box__title">🏦 ${esc(PERSONAL_OWNER)}的錢</h4>`;
  if (!bank) {
    return `<section class="adv-ledger-box adv-ledger-money">${title}<p class="adv-ledger-sub">⚠️ 銀行資料沒讀到，其他回顧照常</p></section>`;
  }
  const txs = bank.tx.filter((t) => t.tx_date.startsWith(month));
  const nw = netWorthAt(bank.balances, month);
  if (!txs.length && !nw) return '';

  const income = txs.filter((t) => t.flow === 'income');
  const expense = txs.filter((t) => t.flow === 'expense');
  const unknown = txs.filter((t) => t.flow === 'unknown').sort((a, b) => a.tx_date.localeCompare(b.tx_date) || a.id - b.id);
  const total = (rows: BankTx[]) => Math.abs(rows.reduce((s, t) => s + t.amount, 0));
  const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
  const kindList = (rows: BankTx[]) => `<ul class="adv-ledger-top">${bankKindTotals(rows)
    .map((k) => `<li><span>${BANK_TX_KIND[k.kind].emoji} ${BANK_TX_KIND[k.kind].label}</span><b>${money(k.amount)}</b></li>`)
    .join('')}</ul>`;

  const prev = netWorthAt(bank.balances, shiftMonth(month, -1));
  const diff = nw && prev ? nw.total - prev.total : null;
  const nwHTML = nw
    ? `
      <p class="adv-ledger-sub">月底淨值</p>
      <p class="adv-ledger-big">${money(nw.total)}</p>
      <p class="adv-ledger-sub">${diff === null ? '上個月沒有資料可比' : `比上個月 <b>${diff >= 0 ? '+' : '−'}${money(Math.abs(diff))}</b>`}</p>
      <p class="adv-ledger-sub">存款 ${money(nw.deposit)}${nw.securities ? `＋證券 ${money(nw.securities)}` : ''}${nw.loan ? `−貸款 ${money(nw.loan)}` : ''}</p>
      ${nw.carried.length ? `<p class="adv-ledger-sub">這個月沒有對帳單，沿用舊餘額：${nw.carried.map((c) => `${esc(c.name)}沿用 ${c.month} 月`).join('、')}</p>` : ''}
      ${netWorthChartHTML(bank.balances, month)}`
    : '';

  return `
    <section class="adv-ledger-box adv-ledger-money">
      ${title}
      ${txs.length ? `
        <p class="adv-ledger-sub">💰 收入 <b>${money(total(income))}</b></p>
        ${income.length ? kindList(income) : ''}
        <p class="adv-ledger-sub">🧾 刷卡以外的支出 <b>${money(total(expense))}</b></p>
        ${expense.length ? kindList(expense) : ''}` : ''}
      ${unknown.length ? `
        <p class="adv-ledger-sub">❓ 待確認 ${unknown.length} 筆（不算收入也不算支出，確認後告訴 Claude）</p>
        <ul class="adv-ledger-top">${unknown.map((t) => `<li><span>${md(t.tx_date)} ${esc(BANK_INSTITUTION[t.institution] || t.institution)} ${esc(t.summary.replace(/\s|\u3000/g, ''))}${t.memo ? `・${esc(t.memo)}` : ''}</span><b>${money(t.amount)}</b></li>`).join('')}</ul>` : ''}
      ${nwHTML}
      <p class="adv-ledger-sub">不含 ${BANK_NOT_INCLUDED.join('、')}；自己帳戶互轉、繳卡費不算收支</p>
      <p class="adv-ledger-sub">${BANK_ESTIMATED.join('、')}沒有對帳單時是估算</p>
    </section>`;
}

/** 原幣金額：¥3,200、US$12.5 */
function origText(e: Pick<LedgerEntry, 'orig_amount' | 'orig_currency'>): string {
  if (e.orig_amount == null || !e.orig_currency) return '';
  const n = Number(e.orig_amount);
  const sym = LEDGER_CURRENCY[e.orig_currency]?.symbol || `${e.orig_currency} `;
  return `${n < 0 ? '−' : ''}${sym}${Math.abs(n).toLocaleString('zh-TW', { maximumFractionDigits: 2 })}`;
}

// ───────────────────────── 餘額核對點 ─────────────────────────

/**
 * 銀行帳戶實際上應該有的錢 − 帳上算的。
 * 帳上餘額＝銀行＋信用卡未繳（負債）合計，自己付不算在裡面，所以實際＝銀行 − 卡費未繳。
 * own_pending 是舊核對點存的「先墊待還」，新的一律 0
 */
function checkpointDiff(b: Pick<LedgerBalance, 'bank' | 'card_owed' | 'own_pending'>, book: number): number {
  return b.bank - b.card_owed - b.own_pending - book;
}

/** 最近一次「現在仍對得上」的核對日；改這天以前的帳會讓那次對好的餘額跑掉 */
function lastMatchedCheckpoint(entries: LedgerEntry[], balances: LedgerBalance[]): string | null {
  const ok = balances.find((b) => checkpointDiff(b, balanceThrough(entries, b.checked_on)) === 0);
  return ok?.checked_on || null;
}

function diffText(diff: number): string {
  if (!diff) return '✅ 對得上';
  return diff > 0 ? `實際多 ${money(diff)}（可能漏記入金或退款）` : `實際少 ${money(-diff)}（可能漏記支出）`;
}

const isBig = (e: LedgerEntry) => e.kind === 'expense' && e.amount >= LEDGER_BIG_EXPENSE;

function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/** 圖表上的短金額：1.2萬、8,500 */
function moneyShort(n: number): string {
  const a = Math.abs(n);
  const s = a >= 10000 ? `${(a / 10000).toFixed(a >= 100000 ? 0 : 1).replace(/\.0$/, '')}萬` : a.toLocaleString('zh-TW');
  return `${n < 0 ? '−' : ''}${s}`;
}

function categoryOf(e: LedgerEntry) {
  return e.category ? ledgerCategory(e.category) : null;
}

function entryIcon(e: LedgerEntry): string {
  if (e.kind === 'deposit') return '💰';
  if (e.kind === 'adjust') return '⚖️';
  return categoryOf(e)?.emoji || '📦';
}

function entryTitle(e: LedgerEntry): string {
  if (e.note) return e.note;
  if (e.kind === 'deposit') return `${e.paid_by || ''} 入金`;
  if (e.kind === 'adjust') return '對帳調整';
  return categoryOf(e)?.label || '支出';
}

/** 流水與回顧顯示的金額：依對公帳餘額的影響標正負（支出 −、退款與入金 +） */
function entryAmount(e: LedgerEntry): string {
  const v = signed(e);
  return `${v > 0 ? '+' : ''}${money(v)}`;
}

// ───────────────────────── 分頁本體 ─────────────────────────

export function renderLedger(
  entries: LedgerEntry[],
  places: PlaceEntry[],
  trips: Trip[],
  balances: LedgerBalance[],
  /** 阿康個人卡消費；null＝讀取失敗 */
  personal: PersonalSpend[] | null,
  /** 銀行對帳單整理的交易與餘額；null＝讀取失敗 */
  bank: BankData | null,
  state: LedgerState,
  handlers: LedgerHandlers
) {
  const mount = document.getElementById('adv-section-ledger');
  if (!mount) return;

  const { month, view } = state;
  const placeById = new Map(places.map((p) => [p.id, p]));
  const tripBySlug = new Map(trips.map((t) => [t.slug, t]));
  const monthEntries = entries.filter((e) => e.spent_on.startsWith(month));
  const unchecked = entries.filter((e) => e.kind === 'expense' && e.method === 'card' && !e.checked);
  const isFuture = month > currentMonth();

  const viewChip = (v: LedgerView, emoji: string, label: string, count?: number) =>
    `<button type="button" class="adv-ledger-view ${view === v ? 'is-active' : ''}" data-ledger-view="${v}" aria-pressed="${view === v}">
      <span class="adv-ledger-view__emoji" aria-hidden="true">${emoji}</span>${label}${
      count ? `<span class="adv-ledger-view__count" aria-label="${count} 筆待核對">${count}</span>` : ''
    }</button>`;

  // 搜尋時改列所有月份的結果，打字時只重畫 [data-ledger-results]，輸入框不會失去焦點
  const listBody = () => searchQuery.trim()
    ? searchHTML(entries, searchQuery, placeById, tripBySlug)
    : (month === currentMonth() ? drinkStripHTML(entries) : '')
      + (isFuture ? '' : budgetRemindHTML(entries, month)) + listHTML(monthEntries, placeById, tripBySlug);

  const body = view === 'check'
    ? checkHTML(unchecked, monthEntries.filter((e) => e.kind === 'expense' && e.method === 'card' && e.checked), entries)
      + bankHTML(entries, balances)
    : view === 'review'
      ? reviewHTML(entries, personal, bank, month, placeById, tripBySlug)
      : view === 'calendar'
        ? calendarHTML(monthEntries, month, places, placeById, tripBySlug)
        : picking && monthEntries.length
        ? pickHTML(monthEntries)
        : `${searchBoxHTML()}<div data-ledger-results>${listBody()}</div>`;

  mount.innerHTML = `
    <div class="adv-ledger-views" role="group" aria-label="切換公帳畫面">
      ${viewChip('list', '📒', '流水')}
      ${viewChip('calendar', '📅', '月曆')}
      ${viewChip('check', '✅', '核對', unchecked.length)}
      ${viewChip('review', '📊', '回顧')}
    </div>
    <div class="adv-ledger-month">
      <button type="button" class="adv-ledger-month__nav" data-ledger-month="-1" aria-label="上個月">‹</button>
      <span class="adv-ledger-month__label">${monthLabel(month)}</span>
      <button type="button" class="adv-ledger-month__nav" data-ledger-month="1" aria-label="下個月">›</button>
      ${month !== currentMonth() ? '<button type="button" class="adv-card-btn adv-ledger-month__today" data-ledger-month="0">回本月</button>' : ''}
    </div>
    <div class="adv-ach-stats adv-ledger-stats">
      <div class="adv-ach-stat"><b>${money(sum(expensesIn(entries, month)))}</b><span>本月花費</span></div>
      <div class="adv-ach-stat"><b>${money(sum(monthEntries.filter((e) => e.kind === 'deposit')))}</b><span>本月入金</span></div>
      <div class="adv-ach-stat"><b>${money(balanceAt(entries, month))}</b><span>公帳餘額</span></div>
    </div>
    ${body}
  `;
  packReview(mount);

  const byId = new Map(entries.map((e) => [e.id, e]));

  mount.onclick = (ev) => {
    const target = ev.target as HTMLElement;

    const monthBtn = target.closest<HTMLElement>('[data-ledger-month]');
    if (monthBtn) {
      const delta = Number(monthBtn.dataset.ledgerMonth);
      picking = false;
      handlers.onStateChange({ view, month: delta ? shiftMonth(month, delta) : currentMonth() });
      return;
    }

    const viewBtn = target.closest<HTMLElement>('[data-ledger-view]');
    if (viewBtn) {
      picking = false;
      handlers.onStateChange({ month, view: viewBtn.dataset.ledgerView as LedgerView });
      return;
    }

    const pickBtn = target.closest<HTMLElement>('[data-ledger-pick]');
    if (pickBtn) {
      picking = pickBtn.dataset.ledgerPick === 'on';
      handlers.onStateChange({ month, view });
      return;
    }

    // 點的當下 details 還沒切換，open 是切換前的狀態；不擋預設行為，讓瀏覽器自己展開／收合
    const fold = target.closest<HTMLElement>('[data-ledger-fold]');
    if (fold) {
      const date = fold.dataset.ledgerFold || '';
      if ((fold.parentElement as HTMLDetailsElement).open) unfoldedDays.delete(date);
      else unfoldedDays.add(date);
      return;
    }

    const dayBtn = target.closest<HTMLElement>('[data-ledger-day]');
    if (dayBtn) {
      calendarDay = dayBtn.dataset.ledgerDay || null;
      handlers.onStateChange({ month, view });
      return;
    }

    const addDayBtn = target.closest<HTMLElement>('[data-ledger-add-day]');
    if (addDayBtn) {
      handlers.onAdd({ spent_on: addDayBtn.dataset.ledgerAddDay });
      return;
    }

    const row = target.closest<HTMLElement>('[data-ledger-id]');
    if (row) {
      const entry = byId.get(Number(row.dataset.ledgerId));
      if (entry) handlers.onEdit(entry);
      return;
    }

    const checkBtn = target.closest<HTMLElement>('[data-ledger-check]');
    if (checkBtn) {
      const list = checkBtn.closest('.adv-ledger-checklist');
      const ids = [...(list?.querySelectorAll<HTMLInputElement>('input[value]:checked') || [])].map((i) => Number(i.value));
      if (!ids.length) return;
      if (checkBtn.dataset.ledgerCheck === 'delete') {
        handlers.onDeleteMany(ids);
      } else {
        handlers.onSetChecked(ids, checkBtn.dataset.ledgerCheck === 'on');
      }
      return;
    }

    // 趨勢圖點某個月就跳到那個月的回顧
    const gotoBtn = target.closest<Element>('[data-ledger-goto]');
    if (gotoBtn) {
      const to = gotoBtn.getAttribute('data-ledger-goto');
      if (to && to !== month) handlers.onStateChange({ view, month: to });
      return;
    }

    // 換趨勢圖的分類只重畫那一塊，不動整頁
    const trendBtn = target.closest<HTMLElement>('[data-ledger-trend-cat]');
    if (trendBtn) {
      trendCat = trendBtn.dataset.ledgerTrendCat || '';
      const box = mount.querySelector('[data-ledger-trend]');
      if (box) box.outerHTML = trendBoxHTML(entries, month, forecastMonth(entries, month));
      return;
    }

    const csvBtn = target.closest<HTMLElement>('[data-ledger-csv]');
    if (csvBtn) {
      const all = csvBtn.dataset.ledgerCsv === 'all';
      downloadCSV(all ? entries : monthEntries, all ? `公帳-全部-${localDate().replace(/-/g, '')}.csv` : `公帳-${month}.csv`, placeById, tripBySlug);
      return;
    }

    if (target.closest('[data-ledger-history]')) {
      handlers.onOpenHistory();
      return;
    }

    if (target.closest('[data-ledger-pdf]')) {
      printReview(mount, month);
      return;
    }

    const bank = readBankForm(mount, entries);
    if (target.closest('[data-bank-save]') && bank) {
      handlers.onSaveBalance({ checked_on: bank.date, bank: bank.bank, card_owed: bank.card, note: null });
      return;
    }
    if (target.closest('[data-bank-adjust]') && bank?.diff) {
      handlers.onAdd({ kind: 'adjust', amount: bank.diff, spent_on: bank.date, note: '對銀行餘額的差額' });
      return;
    }
    const bankDel = target.closest<HTMLElement>('[data-bank-del]');
    if (bankDel) {
      handlers.onDeleteBalance(Number(bankDel.dataset.bankDel));
      return;
    }

    if (target.closest('[data-ledger-copy]')) copyReview(entries, month, placeById, tripBySlug);
  };

  // 對銀行餘額：邊填邊算差額
  mount.oninput = (ev) => {
    const search = (ev.target as HTMLElement).closest<HTMLInputElement>('[data-ledger-search]');
    if (search) {
      searchQuery = search.value;
      const results = mount.querySelector('[data-ledger-results]');
      if (results) results.innerHTML = listBody();
      return;
    }
    if (!(ev.target as HTMLElement).closest('[data-ledger-bank]')) return;
    const bank = readBankForm(mount, entries);
    const result = mount.querySelector<HTMLElement>('[data-bank-result]');
    if (result) result.innerHTML = bank ? bankResultHTML(bank) : '填好銀行餘額就會算差額';
    mount.querySelector<HTMLButtonElement>('[data-bank-save]')?.toggleAttribute('disabled', !bank);
    const adjustBtn = mount.querySelector<HTMLButtonElement>('[data-bank-adjust]');
    if (adjustBtn) adjustBtn.hidden = !bank?.diff;
  };

  // 核對清單：勾選時更新「已選 N 筆、合計」，方便跟帳單上的金額比
  mount.onchange = (ev) => {
    const box = ev.target as HTMLInputElement;
    const list = box.closest('.adv-ledger-checklist');
    if (!list) return;
    if (box.dataset.ledgerAll !== undefined) {
      list.querySelectorAll<HTMLInputElement>('input[value]').forEach((i) => (i.checked = box.checked));
    }
    const picked = [...list.querySelectorAll<HTMLInputElement>('input[value]:checked')].map((i) => byId.get(Number(i.value)));
    const total = picked.reduce((s, e) => s + (e?.amount || 0), 0);
    const status = list.querySelector<HTMLElement>('.adv-ledger-checklist__status');
    if (status) status.textContent = picked.length ? `已選 ${picked.length} 筆，合計 ${money(total)}` : status.dataset.hint || '';
    list.querySelector<HTMLButtonElement>('[data-ledger-check]')?.toggleAttribute('disabled', !picked.length);
  };
}

function metaParts(e: LedgerEntry, placeById: Map<number, PlaceEntry>, tripBySlug: Map<string, Trip>): string[] {
  const parts: string[] = [];
  if (e.kind === 'expense') {
    if (e.orig_currency) parts.push(`🌏 ${origText(e)}`);
    if (e.note) parts.push(esc(categoryOf(e)?.label));
    if (e.paid_by) parts.push(`${esc(e.paid_by)}${e.method === 'card' ? '刷卡' : e.method === 'own' ? '自己付' : '轉帳'}`);
  }
  const place = e.place_id != null ? placeById.get(e.place_id) : undefined;
  if (place) parts.push(`📍 ${esc(place.name)}`);
  const trip = e.trip_slug ? tripBySlug.get(e.trip_slug) : undefined;
  if (trip) parts.push(`✈️ ${esc(trip.title)}`);
  if (LEDGER_SHOW_SPECIAL && e.is_special) parts.push('✨ 特別的日子');
  if (e.is_drink) parts.push('🧋 寶寶的飲料');
  if (isBig(e)) parts.push('🔺 大額');
  if (e.kind === 'expense' && e.checked) parts.push(e.method === 'own' ? '✓ 已轉回' : '✓ 已核對');
  return parts;
}

function rowHTML(e: LedgerEntry, placeById: Map<number, PlaceEntry>, tripBySlug: Map<string, Trip>): string {
  const meta = metaParts(e, placeById, tripBySlug);
  const income = e.kind !== 'expense' ? e.amount > 0 : e.amount < 0;
  return `
    <button type="button" class="adv-ledger-row ${isBig(e) ? 'adv-ledger-row--big' : ''}" data-ledger-id="${e.id}" style="--cat-color:${categoryOf(e)?.color || 'var(--adv-yellow)'}">
      <span class="adv-ledger-row__icon" aria-hidden="true">${entryIcon(e)}</span>
      <span class="adv-ledger-row__main">
        <span class="adv-ledger-row__title">${esc(entryTitle(e))}</span>
        ${meta.length ? `<span class="adv-ledger-row__meta">${meta.join(' · ')}</span>` : ''}
      </span>
      <span class="adv-ledger-row__amt ${income ? 'adv-ledger-row__amt--in' : ''}">${entryAmount(e)}</span>
    </button>
  `;
}

const HISTORY_LINK = '<button type="button" class="adv-ledger-link" data-ledger-history>🕘 改帳紀錄（誰改了什麼、復原刪掉的帳）</button>';

/** 流水的「選幾筆刪除」模式；換月份、換畫面、刪完都會關掉 */
let picking = false;

export function endLedgerPick() {
  picking = false;
}

function pickHTML(monthEntries: LedgerEntry[]): string {
  const sorted = [...monthEntries].sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.id - a.id);
  return `
    <div class="adv-ledger-pickhead">
      <span>勾選要刪除的帳，刪掉的可從改帳紀錄復原</span>
      <button type="button" class="adv-card-btn" data-ledger-pick="off">取消</button>
    </div>
    ${checklistHTML(sorted, 'delete', '🗑️ 刪除', '勾選要刪除的幾筆')}
  `;
}

/** 流水預設展開最近幾個有記帳的日子，較早的收合成一行（日期、筆數、小計） */
const LIST_OPEN_DAYS = 7;

/** 手動點開的較早日子（日期）與「其餘 N 筆」（`more:日期`）；改完帳重畫時保持展開 */
const unfoldedDays = new Set<string>();

/** 一天的帳超過這麼多筆，先列分類小計與金額最大的幾筆，其餘收起來 */
const BUSY_DAY_ROWS = 6;

/** 一天的帳：筆數多（旅行日）先看錢花在哪，分類小計＋金額最大的幾筆，其餘收在「其餘 N 筆」 */
function dayRowsHTML(date: string, list: LedgerEntry[], placeById: Map<number, PlaceEntry>, tripBySlug: Map<string, Trip>): string {
  const row = (e: LedgerEntry) => rowHTML(e, placeById, tripBySlug);
  // 只藏一兩筆反而多點一次，至少能收起 3 筆才摘要
  if (list.length < BUSY_DAY_ROWS + 3) return list.map(row).join('');

  const byCat = new Map<string, number>();
  list.filter((e) => e.kind === 'expense').forEach((e) => byCat.set(e.category || '', (byCat.get(e.category || '') || 0) + e.amount));
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([key, amt]) => {
    const c = key ? ledgerCategory(key) : null;
    return `<span>${c?.emoji || '📦'} ${esc(c?.label || '其他')} ${money(amt)}</span>`;
  }).join('');
  const sorted = [...list].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount) || b.id - a.id);
  const key = `more:${date}`;
  return `
    ${cats ? `<p class="adv-ledger-busy__cats">${cats}</p>` : ''}
    ${sorted.slice(0, BUSY_DAY_ROWS).map(row).join('')}
    <details class="adv-ledger-busy__more" ${unfoldedDays.has(key) ? 'open' : ''}>
      <summary data-ledger-fold="${key}">其餘 ${list.length - BUSY_DAY_ROWS} 筆</summary>
      ${sorted.slice(BUSY_DAY_ROWS).map(row).join('')}
    </details>
  `;
}

/**
 * 依日期新到舊分天列出，每天標支出小計。
 * 本月流水（folding）只展開最新幾天、筆數多的日子改列分類小計；搜尋結果全部照列，免得要找的那筆被收起來
 */
function daysHTML(
  entries: LedgerEntry[],
  placeById: Map<number, PlaceEntry>,
  tripBySlug: Map<string, Trip>,
  opts: { withYear?: boolean; folding?: boolean } = {}
): string {
  const { withYear = false, folding = false } = opts;
  const days = new Map<string, LedgerEntry[]>();
  [...entries]
    .sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.id - a.id)
    .forEach((e) => days.set(e.spent_on, [...(days.get(e.spent_on) || []), e]));

  return [...days.entries()].map(([date, list], i) => {
    const spent = sum(list.filter((e) => e.kind === 'expense'));
    const rows = folding
      ? dayRowsHTML(date, list, placeById, tripBySlug)
      : list.map((e) => rowHTML(e, placeById, tripBySlug)).join('');
    if (folding && i >= LIST_OPEN_DAYS) {
      return `
        <details class="adv-ledger-day adv-ledger-day--folded" ${unfoldedDays.has(date) ? 'open' : ''}>
          <summary class="adv-ledger-day__head" data-ledger-fold="${date}"><span>${dayLabel(date, withYear)}・${list.length} 筆</span>${spent ? `<span>小計 ${money(spent)}</span>` : ''}</summary>
          ${rows}
        </details>
      `;
    }
    return `
      <div class="adv-ledger-day">
        <div class="adv-ledger-day__head"><span>${dayLabel(date, withYear)}</span>${spent ? `<span>小計 ${money(spent)}</span>` : ''}</div>
        ${rows}
      </div>
    `;
  }).join('');
}

function listHTML(monthEntries: LedgerEntry[], placeById: Map<number, PlaceEntry>, tripBySlug: Map<string, Trip>): string {
  if (!monthEntries.length) return `<p class="adv-empty">這個月還沒有記帳，按「＋ 記一筆」開始</p>${HISTORY_LINK}`;
  return daysHTML(monthEntries, placeById, tripBySlug, { folding: true })
    + '<button type="button" class="adv-ledger-link" data-ledger-pick="on">☑️ 一次選幾筆刪除</button>' + HISTORY_LINK;
}

// ───────────────────────── 月曆 ─────────────────────────

/** 月曆上點開的那天；不在目前月份就改看今天（本月）或不展開 */
let calendarDay: string | null = null;

/** 那天去了哪：行程定在那天的地點，加上那天記帳連到的地點 */
function placesOn(date: string, places: PlaceEntry[], dayEntries: LedgerEntry[], placeById: Map<number, PlaceEntry>): PlaceEntry[] {
  const found = new Map<number, PlaceEntry>();
  places.filter((p) => p.visit_date?.slice(0, 10) === date).forEach((p) => found.set(p.id, p));
  dayEntries.forEach((e) => {
    const p = e.place_id != null ? placeById.get(e.place_id) : undefined;
    if (p) found.set(p.id, p);
  });
  return [...found.values()];
}

function calendarHTML(
  monthEntries: LedgerEntry[],
  month: string,
  places: PlaceEntry[],
  placeById: Map<number, PlaceEntry>,
  tripBySlug: Map<string, Trip>
): string {
  const today = localDate();
  const day = calendarDay?.startsWith(month) ? calendarDay : today.startsWith(month) ? today : null;
  const [y, m] = month.split('-').map(Number);
  const lead = new Date(y, m - 1, 1).getDay();
  const days = daysInMonth(month);

  const byDay = new Map<string, LedgerEntry[]>();
  monthEntries.forEach((e) => byDay.set(e.spent_on, [...(byDay.get(e.spent_on) || []), e]));
  const spentOn = (date: string) => sum((byDay.get(date) || []).filter((e) => e.kind === 'expense'));
  const dates = Array.from({ length: days }, (_, i) => `${month}-${pad(i + 1)}`);
  const spentDays = dates.filter((d) => spentOn(d) > 0).length;
  const total = sum(monthEntries.filter((e) => e.kind === 'expense'));
  // 色條以「有花錢的日子平均 × 2」為滿格：用最多那天當基準的話，一晚住宿就把其他天全壓成最短
  const full = spentDays ? (total / spentDays) * 2 : 0;

  const cells = dates.map((date, i) => {
    const list = byDay.get(date) || [];
    const spent = spentOn(date);
    const went = placesOn(date, places, list, placeById).length;
    const trip = list.some((e) => e.trip_slug);
    const cls = ['adv-ledger-cal__cell', date === day ? 'is-active' : '', date === today ? 'is-today' : ''].filter(Boolean).join(' ');
    return `
      <button type="button" class="${cls}" data-ledger-day="${date}" aria-pressed="${date === day}" aria-label="${dayLabel(date)}${spent ? ` 花 ${money(spent)}` : ''}${went ? `，去了 ${went} 個地方` : ''}">
        <span class="adv-ledger-cal__num">${i + 1}</span>
        <span class="adv-ledger-cal__amt">${spent ? moneyShort(spent) : ''}</span>
        <span class="adv-ledger-cal__mark" aria-hidden="true">${trip ? '✈️' : ''}${went ? '📍' : ''}</span>
        ${spent > 0 && full > 0 ? `<span class="adv-ledger-cal__bar" style="--heat:${Math.min(1, Math.max(0.15, spent / full)).toFixed(2)}" aria-hidden="true"></span>` : ''}
      </button>
    `;
  }).join('');

  return `
    <div class="adv-ledger-cal">
      <div class="adv-ledger-cal__main">
      <div class="adv-ledger-cal__grid">
        ${[...WEEKDAY].map((w) => `<span class="adv-ledger-cal__wd">${w}</span>`).join('')}
        ${'<span></span>'.repeat(lead)}
        ${cells}
      </div>
      <p class="adv-ledger-cal__legend">
        ${spentDays ? `${spentDays} 天有花錢，平均一天 ${money(Math.round(total / spentDays))}・色條滿格＝平均的兩倍以上・` : ''}📍 去了哪・✈️ 旅行中
      </p>
      </div>
      ${day ? calendarDayHTML(day, byDay.get(day) || [], places, placeById, tripBySlug) : ''}
    </div>
  `;
}

function calendarDayHTML(
  date: string,
  list: LedgerEntry[],
  places: PlaceEntry[],
  placeById: Map<number, PlaceEntry>,
  tripBySlug: Map<string, Trip>
): string {
  const went = placesOn(date, places, list, placeById);
  const spent = sum(list.filter((e) => e.kind === 'expense'));
  const rows = list.length
    ? dayRowsHTML(date, [...list].sort((a, b) => b.id - a.id), placeById, tripBySlug)
    : '<p class="adv-empty">這天沒有記帳</p>';

  return `
    <div class="adv-ledger-day adv-ledger-cal__day">
      <div class="adv-ledger-day__head"><span>${dayLabel(date)}・${list.length} 筆</span>${spent ? `<span>小計 ${money(spent)}</span>` : ''}</div>
      ${went.length ? `<p class="adv-ledger-cal__places">${went.map((p) => `<span>${p.status === 'done' ? '📍' : '🗓️'} ${esc(p.name)}</span>`).join('')}</p>` : ''}
      ${rows}
      <button type="button" class="adv-card-btn" data-ledger-add-day="${date}">＋ 記這天的帳</button>
    </div>
  `;
}

// ───────────────────────── 搜尋（所有月份） ─────────────────────────

/** 流水搜尋字；重畫時沿用，清空輸入框就回到本月流水 */
let searchQuery = '';

const SEARCH_LIMIT = 200;

function searchBoxHTML(): string {
  return `
    <div class="adv-ledger-search">
      <input type="search" class="adv-search-input" data-ledger-search value="${esc(searchQuery)}"
        placeholder="🔍 搜尋所有月份：備註、金額、地點、分類" aria-label="搜尋公帳" autocomplete="off" enterkeyhint="search" />
    </div>`;
}

/**
 * 空白分開的每個詞都要命中（AND）。數字詞另外比對金額（台幣或原幣），要完全相等：
 * 對帳單找「1,280」那筆時，不會冒出 128、12,800
 */
function matchEntry(e: LedgerEntry, terms: string[], placeById: Map<number, PlaceEntry>, tripBySlug: Map<string, Trip>): boolean {
  const place = e.place_id != null ? placeById.get(e.place_id) : undefined;
  const trip = e.trip_slug ? tripBySlug.get(e.trip_slug) : undefined;
  const hay = [
    entryTitle(e), e.note, categoryOf(e)?.label, place?.name, trip?.title, e.paid_by,
    KIND_LABEL[e.kind], e.method ? LEDGER_METHOD[e.method] : '', e.orig_currency,
  ].filter(Boolean).join(' ').toLowerCase();

  return terms.every((t) => {
    if (hay.includes(t)) return true;
    const num = t.replace(/[$,，＄]/g, '');
    if (!/^\d+(\.\d+)?$/.test(num)) return false;
    const n = Number(num);
    return Math.abs(e.amount) === n || (e.orig_amount != null && Math.abs(Number(e.orig_amount)) === n);
  });
}

function searchHTML(entries: LedgerEntry[], query: string, placeById: Map<number, PlaceEntry>, tripBySlug: Map<string, Trip>): string {
  const terms = query.trim().toLowerCase().split(/\s+/);
  const hits = entries.filter((e) => matchEntry(e, terms, placeById, tripBySlug));
  if (!hits.length) return '<p class="adv-empty">所有月份都找不到符合的帳</p>';

  const shown = [...hits].sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.id - a.id).slice(0, SEARCH_LIMIT);
  const spent = sum(hits.filter((e) => e.kind === 'expense'));
  return `
    <p class="adv-ledger-sub">找到 ${hits.length} 筆${spent ? `・支出合計 <b>${money(spent)}</b>` : ''}${
      hits.length > SEARCH_LIMIT ? `・只列最近 ${SEARCH_LIMIT} 筆，多打幾個字縮小範圍` : ''}</p>
    ${daysHTML(shown, placeById, tripBySlug, { withYear: true })}`;
}

// ───────────────────────── 預算 ─────────────────────────

interface BudgetRow {
  key: string;
  cfg: LedgerCategoryConfig;
  budget: number;
  spent: number;
}

function budgetRows(entries: LedgerEntry[], month: string): BudgetRow[] {
  const cur = expensesIn(entries, month);
  return Object.entries(LEDGER_CATEGORY)
    .filter(([, cfg]) => cfg.budget)
    .map(([key, cfg]) => ({ key, cfg, budget: cfg.budget as number, spent: sum(cur.filter((e) => e.category === key)) }));
}

/** 每月總預算那一條：所有支出合計 */
function totalBudgetRow(entries: LedgerEntry[], month: string): { budget: number; spent: number } | null {
  return LEDGER_MONTHLY_BUDGET ? { budget: LEDGER_MONTHLY_BUDGET, spent: sum(expensesIn(entries, month)) } : null;
}

const budgetUsedText = (spent: number, budget: number) =>
  spent > budget ? `超過預算 ${money(spent - budget)}` : `已用 ${Math.round((spent / budget) * 100)}%`;

/** 流水頂端只提醒用到 90% 以上的總預算與分類 */
function budgetRemindHTML(entries: LedgerEntry[], month: string): string {
  const total = totalBudgetRow(entries, month);
  const tight = budgetRows(entries, month).filter((r) => r.spent >= r.budget * 0.9);
  const spans = [
    ...(total && total.spent >= total.budget * 0.9 ? [`<span>🎯 這個月總共 ${budgetUsedText(total.spent, total.budget)}</span>`] : []),
    ...tight.map((r) => `<span>${esc(r.cfg.emoji)} ${esc(r.cfg.label)} ${budgetUsedText(r.spent, r.budget)}</span>`),
  ];
  if (!spans.length) return '';
  return `<div class="adv-ledger-remind adv-ledger-remind--budget">${spans.join('')}</div>`;
}

/** 這天所在那週的週一；用本地日期算，toISOString 是 UTC 會差一天 */
function weekStart(day: string): string {
  const d = new Date(`${day}T00:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return localDate(d);
}

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00`);
  d.setDate(d.getDate() + n);
  return localDate(d);
}

/** 退款是負數，不算喝了一次 */
const isDrink = (e: LedgerEntry) => e.kind === 'expense' && e.is_drink && e.amount >= 0;

/** 最近幾週（舊到新，最後一格是這週）的次數；跨全部流水算，跨月的週不會被切斷 */
function drinkWeeks(entries: LedgerEntry[], today: string, weeks: number): { start: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const e of entries) {
    if (!isDrink(e)) continue;
    const start = weekStart(e.spent_on);
    counts.set(start, (counts.get(start) || 0) + 1);
  }
  const thisWeek = weekStart(today);
  return Array.from({ length: weeks }, (_, i) => {
    const start = addDays(thisWeek, (i - weeks + 1) * 7);
    return { start, count: counts.get(start) || 0 };
  });
}

const CUP_SVG = `<svg viewBox="0 0 24 32" aria-hidden="true"><path class="adv-drink-cup__straw" d="M14 9 16 2h4" /><path class="adv-drink-cup__body" d="M4 9h16l-2 20a2 2 0 0 1-2 1.8H8A2 2 0 0 1 6 29Z" /><path class="adv-drink-cup__lid" d="M2.5 9h19" /></svg>`;

/** 上限內實心、沒用到的是虛線空杯、超過的用珊瑚色 */
function drinkCupsHTML(count: number): string {
  const total = Math.max(LEDGER_DRINK_WEEKLY_LIMIT, count);
  const cups = Array.from({ length: total }, (_, i) => {
    const state = i >= count ? 'is-empty' : i >= LEDGER_DRINK_WEEKLY_LIMIT ? 'is-over' : 'is-full';
    return `<span class="adv-drink-cup ${state}">${CUP_SVG}</span>`;
  }).join('');
  return `<span class="adv-drink-cups" role="img" aria-label="本週喝了 ${count} 次，上限 ${LEDGER_DRINK_WEEKLY_LIMIT} 次">${cups}</span>`;
}

function daysBetween(from: string, to: string): number {
  return Math.round((new Date(`${to}T00:00:00`).getTime() - new Date(`${from}T00:00:00`).getTime()) / 86400000);
}

/** 距離上次喝幾天；未來日期不算，從沒標記過就不顯示 */
function drinkFreeText(entries: LedgerEntry[], today: string): string {
  const last = entries.filter((e) => isDrink(e) && e.spent_on <= today).map((e) => e.spent_on).sort().pop();
  if (!last) return '';
  const days = daysBetween(last, today);
  return days ? `🌱 已經 <b>${days}</b> 天沒喝` : '今天喝過';
}

function drinkWeekRowHTML(entries: LedgerEntry[]): string {
  const today = localDate();
  const count = drinkWeeks(entries, today, 1)[0].count;
  const free = drinkFreeText(entries, today);
  return `
    <div class="adv-drink-row">
      ${drinkCupsHTML(count)}
      <span class="adv-drink-row__text">
        <span class="adv-drink-row__count">🧋 本週 <b>${count}</b>／${LEDGER_DRINK_WEEKLY_LIMIT}</span>
        ${free ? `<span class="adv-drink-row__free">${free}</span>` : ''}
      </span>
    </div>`;
}

/** 流水頂端的本週進度 */
function drinkStripHTML(entries: LedgerEntry[]): string {
  return `<div class="adv-drink-strip">${drinkWeekRowHTML(entries)}</div>`;
}

const DRINK_WEEKS = 8;

/** 回顧卡片：本週杯子、最近 8 週長條與上限線、這個月次數與花費 */
function drinkBoxHTML(entries: LedgerEntry[], month: string): string {
  const today = localDate();
  const weeks = drinkWeeks(entries, today, DRINK_WEEKS);
  const limit = LEDGER_DRINK_WEEKLY_LIMIT;
  const max = Math.max(limit + 1, ...weeks.map((w) => w.count));
  const plotH = CHART_H - CHART_TOP - CHART_BOTTOM;
  const y = (v: number) => CHART_TOP + (1 - v / max) * plotH;
  const base = CHART_TOP + plotH;
  const slot = CHART_W / weeks.length;
  const barW = Math.min(28, slot * 0.62);

  const cols = weeks.map((w, i) => {
    const x = slot * i + (slot - barW) / 2;
    const over = w.count > limit;
    const label = `${Number(w.start.slice(5, 7))}/${Number(w.start.slice(8))}`;
    return `
      <g class="adv-drink-chart__col ${over ? 'is-over' : ''} ${i === weeks.length - 1 ? 'is-current' : ''}">
        <title>${label} 那週：${w.count} 次</title>
        ${w.count ? `<rect class="adv-drink-chart__bar" x="${x}" y="${y(w.count)}" width="${barW}" height="${base - y(w.count)}" rx="4" />` : ''}
        <text x="${x + barW / 2}" y="${y(w.count) - 4}" text-anchor="middle">${w.count}</text>
        <text class="adv-trend__month" x="${x + barW / 2}" y="${CHART_H - 4}" text-anchor="middle">${label}</text>
      </g>`;
  }).join('');

  const kept = weeks.filter((w) => w.count <= limit).length;
  const monthDrinks = expensesIn(entries, month).filter(isDrink);

  return `
    <section class="adv-ledger-box adv-drink-box">
      <h4 class="adv-ledger-box__title">🧋 寶寶的飲料</h4>
      ${drinkWeekRowHTML(entries)}
      <svg class="adv-trend adv-drink-chart" viewBox="0 0 ${CHART_W} ${CHART_H}" role="img" aria-label="最近 ${weeks.length} 週每週喝飲料次數長條圖，上限 ${limit} 次">
        <line class="adv-trend__axis" x1="0" x2="${CHART_W}" y1="${base}" y2="${base}" />
        <line class="adv-drink-chart__limit" x1="0" x2="${CHART_W}" y1="${y(limit)}" y2="${y(limit)}" />
        ${cols}
      </svg>
      <p class="adv-ledger-sub">最近 ${weeks.length} 週守住 <b>${kept}</b> 週・虛線是一週 ${limit} 次</p>
      <p class="adv-ledger-sub">${monthLabel(month)}喝了 <b>${monthDrinks.length}</b> 次・花 <b>${money(sum(monthDrinks))}</b></p>
    </section>`;
}

/** 回顧的預算進度：最上面是每月總預算，下面是各分類；本月多畫一條「照天數該用到哪」的刻度，並算剩下每天能花多少 */
function budgetBoxHTML(entries: LedgerEntry[], month: string, forecast: Forecast | null): string {
  const total = totalBudgetRow(entries, month);
  const rows = budgetRows(entries, month);
  if (!total && !rows.length) {
    return `<section class="adv-ledger-box"><h4 class="adv-ledger-box__title">🎯 預算</h4><p class="adv-ledger-sub">還沒設定。到「⚙️ 分類」幫分類設每月上限，這裡就會出現進度條。</p></section>`;
  }
  const isNow = month === currentMonth();
  const dim = daysInMonth(month);
  const today = new Date().getDate();
  const left = dim - today + 1;
  const pace = isNow ? (today / dim) * 100 : 0;

  const bar = (label: string, color: string, spent: number, budget: number) => {
    const over = spent > budget;
    const remain = budget - spent;
    return `
      <div class="adv-ledger-bar ${over ? 'adv-ledger-bar--over' : ''}" style="--cat-color:${color}">
        <span class="adv-ledger-bar__label">${label}</span>
        <span class="adv-ledger-bar__track">
          <span class="adv-ledger-bar__fill" style="width:${Math.min(100, Math.max(0, (spent / budget) * 100))}%"></span>
          ${pace ? `<span class="adv-ledger-bar__pace" style="left:${pace}%" title="照天數到今天該用到這裡"></span>` : ''}
        </span>
        <span class="adv-ledger-bar__amt">${money(spent)}<small>／${money(budget)}</small></span>
        <span class="adv-ledger-bar__note">${
          over ? `超過 ${money(-remain)}` : isNow ? `還能花 ${money(remain)}，剩 ${left} 天每天約 ${money(Math.floor(remain / left))}` : `剩 ${money(remain)}`}</span>
      </div>`;
  };

  const forecastNote = total && forecast
    ? `<p class="adv-ledger-sub">🔮 照目前速度月底約 ${money(forecast.total)}，${
      forecast.total > total.budget ? `會超過 ${money(forecast.total - total.budget)}` : `還會剩 ${money(total.budget - forecast.total)}`}</p>`
    : '';
  const catSpent = rows.reduce((s, r) => s + r.spent, 0);
  const catBudget = rows.reduce((s, r) => s + r.budget, 0);

  return `
    <section class="adv-ledger-box">
      <h4 class="adv-ledger-box__title">🎯 預算</h4>
      ${total ? `<div class="adv-ledger-bars">${bar('🎯 總預算', 'var(--adv-coral)', total.spent, total.budget)}</div>${forecastNote}` : ''}
      ${rows.length ? `
        <div class="adv-ledger-bars">${rows.map((r) => bar(`${esc(r.cfg.emoji)} ${esc(r.cfg.label)}`, r.cfg.color, r.spent, r.budget)).join('')}</div>
        <p class="adv-ledger-sub">有設預算的分類合計 ${money(catSpent)}／${money(catBudget)}</p>` : ''}
      ${pace ? '<p class="adv-ledger-sub">直線是照天數到今天該用到的位置</p>' : ''}
    </section>`;
}

// ───────────────────────── 對銀行餘額 ─────────────────────────

interface BankForm {
  date: string;
  bank: number;
  card: number;
  book: number;
  diff: number;
}

/** 讀「對銀行餘額」表單；銀行餘額沒填回 null */
function readBankForm(mount: HTMLElement, entries: LedgerEntry[]): BankForm | null {
  const form = mount.querySelector('[data-ledger-bank]');
  if (!form) return null;
  const val = (sel: string) => form.querySelector<HTMLInputElement>(sel)?.value.trim() || '';
  const date = val('[data-bank-date]');
  const bankRaw = val('[data-bank-bank]');
  if (!date || !bankRaw) return null;
  const bank = Math.round(parseAmount(bankRaw));
  const card = Math.round(parseAmount(val('[data-bank-card]')));
  const book = balanceThrough(entries, date);
  return { date, bank, card, book, diff: checkpointDiff({ bank, card_owed: card, own_pending: 0 }, book) };
}

function bankResultHTML(f: BankForm): string {
  const actual = f.bank - f.card;
  return `
    銀行 ${money(f.bank)} − 卡費未繳 ${money(f.card)} ＝ <b>${money(actual)}</b>
    <br>帳上算到 ${dayLabel(f.date)} 是 <b>${money(f.book)}</b>・<b class="${f.diff ? 'adv-ledger-warn' : ''}">${diffText(f.diff)}</b>`;
}

function bankHTML(entries: LedgerEntry[], balances: LedgerBalance[]): string {
  const past = balances.slice(0, 6).map((b) => {
    const nowDiff = checkpointDiff(b, balanceThrough(entries, b.checked_on));
    const thenDiff = checkpointDiff(b, b.book_balance);
    return `
      <li>
        <span>${dayLabel(b.checked_on)} 銀行 ${money(b.bank)}${b.created_by ? ` <small>${esc(b.created_by)}</small>` : ''}
          <br><small class="${nowDiff ? 'adv-ledger-warn' : ''}">現在${diffText(nowDiff)}${thenDiff !== nowDiff ? `（記錄時${thenDiff ? `差 ${money(thenDiff)}` : '對得上'}，之後這天以前的帳有變動）` : ''}</small></span>
        <button type="button" class="adv-lcat-btn" data-bank-del="${b.id}" aria-label="刪除這個核對點">✕</button>
      </li>`;
  }).join('');

  return `
    <div class="adv-ledger-gap"></div>
    <div class="adv-ledger-subhead">🏦 對銀行餘額</div>
    <p class="adv-modal-hint adv-ledger-hint">打開網銀看公帳帳戶餘額，再看信用卡 App 還沒繳的金額（含未出帳）。對得上就記一個核對點；之後有人改了那天以前的帳，這裡會提醒。</p>
    <div class="adv-ledger-bank" data-ledger-bank>
      <label>日期<input type="date" data-bank-date value="${localDate()}" max="${localDate()}" /></label>
      <label>銀行帳戶餘額<input type="text" inputmode="numeric" data-bank-bank placeholder="例如 23450" autocomplete="off" /></label>
      <label>信用卡還沒繳<input type="text" inputmode="numeric" data-bank-card placeholder="0" autocomplete="off" /></label>
      <p class="adv-ledger-sub adv-ledger-bank__result" data-bank-result>填好銀行餘額就會算差額</p>
      <div class="adv-ledger-actions">
        <button type="button" class="adv-card-btn adv-card-btn--primary" data-bank-save disabled>📌 記下核對點</button>
        <button type="button" class="adv-card-btn" data-bank-adjust hidden>⚖️ 差額記成調整</button>
      </div>
    </div>
    ${past ? `<div class="adv-ledger-subhead">之前的核對點</div><ul class="adv-ledger-bank__past">${past}</ul>` : ''}
  `;
}

function checklistHTML(
  list: LedgerEntry[],
  action: 'on' | 'off' | 'delete',
  label = action === 'on' ? '✓ 標記已核對' : '取消核對',
  hint = '勾選對得上的那幾筆'
): string {
  return `
    <div class="adv-ledger-checklist">
      <label class="adv-ledger-check adv-ledger-check--all"><input type="checkbox" data-ledger-all /> 全選</label>
      ${list.map((e) => `
        <label class="adv-ledger-check">
          <input type="checkbox" value="${e.id}" />
          <span class="adv-ledger-check__date">${dayLabel(e.spent_on)}</span>
          <span class="adv-ledger-check__title">${entryIcon(e)} ${esc(entryTitle(e))}${e.paid_by ? ` <small>${esc(e.paid_by)}</small>` : ''}${
            e.orig_currency ? ` <small>🌏 ${origText(e)}（台幣是估的，照帳單改）</small>` : ''}</span>
          <span class="adv-ledger-check__amt">${entryAmount(e)}</span>
        </label>`).join('')}
      <div class="adv-ledger-checklist__bar">
        <span class="adv-ledger-checklist__status" data-hint="${hint}">${hint}</span>
        <button type="button" class="adv-card-btn ${action === 'on' ? 'adv-card-btn--primary' : action === 'delete' ? 'adv-card-btn--danger' : ''}" data-ledger-check="${action}" disabled>${label}</button>
      </div>
    </div>
  `;
}

/** 待核對的刷卡依帳單期分組（舊到新）；已結帳的期數應該都在帳單上，還沒結帳的是「未出帳」 */
function statementsHTML(sorted: LedgerEntry[]): string {
  const periods = new Map<string, LedgerEntry[]>();
  sorted.forEach((e) => {
    const close = statementClose(e.spent_on);
    periods.set(close, [...(periods.get(close) || []), e]);
  });
  const today = localDate();
  return [...periods.entries()].map(([close, list]) => {
    const [y, m, d] = close.split('-').map(Number);
    const year = y !== Number(today.slice(0, 4)) ? `${y}/` : '';
    const head = close < today
      ? `📄 ${year}${m}/${d} 結帳的帳單（${periodLabel(close)}）`
      : `🕒 未出帳（${periodLabel(close)}，${m}/${d} 結帳）`;
    return `
      <div class="adv-ledger-sub adv-ledger-period"><span>${head}</span><span>${list.length} 筆・<b>${money(sum(list))}</b></span></div>
      ${checklistHTML(list, 'on')}`;
  }).join('');
}

/** 依日期由舊到新，跟帳單的順序一樣 */
function checkHTML(unchecked: LedgerEntry[], checkedThisMonth: LedgerEntry[], entries: LedgerEntry[]): string {
  const byDate = (a: LedgerEntry, b: LedgerEntry) => a.spent_on.localeCompare(b.spent_on) || a.id - b.id;
  return `
    <div class="adv-ledger-subhead">🤝 誰出了多少（到今天）</div>
    ${contributionHTML(entries, localDate(), '')}
    <div class="adv-ledger-gap"></div>
    <div class="adv-ledger-subhead">💳 對信用卡帳單</div>
    <p class="adv-modal-hint adv-ledger-hint">打開信用卡帳單逐筆對：對得上就勾起來。帳單上有、這裡沒有的就是漏記，按「＋ 記一筆」補上；金額不同就點流水那筆改掉。依每月 ${LEDGER_CARD_CLOSING_DAY} 號結帳分期，結帳日前一兩天刷的可能入帳在下一期。</p>
    ${unchecked.length
      ? `<div class="adv-ledger-subhead">待核對 ${unchecked.length} 筆・合計 ${money(sum(unchecked))}</div>${statementsHTML([...unchecked].sort(byDate))}`
      : '<p class="adv-empty">🎉 刷卡紀錄都核對過了</p>'}
    ${checkedThisMonth.length ? `
      <details class="adv-ledger-done">
        <summary>本月已核對 ${checkedThisMonth.length} 筆</summary>
        ${checklistHTML([...checkedThisMonth].sort(byDate), 'off')}
      </details>` : ''}
  `;
}

// ───────────────────────── 回顧（月報） ─────────────────────────

interface ReviewData {
  total: number;
  lastTotal: number;
  count: number;
  days: number;
  categories: { key: LedgerCategory; amount: number; count: number; lastAmount: number }[];
  top: LedgerEntry[];
  places: { name: string; amount: number; count: number }[];
  trips: { title: string; amount: number }[];
  /** 本月未勾的自己付合計（不從公帳出） */
  selfPaid: number;
  special: number;
  deposited: number;
  balance: number;
}

function reviewData(
  entries: LedgerEntry[],
  month: string,
  placeById: Map<number, PlaceEntry>,
  tripBySlug: Map<string, Trip>
): ReviewData {
  const cur = expensesIn(entries, month);
  const last = expensesIn(entries, shiftMonth(month, -1));

  // 分類清單＋這個月實際出現的（避免已不在清單的分類漏算）
  const categories = [...new Set([...Object.keys(LEDGER_CATEGORY), ...cur.map((e) => e.category).filter((k): k is string => !!k)])]
    .map((key) => {
      const mine = cur.filter((e) => e.category === key);
      return { key, amount: sum(mine), count: mine.length, lastAmount: sum(last.filter((e) => e.category === key)) };
    })
    .filter((c) => c.amount !== 0 || c.count > 0)
    .sort((a, b) => b.amount - a.amount);

  const group = <K>(list: LedgerEntry[], keyOf: (e: LedgerEntry) => K | null) => {
    const map = new Map<K, LedgerEntry[]>();
    list.forEach((e) => {
      const k = keyOf(e);
      if (k != null) map.set(k, [...(map.get(k) || []), e]);
    });
    return [...map.entries()];
  };

  return {
    total: sum(cur),
    lastTotal: sum(last),
    count: cur.length,
    days: new Set(cur.map((e) => e.spent_on)).size,
    categories,
    top: [...cur].sort((a, b) => b.amount - a.amount).slice(0, 5),
    places: group(cur, (e) => e.place_id)
      .map(([id, list]) => ({ name: placeById.get(id)?.name || '已刪除的地點', amount: sum(list), count: list.length }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 8),
    trips: group(cur, (e) => e.trip_slug)
      .map(([slug, list]) => ({ title: tripBySlug.get(slug)?.title || slug, amount: sum(list) }))
      .sort((a, b) => b.amount - a.amount),
    selfPaid: sum(cur.filter(isSelfPaid)),
    special: sum(cur.filter((e) => e.is_special)),
    deposited: sum(entries.filter((e) => e.kind === 'deposit' && e.spent_on.startsWith(month))),
    balance: balanceAt(entries, month),
  };
}

function compareText(now: number, before: number): string {
  if (!before) return '上個月沒有紀錄';
  const diff = now - before;
  if (!diff) return '跟上個月一樣';
  const pct = Math.round((Math.abs(diff) / before) * 100);
  return `比上個月${diff > 0 ? '多' : '少'} ${money(Math.abs(diff))}（${pct}%）`;
}

interface Forecast {
  /** 預估整月花費（已花的＋剩下天數 × 每天速度） */
  total: number;
  /** 本月已記的大額合計，已含在 total 裡 */
  big: number;
  daily: number;
  remaining: number;
  /** 預估月底公帳餘額：只扣公帳付的花費速度（自己付不從公帳出），不猜還沒記的入金 */
  balance: number;
  basis: string;
}

/**
 * 只預估本月：已花的照算，剩下的天數乘每天的速度。大額不拿來推速度（月初一筆住宿會把整月估爆）。
 * 每天的速度＝本月平常花費的速度與前 3 個月的平均，依已過天數加權：月初偏向過去、月底偏向本月
 */
function forecastMonth(entries: LedgerEntry[], month: string): Forecast | null {
  if (month !== currentMonth()) return null;
  const today = new Date().getDate();
  const dim = daysInMonth(month);
  const cur = expensesIn(entries, month);
  const history = [1, 2, 3]
    .map((i) => shiftMonth(month, -i))
    .map((m) => ({ m, list: expensesIn(entries, m) }))
    .filter((h) => h.list.length);
  const w = today / dim;
  /** keep 篩過的平常花費每天速度：花費預估看全部，餘額預估只看公帳付的 */
  const speed = (keep: (e: LedgerEntry) => boolean) => {
    const plain = (list: LedgerEntry[]) => sum(list.filter((e) => !isBig(e) && keep(e)));
    const curRate = plain(cur) / today;
    const rates = history.map((h) => plain(h.list) / daysInMonth(h.m));
    return rates.length ? w * curRate + (1 - w) * (rates.reduce((s, r) => s + r, 0) / rates.length) : curRate;
  };
  const daily = speed(() => true);
  const remaining = dim - today;
  return {
    total: Math.round(sum(cur) + daily * remaining),
    big: sum(cur.filter(isBig)),
    daily: Math.round(daily),
    remaining,
    balance: Math.round(balanceAt(entries, month) - speed((e) => !isSelfPaid(e)) * remaining),
    basis: history.length ? `本月和前 ${history.length} 個月的平均` : '本月到今天的速度',
  };
}

/** 趨勢圖的月份：選定月份往前最多 12 個月，但不早於第一筆帳 */
function trendMonths(entries: LedgerEntry[], month: string): string[] {
  const first = entries.reduce((min, e) => (e.spent_on < min ? e.spent_on : min), month).slice(0, 7);
  const months: string[] = [];
  for (let m = month; months.length < 12 && m >= first; m = shiftMonth(m, -1)) months.unshift(m);
  return months;
}

/** 趨勢圖目前看的分類，'' 是全部；換月份時保留 */
let trendCat = '';

const CHART_W = 320;
const CHART_H = 150;
const CHART_TOP = 16;
const CHART_BOTTOM = 18;

function trendBoxHTML(entries: LedgerEntry[], month: string, forecast: Forecast | null): string {
  const months = trendMonths(entries, month);
  const inMonths = months.flatMap((m) => expensesIn(entries, m));
  const cats = [...new Set(inMonths.map((e) => e.category).filter((k): k is string => !!k))];
  if (trendCat && !cats.includes(trendCat)) trendCat = '';

  const values = months.map((m) => sum(expensesIn(entries, m).filter((e) => !trendCat || e.category === trendCat)));
  const est = !trendCat && forecast ? forecast.total : 0;
  const max = Math.max(1, ...values, est);
  const plotH = CHART_H - CHART_TOP - CHART_BOTTOM;
  const y = (v: number) => CHART_TOP + (1 - Math.max(0, v) / max) * plotH;
  const base = CHART_TOP + plotH;
  const slot = CHART_W / months.length;
  const barW = Math.min(28, slot * 0.62);
  const color = trendCat ? ledgerCategory(trendCat).color : '';

  const cols = months.map((m, i) => {
    const v = values[i];
    const x = slot * i + (slot - barW) / 2;
    const isEst = est > 0 && i === months.length - 1;
    const top = y(Math.max(v, isEst ? est : 0));
    return `
      <g class="adv-trend__col ${m === month ? 'is-current' : ''}" data-ledger-goto="${m}">
        <title>${monthLabel(m)}：${money(v)}${isEst ? `（預估整月 ${money(est)}）` : ''}</title>
        <rect class="adv-trend__hit" x="${slot * i}" y="0" width="${slot}" height="${CHART_H}" />
        ${isEst ? `<rect class="adv-trend__est" x="${x}" y="${y(est)}" width="${barW}" height="${base - y(est)}" rx="4" />` : ''}
        <rect class="adv-trend__bar" x="${x}" y="${y(v)}" width="${barW}" height="${base - y(v)}" rx="4" ${color ? `style="fill:${color}"` : ''} />
        ${v || isEst ? `<text x="${x + barW / 2}" y="${top - 4}" text-anchor="middle">${moneyShort(isEst ? est : v)}${isEst ? '?' : ''}</text>` : ''}
        <text class="adv-trend__month" x="${x + barW / 2}" y="${CHART_H - 4}" text-anchor="middle">${Number(m.slice(5))}月</text>
      </g>`;
  }).join('');


  // 平均只算已過完的月份，本月還沒結束會把平均拉低
  const done = months.filter((m) => m < currentMonth()).map((m) => values[months.indexOf(m)]);
  const avg = done.length ? Math.round(done.reduce((s, v) => s + v, 0) / done.length) : 0;
  const chip = (key: string, label: string) =>
    `<button type="button" class="adv-guide-season ${trendCat === key ? 'is-active' : ''}" data-ledger-trend-cat="${key}" aria-pressed="${trendCat === key}">${label}</button>`;

  return `
    <section class="adv-ledger-box" data-ledger-trend>
      <h4 class="adv-ledger-box__title">📈 每月花費</h4>
      <div class="adv-ledger-chips adv-trend__cats">
        ${chip('', '全部')}
        ${cats.map((k) => chip(k, `${ledgerCategory(k).emoji} ${esc(ledgerCategory(k).label)}`)).join('')}
      </div>
      <svg class="adv-trend" viewBox="0 0 ${CHART_W} ${CHART_H}" role="img" aria-label="近 ${months.length} 個月${trendCat ? esc(ledgerCategory(trendCat).label) : ''}花費長條圖">
        <line class="adv-trend__axis" x1="0" x2="${CHART_W}" y1="${base}" y2="${base}" />
        ${cols}
      </svg>
      <p class="adv-ledger-sub">${avg ? `已過完的 ${done.length} 個月平均每月 <b>${money(avg)}</b>` : '下個月起就看得到平均'}${est ? '・虛線框是本月預估' : ''}・點長條看那個月</p>
    </section>`;
}

function balanceBoxHTML(entries: LedgerEntry[], month: string, forecast: Forecast | null): string {
  const months = trendMonths(entries, month);
  if (months.length < 2) return '';
  const values = months.map((m) => balanceAt(entries, m));
  const all = forecast ? [...values, forecast.balance] : values;
  const min = Math.min(0, ...all);
  const max = Math.max(1, ...all);
  const plotH = CHART_H - CHART_TOP - CHART_BOTTOM;
  const y = (v: number) => CHART_TOP + ((max - v) / (max - min || 1)) * plotH;
  const slot = CHART_W / months.length;
  const x = (i: number) => slot * i + slot / 2;
  const last = months.length - 1;
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');

  return `
    <section class="adv-ledger-box">
      <h4 class="adv-ledger-box__title">🐷 公帳餘額走勢</h4>
      <svg class="adv-trend" viewBox="0 0 ${CHART_W} ${CHART_H}" role="img" aria-label="近 ${months.length} 個月月底公帳餘額折線圖">
        ${min < 0 ? `<line class="adv-trend__target" x1="0" x2="${CHART_W}" y1="${y(0)}" y2="${y(0)}" />` : ''}
        <polyline class="adv-trend__line" points="${points}" />
        ${forecast ? `<line class="adv-trend__line adv-trend__line--est" x1="${x(last)}" y1="${y(values[last])}" x2="${x(last) + slot * 0.42}" y2="${y(forecast.balance)}" />` : ''}
        ${months.map((m, i) => `
          <g class="adv-trend__col ${m === month ? 'is-current' : ''}" data-ledger-goto="${m}">
            <title>${monthLabel(m)}月底：${money(values[i])}</title>
            <rect class="adv-trend__hit" x="${slot * i}" y="0" width="${slot}" height="${CHART_H}" />
            <circle class="adv-trend__dot" cx="${x(i)}" cy="${y(values[i])}" r="${m === month ? 5 : 3.5}" />
            ${i === last || m === month ? `<text x="${x(i) - 7}" y="${y(values[i]) - 7}" text-anchor="end">${moneyShort(values[i])}</text>` : ''}
            <text class="adv-trend__month" x="${x(i)}" y="${CHART_H - 4}" text-anchor="middle">${Number(m.slice(5))}月</text>
          </g>`).join('')}
      </svg>
      <p class="adv-ledger-sub">每個月底的餘額${forecast ? `・虛線是本月底預估 ${money(forecast.balance)}` : ''}</p>
    </section>`;
}

function forecastBoxHTML(f: Forecast, spent: number): string {
  return `
    <section class="adv-ledger-box">
      <h4 class="adv-ledger-box__title">🔮 這個月預估</h4>
      <p class="adv-ledger-big">${money(f.total)}</p>
      <p class="adv-ledger-sub">已花 ${money(spent)}，剩 ${f.remaining} 天，每天約 ${money(f.daily)}（照${f.basis}）</p>
      ${f.big ? `<p class="adv-ledger-sub">已記的大額 ${money(f.big)} 算進去了，但不拿來推每天的速度</p>` : ''}
      <p class="adv-ledger-sub">月底公帳預計還有 <b>${money(f.balance)}</b>（還沒記的入金不算）</p>
      ${f.balance < 0 ? '<p class="adv-ledger-sub adv-ledger-warn">照這個速度月底會不夠，要補錢或省一點</p>' : ''}
    </section>`;
}

const CSV_KIND: Record<LedgerKind, string> = { expense: '支出', deposit: '入金', adjust: '調整' };
const CSV_METHOD: Record<LedgerMethod, string> = { card: '公帳卡', account: '公帳帳戶', own: '自己付' };

/** 文字欄開頭是 = + - @ 時 Excel 會當公式，前面加 ' 擋掉 */
function csvCell(v: string | number | null | undefined, text = false): string {
  let s = v == null ? '' : String(v);
  if (text && /^[=+\-@]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCSV(list: LedgerEntry[], filename: string, placeById: Map<number, PlaceEntry>, tripBySlug: Map<string, Trip>) {
  if (!list.length) {
    showToast('沒有可以下載的帳');
    return;
  }
  const header = ['日期', '類型', '分類', '金額', '公帳增減', '付款方式', '誰付', '備註', '地點', '旅行', '已核對／已轉回', '外幣', '原幣金額'];
  const rows = [...list]
    .sort((a, b) => a.spent_on.localeCompare(b.spent_on) || a.id - b.id)
    .map((e) => [
      csvCell(e.spent_on),
      csvCell(CSV_KIND[e.kind]),
      csvCell(e.category ? ledgerCategory(e.category).label : '', true),
      csvCell(e.amount),
      csvCell(signed(e)),
      csvCell(CSV_METHOD[e.method] || e.method),
      csvCell(e.paid_by, true),
      csvCell(e.note, true),
      csvCell(e.place_id != null ? placeById.get(e.place_id)?.name || '已刪除的地點' : '', true),
      csvCell(e.trip_slug ? tripBySlug.get(e.trip_slug)?.title || e.trip_slug : '', true),
      csvCell(e.kind === 'expense' && e.checked ? '是' : ''),
      csvCell(e.orig_currency),
      csvCell(e.orig_amount),
    ].join(','));
  // 開頭 BOM：Excel 才會用 UTF-8 開，不然中文變亂碼
  const blob = new Blob(['﻿' + [header.join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`已下載 ${list.length} 筆`);
}

/** 🍰 分類圓餅（甜甜圈，中間是本月總額）；退款這種負數不畫，下方橫條當圖例 */
function donutHTML(categories: { key: string; amount: number }[], total: number): string {
  const positive = categories.filter((c) => c.amount > 0);
  const posTotal = positive.reduce((s, c) => s + c.amount, 0);
  if (!posTotal) return '';
  const R = 80;
  const r = 46;
  const pt = (rad: number, a: number) => `${(rad * Math.sin(a)).toFixed(2)} ${(-rad * Math.cos(a)).toFixed(2)}`;
  let start = 0;
  const slices = positive.map((c) => {
    const cfg = ledgerCategory(c.key);
    const share = c.amount / posTotal;
    const end = start + share * Math.PI * 2;
    const large = end - start > Math.PI ? 1 : 0;
    const shape = share >= 0.9999
      ? `<path d="M0 ${-R}A${R} ${R} 0 1 1 0 ${R}A${R} ${R} 0 1 1 0 ${-R}ZM0 ${-r}A${r} ${r} 0 1 0 0 ${r}A${r} ${r} 0 1 0 0 ${-r}Z" fill-rule="evenodd"/>`
      : `<path d="M${pt(R, start)}A${R} ${R} 0 ${large} 1 ${pt(R, end)}L${pt(r, end)}A${r} ${r} 0 ${large} 0 ${pt(r, start)}Z"/>`;
    const mid = (start + end) / 2;
    const label = share >= 0.08 ? `<text x="${(((R + r) / 2) * Math.sin(mid)).toFixed(1)}" y="${(-((R + r) / 2) * Math.cos(mid)).toFixed(1)}">${cfg.emoji}</text>` : '';
    start = end;
    // 滑過／點一下時中間換成這塊的分類與金額（<title> 要停一秒才出現，手機也沒有）
    const info = `<g class="adv-ledger-donut__info"><text y="-14">${cfg.emoji} ${esc(cfg.label)}</text><text class="adv-ledger-donut__total" y="4">${money(c.amount)}</text><text class="adv-ledger-donut__sub" y="21">${Math.round(share * 100)}%</text></g>`;
    return `<g class="adv-ledger-donut__slice" tabindex="0" style="--cat-color:${cfg.color}"><title>${esc(cfg.label)} ${Math.round(share * 100)}%・${money(c.amount)}</title>${shape}${label}${info}</g>`;
  }).join('');
  return `
    <svg class="adv-ledger-donut" viewBox="-86 -86 172 172" role="img" aria-label="各分類佔比">
      <g class="adv-ledger-donut__center">
        <text class="adv-ledger-donut__total" y="-2">${money(total)}</text>
        <text class="adv-ledger-donut__sub" y="16">本月花費</text>
      </g>
      ${slices}
    </svg>`;
}

function reviewHTML(
  entries: LedgerEntry[],
  personal: PersonalSpend[] | null,
  bank: BankData | null,
  month: string,
  placeById: Map<number, PlaceEntry>,
  tripBySlug: Map<string, Trip>
): string {
  const d = reviewData(entries, month, placeById, tripBySlug);
  const forecast = forecastMonth(entries, month);
  const charts = entries.length ? drinkBoxHTML(entries, month) + trendBoxHTML(entries, month, forecast) + balanceBoxHTML(entries, month, forecast) : '';
  const outflow = outflowBoxHTML(entries, personal, month) + bankBoxHTML(bank, month);
  if (!d.count && !d.deposited) {
    // 公帳沒紀錄、但有個人卡消費或銀行資料的月份，💳／🏦 卡照樣出現
    const extra = outflow + charts;
    return `<p class="adv-empty">這個月還沒有公帳紀錄，回顧會在記帳後出現</p>${extra ? `<div class="adv-ledger-review">${extra}</div>${actionsHTML(false)}` : ''}`;
  }

  const maxCat = Math.max(1, ...d.categories.map((c) => c.amount));
  const bigs = expensesIn(entries, month).filter(isBig);
  const favorite = [...d.categories].sort((a, b) => b.count - a.count)[0];
  const box = (title: string, inner: string) =>
    `<section class="adv-ledger-box"><h4 class="adv-ledger-box__title">${title}</h4>${inner}</section>`;

  const parts = [
    box('🧾 這個月', `
      <p class="adv-ledger-big">${money(d.total)}</p>
      <p class="adv-ledger-sub">${compareText(d.total, d.lastTotal)}・${d.count} 筆・${d.days} 天有花錢</p>
      ${favorite && favorite.count > 1 ? `<p class="adv-ledger-sub">最常記的是 ${ledgerCategory(favorite.key).emoji} ${ledgerCategory(favorite.key).label} ×${favorite.count}</p>` : ''}
    `),
  ];

  if (forecast && d.count) parts.push(forecastBoxHTML(forecast, d.total));
  parts.push(budgetBoxHTML(entries, month, forecast));
  let chartsAt = parts.length;

  if (d.categories.length) {
    chartsAt++;
    const stack = donutHTML(d.categories, d.total);
    parts.push(box('🍰 花在哪裡', `${stack}<div class="adv-ledger-bars">${d.categories.map((c) => {
      const cfg = ledgerCategory(c.key);
      const share = d.total ? Math.round((c.amount / d.total) * 100) : 0;
      const diff = c.amount - c.lastAmount;
      return `
        <div class="adv-ledger-bar" style="--cat-color:${cfg.color}">
          <span class="adv-ledger-bar__label">${cfg.emoji} ${cfg.label}</span>
          <span class="adv-ledger-bar__track"><span class="adv-ledger-bar__fill" style="width:${Math.max(0, (c.amount / maxCat) * 100)}%"></span></span>
          <span class="adv-ledger-bar__amt">${money(c.amount)}<small>${share > 0 ? `${share}%` : '退款'}${c.lastAmount && diff ? `・${diff > 0 ? '+' : '−'}${money(Math.abs(diff))}` : ''}</small></span>
        </div>`;
    }).join('')}</div>`));
  }

  if (d.top.length) {
    parts.push(box('🏅 最大的幾筆', `${bigs.length
      ? `<p class="adv-ledger-sub adv-ledger-sub--top">🔺 大額（${money(LEDGER_BIG_EXPENSE)} 以上）${bigs.length} 筆・共 <b>${money(sum(bigs))}</b>，佔本月 ${d.total > 0 ? Math.round((sum(bigs) / d.total) * 100) : 0}%</p>`
      : ''}<ol class="adv-ledger-top">${d.top
      .map((e) => `<li><span>${dayLabel(e.spent_on)} ${entryIcon(e)} ${esc(entryTitle(e))}${isBig(e) ? ' 🔺' : ''}</span><b>${money(e.amount)}</b></li>`)
      .join('')}</ol>`));
  }

  if (d.places.length) {
    parts.push(box('📍 去了哪些地方', `<ul class="adv-ledger-top">${d.places
      .map((p) => `<li><span>${esc(p.name)}${p.count > 1 ? ` ×${p.count}` : ''}</span><b>${money(p.amount)}</b></li>`)
      .join('')}</ul>`));
  }

  if (d.trips.length) {
    parts.push(box('✈️ 旅行', `<ul class="adv-ledger-top">${d.trips
      .map((t) => `<li><span>${esc(t.title)}</span><b>${money(t.amount)}</b></li>`)
      .join('')}</ul>`));
  }

  if (LEDGER_SHOW_SPECIAL && d.special) {
    parts.push(box('✨ 特別的日子', `<p class="adv-ledger-sub">特別的日子 ${money(d.special)}・平常約會 ${money(d.total - d.special)}</p>`));
  }

  if (outflow) parts.push(outflow);
  parts.push(box('🤝 誰出了多少', contributionHTML(entries, `${month}-31`, `累計到${monthLabel(month)}底：`)));

  parts.push(box('🐷 公帳', `
    <p class="adv-ledger-sub">入金 ${money(d.deposited)} − 公帳付的花費 ${money(d.total - d.selfPaid)} ＝ 本月結餘 <b>${money(d.deposited - d.total + d.selfPaid)}</b>${
      d.selfPaid ? `（另外自己付 ${money(d.selfPaid)}，不從公帳出）` : ''
    }</p>
    <p class="adv-ledger-sub">到月底公帳還有 <b>${money(d.balance)}</b></p>
  `));

  // 趨勢圖接在「這個月／預估／花在哪裡」之後
  parts.splice(chartsAt, 0, charts);

  return `
    <div class="adv-ledger-review">${parts.join('')}</div>
    ${actionsHTML(true)}
  `;
}

/**
 * 回顧桌面兩欄：照順序把每張卡放進目前比較矮的那一欄（瀑布流）。
 * 用 grid 逐列對齊時，短卡（這個月、預算）旁邊是高卡，下方會空一大塊。
 */
function packReview(mount: HTMLElement) {
  const review = mount.querySelector<HTMLElement>('.adv-ledger-review');
  if (!review || !window.matchMedia('(min-width: 900px)').matches) return;
  const boxes = [...review.children] as HTMLElement[];
  const cols = [0, 1].map(() => {
    const col = document.createElement('div');
    col.className = 'adv-ledger-review__col';
    return col;
  });
  review.append(...cols);
  for (const box of boxes) {
    const [a, b] = cols;
    (a.offsetHeight <= b.offsetHeight ? a : b).appendChild(box);
  }
}

/** 📄 存 PDF：把回顧複製到 body 最外層，列印時只印這一塊（list.css `#adv-ledger-print`，固定淺色），印完拿掉 */
function printReview(mount: HTMLElement, month: string) {
  const review = mount.querySelector('.adv-ledger-review');
  if (!review) return;
  document.getElementById('adv-ledger-print')?.remove();
  const sheet = document.createElement('div');
  sheet.id = 'adv-ledger-print';
  sheet.innerHTML = `
    <h1 class="adv-ledger-print__title">💰 ${monthLabel(month)}公帳回顧</h1>
    <p class="adv-ledger-sub">${localDate()} 印出</p>`;
  sheet.appendChild(review.cloneNode(true));
  document.body.appendChild(sheet);
  document.documentElement.classList.add('adv-printing');
  const done = () => {
    sheet.remove();
    document.documentElement.classList.remove('adv-printing');
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}

function actionsHTML(withCopy: boolean): string {
  return `
    <div class="adv-ledger-actions">
      ${withCopy ? '<button type="button" class="adv-card-btn" data-ledger-copy>📋 複製成文字（貼到 LINE）</button>' : ''}
      <button type="button" class="adv-card-btn" data-ledger-pdf title="列印視窗的印表機選「另存為 PDF」">📄 存 PDF</button>
      <button type="button" class="adv-card-btn" data-ledger-csv="month">⬇️ 下載本月 CSV</button>
      <button type="button" class="adv-card-btn" data-ledger-csv="all">⬇️ 下載全部 CSV</button>
      <button type="button" class="adv-card-btn" data-ledger-history>🕘 改帳紀錄</button>
    </div>`;
}

function copyReview(
  entries: LedgerEntry[],
  month: string,
  placeById: Map<number, PlaceEntry>,
  tripBySlug: Map<string, Trip>
) {
  const d = reviewData(entries, month, placeById, tripBySlug);
  const lines = [
    `💰 公帳回顧｜${monthLabel(month)}`,
    `花了 ${money(d.total)}，${compareText(d.total, d.lastTotal)}`,
    '',
    ...d.categories.map((c) => `${ledgerCategory(c.key).emoji} ${ledgerCategory(c.key).label} ${money(c.amount)}（${d.total ? Math.round((c.amount / d.total) * 100) : 0}%）`),
  ];
  if (d.top.length) lines.push('', '最大的幾筆：', ...d.top.map((e, i) => `${i + 1}. ${entryTitle(e)} ${money(e.amount)}`));
  if (d.places.length) lines.push('', `去了：${d.places.map((p) => p.name).join('、')}`);
  lines.push('', `入金 ${money(d.deposited)} − 公帳付的花費 ${money(d.total - d.selfPaid)} ＝ 結餘 ${money(d.deposited - d.total + d.selfPaid)}${d.selfPaid ? `（另外自己付 ${money(d.selfPaid)}）` : ''}`, `公帳還有 ${money(d.balance)}`);
  const f = forecastMonth(entries, month);
  if (f) lines.push('', `🔮 照目前速度，這個月約花 ${money(f.total)}，月底公帳預計 ${money(f.balance)}`);

  navigator.clipboard.writeText(lines.join('\n')).then(
    () => showToast('已複製，可以貼到 LINE 了'),
    () => showToast('複製失敗')
  );
}

// ───────────────────────── 記一筆 ─────────────────────────

/** again：「再記一筆」，呼叫端存完再開一張新表單（對帳單補記時連續輸入用） */
export type ExpenseModalResult = { action: 'save'; input: LedgerInput; again: boolean } | { action: 'delete' } | null;

export interface ExpenseModalOptions {
  existing?: LedgerEntry;
  preset?: Partial<LedgerInput>;
  identity: Identity | null;
  places: PlaceEntry[];
  trips: Trip[];
  /** 用來產生「最近記過」快捷鍵，同一個備註只留最近一次 */
  entries: LedgerEntry[];
  /** 修改時這筆的改帳紀錄（新到舊） */
  history?: LedgerHistory[];
  /** 修改到對好的核對點以前的帳時提醒 */
  balances?: LedgerBalance[];
}

const KIND_LABEL: Record<LedgerKind, string> = { expense: '💸 支出', deposit: '💰 入金', adjust: '⚖️ 調整' };

/** 金額可以寫「60+55」，加總後存；開頭有 - 代表負數。保留小數（外幣），台幣由呼叫端四捨五入 */
function parseAmount(raw: string): number {
  const total = raw.split('+').reduce((s, part) => s + (Number(part.replace(/[^\d.]/g, '')) || 0), 0);
  return raw.trim().startsWith('-') ? -total : total;
}

const FX_CACHE = 'adv-fx-';

/** 外幣對台幣的參考匯率：同一天只查一次（open.er-api.com，免金鑰），查不到就用上次的 */
async function fetchRate(cur: string): Promise<{ rate: number; fresh: boolean } | null> {
  const today = localDate();
  let cached: { rate: number; date: string } | null = null;
  try {
    cached = JSON.parse(localStorage.getItem(FX_CACHE + cur) || 'null');
  } catch {
    cached = null;
  }
  if (cached?.date === today) return { rate: cached.rate, fresh: true };
  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${cur}`);
    const json = (await res.json()) as { rates?: Record<string, number> };
    const rate = json.rates?.TWD;
    if (!rate) throw new Error('沒有 TWD 匯率');
    try {
      localStorage.setItem(FX_CACHE + cur, JSON.stringify({ rate, date: today }));
    } catch {
      // 存不了就每次查
    }
    return { rate, fresh: true };
  } catch (err) {
    console.error('查匯率失敗', err);
    return cached ? { rate: cached.rate, fresh: false } : null;
  }
}

const HISTORY_FIELDS: [keyof LedgerEntry, string][] = [
  ['kind', '種類'],
  ['spent_on', '日期'],
  ['amount', '金額'],
  ['orig_amount', '原幣金額'],
  ['orig_currency', '幣別'],
  ['category', '分類'],
  ['method', '付款方式'],
  ['paid_by', '誰付'],
  ['note', '備註'],
  ['place_id', '地點'],
  ['trip_slug', '旅行'],
  ['is_special', '特別的日子'],
  ['is_drink', '寶寶的飲料'],
];

interface HistoryContext {
  placeById: Map<number, PlaceEntry>;
  tripBySlug: Map<string, Trip>;
}

function fieldText(key: keyof LedgerEntry, v: unknown, ctx: HistoryContext): string {
  if (v == null || v === '') return '（空白）';
  switch (key) {
    case 'kind': return KIND_LABEL[v as LedgerKind] || String(v);
    case 'spent_on': return dayLabel(String(v));
    case 'amount': return money(Number(v));
    case 'category': return ledgerCategory(String(v)).label;
    case 'method': return LEDGER_METHOD[v as LedgerMethod] || String(v);
    case 'place_id': return ctx.placeById.get(Number(v))?.name || '已刪除的地點';
    case 'trip_slug': return ctx.tripBySlug.get(String(v))?.title || String(v);
    case 'is_special':
    case 'is_drink': return v ? '是' : '否';
    default: return String(v);
  }
}

/** 一筆紀錄改了哪些欄位；只勾核對的另外寫 */
function historyChanges(h: LedgerHistory, ctx: HistoryContext): string[] {
  const { old_row: o, new_row: n } = h;
  if (h.op !== 'update' || !o || !n) return [];
  const changes = HISTORY_FIELDS
    .filter(([k]) => String(o[k] ?? '') !== String(n[k] ?? ''))
    .map(([k, label]) => `${label} ${esc(fieldText(k, o[k], ctx))} → ${esc(fieldText(k, n[k], ctx))}`);
  if (o.checked !== n.checked) {
    const own = n.method === 'own';
    changes.push(n.checked ? (own ? '✓ 標記已轉回' : '✓ 標記已核對') : own ? '取消已轉回' : '取消核對');
  }
  return changes;
}

function stampText(iso: string): string {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const HISTORY_OP: Record<LedgerHistory['op'], string> = { update: '✏️ 改了', delete: '🗑️ 刪除', restore: '↩️ 復原' };

function historyItemHTML(h: LedgerHistory, ctx: HistoryContext, opts: { withTitle: boolean; restorable: boolean }): string {
  const row = h.new_row || h.old_row;
  const changes = historyChanges(h, ctx);
  const title = row && opts.withTitle ? ` ${entryIcon(row)} ${esc(entryTitle(row))} ${entryAmount(row)}` : '';
  return `
    <li class="adv-ledger-hist__item">
      <span class="adv-ledger-hist__when">${stampText(h.changed_at)}${h.changed_by ? `・${esc(h.changed_by)}` : ''}</span>
      <span class="adv-ledger-hist__what">${HISTORY_OP[h.op]}${title}${row && h.op !== 'update' && opts.withTitle ? `<small>（${dayLabel(row.spent_on)}）</small>` : ''}
        ${changes.length ? `<small>${changes.join('、')}</small>` : ''}</span>
      ${opts.restorable ? `<button type="button" class="adv-card-btn" data-restore="${h.id}">↩️ 復原</button>` : ''}
    </li>`;
}

/**
 * 記一筆。必填只有金額、分類、誰付；其他都有預設值或收在「更多」。
 * 鍵盤：Enter 記下來、Shift+Enter 記下來再記一筆、Esc 取消；Tab 在各組間移動，方向鍵在組內選（radiogroup）。
 * 底部按鈕列固定在表單底部，手機不用捲到最下面才按得到
 */
export function openExpenseModal(opts: ExpenseModalOptions): Promise<ExpenseModalResult> {
  return new Promise((resolve) => {
    const base = opts.existing || opts.preset || {};
    let kind: LedgerKind = base.kind || 'expense';
    const placeById = new Map(opts.places.map((p) => [p.id, p]));
    let placeId: number | null = base.place_id ?? null;
    /** 還沒選分類時，依地點分類帶預設（例如從行程地圖的餐廳記帳就是吃飯） */
    const placeCategory = (id: number | null) => {
      const p = id != null ? placeById.get(id) : undefined;
      return p ? ledgerCategoryForPlace(p.category) : null;
    };
    let category: LedgerCategory | null = base.category || (opts.existing ? null : placeCategory(placeId));
    let paidBy: Identity | null = base.paid_by ?? opts.identity;
    let method: LedgerMethod = base.method || 'card';
    let negative = (base.amount ?? 0) < 0;
    // 外幣：主金額欄改填原幣，台幣＝原幣 × 匯率（可以直接改台幣，匯率跟著反算）
    let currency = base.orig_currency || '';
    const baseOrig = base.orig_amount != null ? Math.abs(Number(base.orig_amount)) : null;
    const baseTwd = base.amount ? Math.abs(base.amount) : null;
    const tripBySlug = new Map(opts.trips.map((t) => [t.slug, t]));
    const lockedBefore = opts.existing && opts.balances ? lastMatchedCheckpoint(opts.entries, opts.balances) : null;
    const locked = !!(lockedBefore && opts.existing && opts.existing.spent_on <= lockedBefore);
    const DAY = 86400000;
    const quickDates: [string, string][] = [
      ['今天', localDate()],
      ['昨天', localDate(new Date(Date.now() - DAY))],
      ['前天', localDate(new Date(Date.now() - 2 * DAY))],
    ];
    const startDate = base.spent_on || localDate();

    const recent: LedgerEntry[] = [];
    if (!opts.existing) {
      const seen = new Set<string>();
      for (const e of opts.entries) {
        if (recent.length >= 8) break;
        if (e.kind !== 'expense' || !e.note || e.amount <= 0 || seen.has(e.note)) continue;
        seen.add(e.note);
        recent.push(e);
      }
    }

    // 已經記在隱藏分類的舊帳要能看到原分類，不然修改時會被迫換掉
    const categories = Object.entries(LEDGER_CATEGORY).filter(([key, cfg]) => !cfg.hidden || key === category);
    // 舊帳的分類已不在清單（改名後重讀前、或被刪掉）也要留一顆按鈕，修改時才不會被迫換分類
    if (category && !LEDGER_CATEGORY[category]) categories.push([category, ledgerCategory(category)]);

    /** radiogroup 的一顆：只有選中的那顆在 Tab 順序裡，組內用方向鍵 */
    const radio = (attr: string, value: string, label: string, active: boolean) =>
      `<button type="button" role="radio" class="adv-guide-season ${active ? 'is-active' : ''}" ${attr}="${esc(value)}" aria-checked="${active}">${label}</button>`;
    const hasMore = !!(base.place_id || base.trip_slug || base.is_special || negative);

    const { root, close } = openModal(`
      <div class="adv-lf-head">
        <h3>${opts.existing ? '修改這筆' : '記一筆'}</h3>
        <div class="adv-ledger-chips" id="adv-lf-kinds" role="radiogroup" aria-label="種類">
          ${(Object.keys(KIND_LABEL) as LedgerKind[]).map((k) => radio('data-kind', k, KIND_LABEL[k], k === kind)).join('')}
        </div>
      </div>
      ${locked ? `<p class="adv-modal-hint adv-ledger-warn">⚠️ 這筆在 ${dayLabel(lockedBefore as string)} 對過銀行餘額的範圍內，改金額或日期會讓那次對好的餘額對不上</p>` : ''}
      <label for="adv-lf-amount">金額</label>
      <div class="adv-ledger-amount">
        <span class="adv-ledger-amount__cur" id="adv-lf-cursym" aria-hidden="true">$</span>
        <input type="text" id="adv-lf-amount" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="0" value="${currency && baseOrig != null ? baseOrig : baseTwd ?? ''}" />
        <select id="adv-lf-cur" class="adv-lf-cur" data-only="expense" aria-label="幣別" tabindex="-1">
          <option value="">台幣</option>
          ${Object.entries(LEDGER_CURRENCY).map(([code, c]) => `<option value="${code}" ${code === currency ? 'selected' : ''}>${c.label}</option>`).join('')}
        </select>
        <button type="button" class="adv-guide-season" id="adv-lf-sign" aria-pressed="false" tabindex="-1"></button>
      </div>
      <p class="adv-modal-hint adv-ledger-warn" id="adv-lf-refund-note" hidden>↩️ 這筆是退款：金額會加回公帳。不是退款的話到下方「更多」取消勾選</p>
      <div class="adv-lf-fx" id="adv-lf-fx" data-only="expense">
        <label>匯率<input type="text" id="adv-lf-rate" inputmode="decimal" autocomplete="off" tabindex="-1" /></label>
        <label>≈ 台幣 $<input type="text" id="adv-lf-twd" inputmode="numeric" autocomplete="off" tabindex="-1" value="${currency && baseTwd ? baseTwd : ''}" /></label>
        <small id="adv-lf-fxnote"></small>
      </div>
      ${recent.length ? `
        <div class="adv-ledger-recent" data-only="expense" aria-label="最近記過，點一下帶入" tabindex="-1">
          ${/* 點選用的捷徑，不放進 Tab 順序：金額之後 Tab 直接到分類。外層可橫捲，Chrome 會把它當成 Tab 停點，所以外層也要 tabindex=-1 */ ''}
          ${recent.map((e) => `<button type="button" class="adv-card-btn" data-recent="${e.id}" tabindex="-1">${entryIcon(e)} ${esc(e.note)} <small>${money(e.amount)}</small></button>`).join('')}
        </div>` : ''}
      <div data-only="expense">
        <label id="adv-lf-cat-label">分類</label>
        <div class="adv-ledger-cats" role="radiogroup" aria-labelledby="adv-lf-cat-label" data-cols="4">
          ${categories.map(([key, cfg]) => `
            <button type="button" role="radio" class="adv-ledger-cat ${key === category ? 'is-active' : ''}" data-cat="${esc(key)}" style="--cat-color:${esc(cfg.color)}" aria-checked="${key === category}">
              <span aria-hidden="true">${esc(cfg.emoji)}</span>${esc(cfg.label)}
            </button>`).join('')}
        </div>
        <label class="adv-ledger-special adv-lf-drink"><input type="checkbox" id="adv-lf-drink" ${base.is_drink ? 'checked' : ''} /> 🧋 寶寶的飲料</label>
      </div>
      <div class="adv-lf-pair">
        <div>
          <label id="adv-lf-who-label"></label>
          <div class="adv-ledger-chips" id="adv-lf-who" role="radiogroup" aria-labelledby="adv-lf-who-label">
            ${IDENTITIES.map((id) => radio('data-who', id, id, id === paidBy)).join('')}
          </div>
        </div>
        <div data-only="expense">
          <label id="adv-lf-method-label">怎麼付</label>
          <div class="adv-ledger-chips" id="adv-lf-method" role="radiogroup" aria-labelledby="adv-lf-method-label">
            ${(Object.keys(LEDGER_METHOD) as LedgerMethod[]).map((m) => radio('data-method', m, LEDGER_METHOD[m], m === method)).join('')}
          </div>
        </div>
      </div>
      <label id="adv-lf-date-label" for="adv-lf-date">日期</label>
      <div class="adv-lf-dates">
        <div class="adv-ledger-chips" id="adv-lf-quickdate" role="radiogroup" aria-labelledby="adv-lf-date-label">
          ${quickDates.map(([label, d]) => radio('data-date', d, label, d === startDate)).join('')}
        </div>
        <input type="date" id="adv-lf-date" value="${esc(startDate)}" />
      </div>
      <label for="adv-lf-note">備註（選填）</label>
      <input type="text" id="adv-lf-note" enterkeyhint="done" value="${esc(base.note)}" placeholder="例如：鼎泰豐、高鐵台中來回" />
      <details class="adv-ledger-more" data-only="expense" ${hasMore ? 'open' : ''}>
        <summary>更多：地點、旅行、退款<span id="adv-lf-more-sum"></span></summary>
        <label for="adv-lf-place">地點</label>
        <div class="adv-ach-picked" id="adv-lf-picked"></div>
        <input type="text" id="adv-lf-place" placeholder="搜尋破關地圖的地點" autocomplete="off" />
        <div class="adv-ach-results" id="adv-lf-results"></div>
        <label for="adv-lf-trip">哪趟旅行</label>
        <select id="adv-lf-trip">
          <option value="">不是旅行</option>
          ${opts.trips.map((t) => `<option value="${esc(t.slug)}" ${t.slug === base.trip_slug ? 'selected' : ''}>${esc(t.emoji || '✈️')} ${esc(t.title)}</option>`).join('')}
        </select>
        ${LEDGER_SHOW_SPECIAL ? `
          <label class="adv-ledger-special"><input type="checkbox" id="adv-lf-special" ${base.is_special ? 'checked' : ''} /> ✨ 特別的日子（紀念日、生日…）</label>` : ''}
        <label class="adv-ledger-special"><input type="checkbox" id="adv-lf-refund" ${negative ? 'checked' : ''} /> ↩️ 這筆是退款（錢退回來，加回公帳）</label>
      </details>
      ${opts.existing ? `
        <details class="adv-ledger-more adv-ledger-hist">
          <summary>🕘 改帳紀錄${opts.history?.length ? `（改過 ${opts.history.length} 次）` : ''}</summary>
          <ul>
            ${(opts.history || []).map((h) => historyItemHTML(h, { placeById, tripBySlug }, { withTitle: false, restorable: false })).join('')}
            <li class="adv-ledger-hist__item">
              <span class="adv-ledger-hist__when">${opts.existing.created_at ? stampText(opts.existing.created_at) : ''}${opts.existing.created_by ? `・${esc(opts.existing.created_by)}` : ''}</span>
              <span class="adv-ledger-hist__what">📝 記下這筆</span>
            </li>
          </ul>
        </details>` : ''}
      <div class="adv-lf-foot">
        <div class="adv-modal-error" id="adv-lf-error" role="alert" style="display:none;"></div>
        <div class="adv-modal-actions">
          ${opts.existing ? '<button class="adv-modal-btn adv-modal-btn--ghost adv-lf-small" id="adv-lf-delete">🗑️ 刪除</button>' : ''}
          <button class="adv-modal-btn adv-modal-btn--ghost adv-lf-small" id="adv-lf-cancel">取消</button>
          ${opts.existing ? '' : '<button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lf-again">再記一筆</button>'}
          <button class="adv-modal-btn adv-modal-btn--primary adv-lf-save" id="adv-lf-submit">${opts.existing ? '儲存修改' : '記下來'}</button>
        </div>
        <p class="adv-lf-keys"><kbd>Enter</kbd> 記下來　${opts.existing ? '' : '<kbd>Shift</kbd>+<kbd>Enter</kbd> 記下來再記一筆　'}<kbd>Esc</kbd> 取消　<kbd>←</kbd><kbd>→</kbd> 選分類</p>
      </div>
    `);

    (root.querySelector('.adv-modal') as HTMLElement).classList.add('adv-lf');
    const $ = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;
    const amountEl = $<HTMLInputElement>('#adv-lf-amount');
    const signBtn = $<HTMLButtonElement>('#adv-lf-sign');
    const refundEl = $<HTMLInputElement>('#adv-lf-refund');
    const drinkEl = $<HTMLInputElement>('#adv-lf-drink');
    // 飲料幾乎都是寶寶喝的：新增時跟著分類預設，手動動過就不再改
    let drinkTouched = !!opts.existing;
    const syncDrink = () => {
      if (!drinkTouched) drinkEl.checked = category === 'cafe';
    };
    drinkEl.addEventListener('change', () => {
      drinkTouched = true;
    });
    syncDrink();
    const dateEl = $<HTMLInputElement>('#adv-lf-date');
    const noteEl = $<HTMLInputElement>('#adv-lf-note');
    const tripEl = $<HTMLSelectElement>('#adv-lf-trip');
    const searchEl = $<HTMLInputElement>('#adv-lf-place');
    const pickedEl = $<HTMLElement>('#adv-lf-picked');
    const resultsEl = $<HTMLElement>('#adv-lf-results');
    const errorEl = $<HTMLElement>('#adv-lf-error');
    const curEl = $<HTMLSelectElement>('#adv-lf-cur');
    const curSymEl = $<HTMLElement>('#adv-lf-cursym');
    const fxEl = $<HTMLElement>('#adv-lf-fx');
    const rateEl = $<HTMLInputElement>('#adv-lf-rate');
    const twdEl = $<HTMLInputElement>('#adv-lf-twd');
    const fxNoteEl = $<HTMLElement>('#adv-lf-fxnote');

    const recalcTwd = () => {
      const orig = Math.abs(parseAmount(amountEl.value));
      const rate = parseAmount(rateEl.value);
      if (orig && rate) twdEl.value = String(Math.round(orig * rate));
    };

    /** 幣別與種類決定要不要顯示匯率列；換幣別時查當天匯率 */
    const syncCurrency = () => {
      const isFx = kind === 'expense' && !!currency;
      fxEl.hidden = !isFx;
      curSymEl.textContent = isFx ? LEDGER_CURRENCY[currency]?.symbol || currency : '$';
    };
    const loadRate = () => {
      const cur = currency;
      if (!cur) return;
      fxNoteEl.textContent = '查匯率中…';
      fetchRate(cur).then((r) => {
        if (currency !== cur) return;
        if (!r) {
          fxNoteEl.textContent = '查不到匯率，自己填';
          return;
        }
        rateEl.value = String(Number(r.rate.toFixed(4)));
        fxNoteEl.textContent = r.fresh ? '今天的參考匯率；核對帳單時把台幣改成實際扣款' : '查不到今天的匯率，先用上次的';
        recalcTwd();
      });
    };
    const setCurrency = (cur: string) => {
      currency = cur;
      curEl.value = cur;
      if (!cur) {
        rateEl.value = '';
        twdEl.value = '';
        fxNoteEl.textContent = '';
      }
      syncCurrency();
      loadRate();
    };

    /** 每個 radiogroup 只留一個 Tab 停點：選中的那顆，沒選就第一顆 */
    const syncTabStops = () => {
      root.querySelectorAll<HTMLElement>('[role="radiogroup"]').forEach((g) => {
        const radios = [...g.querySelectorAll<HTMLElement>('[role="radio"]')];
        const current = radios.find((r) => r.classList.contains('is-active')) || radios[0];
        radios.forEach((r) => (r.tabIndex = r === current ? 0 : -1));
      });
    };

    const setActive = (group: string, attr: string, value: string | null) => {
      root.querySelectorAll<HTMLElement>(`${group} [${attr}]`).forEach((b) => {
        const on = b.getAttribute(attr) === value;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-checked', String(on));
      });
      syncTabStops();
    };

    /**
     * 依種類切換欄位：入金不需要分類與付款方式。
     * 負數只有調整（金額旁 ➕／➖）和退款用得到；退款容易誤按，收在「更多」的勾選框，勾了金額下方會提示
     */
    const syncKind = () => {
      root.querySelectorAll<HTMLElement>('[data-only="expense"]').forEach((el) => (el.hidden = kind !== 'expense'));
      $('#adv-lf-who-label').textContent = kind === 'deposit' ? '誰入金' : kind === 'adjust' ? '跟誰有關（選填）' : '誰付的';
      signBtn.hidden = kind !== 'adjust';
      if (kind === 'deposit') negative = false;
      signBtn.textContent = negative ? '➖ 減少' : '➕ 增加';
      signBtn.classList.toggle('is-active', negative);
      signBtn.setAttribute('aria-pressed', String(negative));
      refundEl.checked = kind === 'expense' && negative;
      $('#adv-lf-refund-note').hidden = !refundEl.checked;
      syncCurrency();
      syncMoreSummary();
    };

    /** 「更多」收起來時也看得到選了什麼 */
    const syncMoreSummary = () => {
      const parts = [
        placeId != null ? placeById.get(placeId)?.name : null,
        tripEl.value ? opts.trips.find((t) => t.slug === tripEl.value)?.title : null,
        refundEl.checked ? '↩️ 退款' : null,
      ].filter(Boolean);
      $('#adv-lf-more-sum').textContent = parts.length ? `：${parts.join('、')}` : '';
    };

    const renderPicked = () => {
      const place = placeId != null ? placeById.get(placeId) : undefined;
      pickedEl.innerHTML = place ? `<button type="button" class="adv-ach-place" data-unpick>${esc(place.name)} ✕</button>` : '';
      searchEl.hidden = !!place;
      syncMoreSummary();
    };
    const placeHits = () => {
      const q = searchEl.value.trim().toLowerCase();
      return q ? opts.places.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 8) : [];
    };
    const renderResults = () => {
      resultsEl.innerHTML = placeHits()
        .map((p) => `<button type="button" class="adv-ach-place" data-pick="${p.id}">＋ ${esc(p.name)}${p.area ? ` <small>${esc(p.area)}</small>` : ''}</button>`)
        .join('');
    };
    const pickPlace = (id: number) => {
      placeId = id;
      searchEl.value = '';
      resultsEl.innerHTML = '';
      renderPicked();
      if (!category && kind === 'expense') {
        category = placeCategory(id);
        setActive('.adv-ledger-cats', 'data-cat', category);
        syncDrink();
      }
    };

    const clearError = () => {
      errorEl.style.display = 'none';
    };
    /** 錯誤寫在固定的底部列（一定看得到），並把焦點移到要補的那一格 */
    const fail = (msg: string, focusEl?: HTMLElement | null) => {
      errorEl.style.display = 'block';
      errorEl.textContent = msg;
      focusEl?.focus();
      focusEl?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    };

    /** 選了某一組的某個值；方向鍵與點擊共用 */
    const choose = (btn: HTMLElement) => {
      if (btn.dataset.kind) {
        kind = btn.dataset.kind as LedgerKind;
        setActive('#adv-lf-kinds', 'data-kind', kind);
        syncKind();
      } else if (btn.dataset.cat) {
        category = btn.dataset.cat;
        setActive('.adv-ledger-cats', 'data-cat', category);
        syncDrink();
      } else if (btn.dataset.who) {
        paidBy = btn.dataset.who as Identity;
        setActive('#adv-lf-who', 'data-who', paidBy);
      } else if (btn.dataset.method) {
        method = btn.dataset.method as LedgerMethod;
        setActive('#adv-lf-method', 'data-method', method);
      } else if (btn.dataset.date) {
        dateEl.value = btn.dataset.date;
        setActive('#adv-lf-quickdate', 'data-date', btn.dataset.date);
      }
      clearError();
    };

    root.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement;
      const radioBtn = t.closest<HTMLElement>('[role="radio"]');
      if (radioBtn) {
        // 「調整」不一定屬於誰：再點一次已選的人就取消
        if (kind === 'adjust' && radioBtn.dataset.who && radioBtn.dataset.who === paidBy) {
          paidBy = null;
          setActive('#adv-lf-who', 'data-who', null);
          return;
        }
        choose(radioBtn);
        return;
      }
      const recentBtn = t.closest<HTMLElement>('[data-recent]');
      if (recentBtn) {
        const e = recent.find((r) => r.id === Number(recentBtn.dataset.recent));
        if (!e) return;
        if ((e.orig_currency || '') !== currency) setCurrency(e.orig_currency || '');
        amountEl.value = String(e.orig_currency && e.orig_amount != null ? Number(e.orig_amount) : e.amount);
        recalcTwd();
        noteEl.value = e.note || '';
        category = e.category;
        method = e.method;
        placeId = e.place_id;
        setActive('.adv-ledger-cats', 'data-cat', category);
        setActive('#adv-lf-method', 'data-method', method);
        syncDrink();
        renderPicked();
        clearError();
        // 帶入後通常只差改金額：選起來，直接打新數字或按 Enter
        amountEl.focus();
        amountEl.select();
        return;
      }
      if (t.closest('[data-unpick]')) {
        placeId = null;
        renderPicked();
        searchEl.focus();
        return;
      }
      const pick = t.closest<HTMLElement>('[data-pick]');
      if (pick) pickPlace(Number(pick.dataset.pick));
    });

    signBtn.addEventListener('click', () => {
      negative = !negative;
      syncKind();
    });
    refundEl.addEventListener('change', () => {
      negative = refundEl.checked;
      syncKind();
    });
    searchEl.addEventListener('input', renderResults);
    tripEl.addEventListener('change', syncMoreSummary);
    dateEl.addEventListener('change', () => setActive('#adv-lf-quickdate', 'data-date', dateEl.value));
    amountEl.addEventListener('input', () => {
      clearError();
      if (currency) recalcTwd();
    });
    curEl.addEventListener('change', () => setCurrency(curEl.value));
    rateEl.addEventListener('input', recalcTwd);
    // 直接改台幣（例如照帳單的實際扣款）時反算匯率
    twdEl.addEventListener('input', () => {
      const orig = Math.abs(parseAmount(amountEl.value));
      const twd = parseAmount(twdEl.value);
      if (orig && twd) rateEl.value = String(Number((twd / orig).toFixed(4)));
    });

    let done = false;
    const finish = (result: ExpenseModalResult) => {
      if (done) return;
      done = true;
      document.removeEventListener('keydown', onKey, true);
      close();
      resolve(result);
    };

    const submit = (again: boolean) => {
      const sign = negative ? -1 : 1;
      const isFx = kind === 'expense' && !!currency;
      // 支出、入金照正數存（直覺打「-120」記支出也不會變成退款），只有調整可以直接打負數
      const typed = parseAmount(amountEl.value);
      const raw = kind === 'adjust' ? typed : Math.abs(typed);
      if (!raw) return fail(isFx ? '外幣金額要填一個不是 0 的數字' : '金額要填一個不是 0 的數字', amountEl);
      const amount = (isFx ? Math.round(Math.abs(parseAmount(twdEl.value))) : Math.round(raw)) * sign;
      if (!amount) return fail(isFx ? '台幣金額要填（填了匯率會自動算）' : '金額要填一個不是 0 的數字', isFx ? rateEl : amountEl);
      const origAmount = isFx ? (Math.round(Math.abs(raw) * 100) / 100) * sign : null;
      if (kind === 'expense' && !category) {
        return fail('選一個分類', root.querySelector<HTMLElement>('.adv-ledger-cats [role="radio"]'));
      }
      if (kind !== 'adjust' && !paidBy) {
        return fail(kind === 'deposit' ? '選一下是誰入金' : '選一下是誰付的', root.querySelector<HTMLElement>('#adv-lf-who [role="radio"]'));
      }
      if (!dateEl.value) return fail('日期不能空白', dateEl);

      const expense = kind === 'expense';
      finish({
        action: 'save',
        again: again && !opts.existing,
        input: {
          spent_on: dateEl.value,
          kind,
          amount,
          category: expense ? category : null,
          method: expense ? method : 'account',
          paid_by: paidBy,
          note: noteEl.value.trim() || null,
          place_id: expense ? placeId : null,
          trip_slug: expense ? tripEl.value || null : null,
          // 欄位藏起來時保留原值，之後打開 ✨ 不會把舊資料洗掉
          is_special: !expense ? false : LEDGER_SHOW_SPECIAL ? $<HTMLInputElement>('#adv-lf-special').checked : base.is_special ?? false,
          is_drink: expense && drinkEl.checked,
          orig_amount: origAmount,
          orig_currency: isFx ? currency : null,
        },
      });
    };

    /** 方向鍵在 radiogroup 內移動並選取；分類是 4 欄格子，上下一次跳一列 */
    const moveInGroup = (btn: HTMLElement, key: string): boolean => {
      const group = btn.closest<HTMLElement>('[role="radiogroup"]');
      if (!group) return false;
      const radios = [...group.querySelectorAll<HTMLElement>('[role="radio"]')];
      const cols = Number(group.dataset.cols) || radios.length;
      const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols, Home: -radios.length, End: radios.length };
      if (!(key in steps)) return false;
      const i = radios.indexOf(btn);
      const next = radios[Math.max(0, Math.min(radios.length - 1, i + steps[key]))];
      if (next && next !== btn) {
        choose(next);
        next.focus();
      }
      return true;
    };

    const onKey = (ev: KeyboardEvent) => {
      // 注音／倉頡選字時的 Enter 是確認文字，不是送出
      if (ev.isComposing || ev.keyCode === 229) return;
      const t = ev.target as HTMLElement;

      if (ev.key === 'Escape') {
        ev.preventDefault();
        if (searchEl.value) {
          searchEl.value = '';
          renderResults();
          return;
        }
        finish(null);
        return;
      }

      if (t.getAttribute('role') === 'radio' && moveInGroup(t, ev.key)) {
        ev.preventDefault();
        return;
      }

      if (ev.key !== 'Enter') return;
      // 地點搜尋框：Enter 選第一個結果，不送出
      if (t === searchEl && placeHits().length) {
        ev.preventDefault();
        pickPlace(placeHits()[0].id);
        return;
      }
      // 取消、刪除、帶入、展開「更多」這些按鈕照原本行為（Enter＝按下去）
      if (t.matches('button:not([role="radio"]):not(#adv-lf-submit):not(#adv-lf-again), summary')) return;
      ev.preventDefault();
      submit(ev.shiftKey || t.id === 'adv-lf-again');
    };
    // 掛在 document 的捕獲階段：焦點在表單任何地方（包括剛點完空白處）Enter／Esc 都有效
    document.addEventListener('keydown', onKey, true);

    $('#adv-lf-cancel').addEventListener('click', () => finish(null));
    root.querySelector('#adv-lf-delete')?.addEventListener('click', () => finish({ action: 'delete' }));
    root.querySelector('#adv-lf-again')?.addEventListener('click', () => submit(true));
    $('#adv-lf-submit').addEventListener('click', () => submit(false));
    // 點背景關閉（openModal 已經移除畫面），這裡補上拿掉鍵盤監聽、回傳取消
    root.addEventListener('click', (ev) => {
      if (ev.target === root) finish(null);
    });

    syncKind();
    syncTabStops();
    renderPicked();
    // 修改外幣帳：匯率由存的金額反算，不重查；新的一筆（「再記一筆」沿用幣別）才查今天的匯率
    if (currency && opts.existing && baseOrig && baseTwd) {
      rateEl.value = String(Number((baseTwd / baseOrig).toFixed(4)));
      fxNoteEl.textContent = '核對帳單後，把台幣改成實際扣款';
    } else if (currency) {
      loadRate();
    }
    // 直接聚焦，不要包 setTimeout：iOS 只在使用者點擊的同一輪才肯叫出鍵盤
    if (!opts.existing) amountEl.focus();
  });
}

// ───────────────────────── 改帳紀錄 ─────────────────────────

/**
 * 最近的修改、刪除、復原（新到舊）。刪掉、而且還沒復原的帳有「↩️ 復原」；
 * 只勾核對的紀錄很多，預設藏起來。onRestore 成功回傳 true，視窗就關掉讓呼叫端重讀
 */
export function openLedgerHistoryModal(
  history: LedgerHistory[],
  entries: LedgerEntry[],
  places: PlaceEntry[],
  trips: Trip[],
  onRestore: (historyId: number) => Promise<boolean>
): void {
  const ctx: HistoryContext = {
    placeById: new Map(places.map((p) => [p.id, p])),
    tripBySlug: new Map(trips.map((t) => [t.slug, t])),
  };
  const alive = new Set(entries.map((e) => e.id));
  const onlyChecks = (h: LedgerHistory) =>
    h.op === 'update' && !!h.old_row && !!h.new_row && HISTORY_FIELDS.every(([k]) => String(h.old_row?.[k] ?? '') === String(h.new_row?.[k] ?? ''));
  let showChecks = false;

  const { root, close } = openModal(`
    <h3>🕘 改帳紀錄</h3>
    <p class="adv-modal-hint">最近 ${history.length} 次修改與刪除。刪掉的帳可以復原；改錯的帳點流水那筆照舊值改回來。</p>
    <label class="adv-ledger-special"><input type="checkbox" id="adv-lh-checks" /> 也顯示勾核對／已轉回</label>
    <ul class="adv-ledger-hist" id="adv-lh-list"></ul>
    <div class="adv-modal-error" id="adv-lh-error" style="display:none;"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lh-close">關閉</button>
    </div>
  `);

  const listEl = root.querySelector('#adv-lh-list') as HTMLElement;
  const render = () => {
    const shown = history.filter((h) => showChecks || !onlyChecks(h));
    listEl.innerHTML = shown.length
      ? shown.map((h) => historyItemHTML(h, ctx, { withTitle: true, restorable: h.op === 'delete' && !alive.has(h.entry_id) })).join('')
      : '<li class="adv-empty">還沒有修改或刪除的紀錄</li>';
  };

  root.querySelector('#adv-lh-checks')?.addEventListener('change', (ev) => {
    showChecks = (ev.target as HTMLInputElement).checked;
    render();
  });
  listEl.addEventListener('click', async (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-restore]');
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    if (await onRestore(Number(btn.dataset.restore))) {
      close();
      return;
    }
    btn.disabled = false;
    const err = root.querySelector('#adv-lh-error') as HTMLElement;
    err.style.display = 'block';
    err.textContent = '復原失敗';
  });
  root.querySelector('#adv-lh-close')?.addEventListener('click', close);
  render();
}

// ───────────────────────── 管理分類 ─────────────────────────

export interface LedgerCategoryHandlers {
  /** 回傳 null 代表成功，否則是要顯示的錯誤訊息；成功時呼叫端要先重讀分類再 resolve */
  save: (key: string | null, input: Required<LedgerCategoryConfig>) => Promise<string | null>;
  remove: (key: string) => Promise<string | null>;
  reorder: (keys: string[]) => Promise<string | null>;
}

/**
 * 新增、改名、換 emoji／顏色、隱藏、排序；代號建立後不變，所以改名後舊帳自動顯示新名稱。
 * 已經有帳的分類不能刪（回顧與上月比較會亂掉），只能隱藏
 */
export function openLedgerCategoryModal(usage: Map<string, number>, handlers: LedgerCategoryHandlers): void {
  const { root, close } = openModal(`
    <h3>管理公帳分類</h3>
    <p class="adv-modal-hint">隱藏的分類記帳時不會出現，以前記的帳照常顯示。用過的分類只能隱藏，不能刪。</p>
    <div class="adv-lcat-list" id="adv-lcat-list"></div>
    <label id="adv-lcat-form-title">新增分類</label>
    <div class="adv-lcat-form">
      <input type="text" id="adv-lcat-emoji" class="adv-lcat-form__emoji" placeholder="🧺" aria-label="emoji" />
      <input type="text" id="adv-lcat-label" placeholder="名稱，例如：寵物" aria-label="名稱" />
      <input type="color" id="adv-lcat-color" class="adv-cat-color" value="#8C6A55" aria-label="顏色" />
    </div>
    <label for="adv-lcat-budget">每月預算（選填，空白＝不設）</label>
    <input type="text" id="adv-lcat-budget" inputmode="numeric" autocomplete="off" placeholder="例如 8000" />
    <div class="adv-modal-error" id="adv-lcat-error" style="display:none;"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lcat-close">關閉</button>
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lcat-cancel-edit" hidden>取消修改</button>
      <button class="adv-modal-btn adv-modal-btn--primary" id="adv-lcat-submit">新增</button>
    </div>
  `);

  const $ = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;
  const listEl = $<HTMLElement>('#adv-lcat-list');
  const emojiEl = $<HTMLInputElement>('#adv-lcat-emoji');
  const labelEl = $<HTMLInputElement>('#adv-lcat-label');
  const colorEl = $<HTMLInputElement>('#adv-lcat-color');
  const budgetEl = $<HTMLInputElement>('#adv-lcat-budget');
  const errorEl = $<HTMLElement>('#adv-lcat-error');
  let editing: string | null = null;
  let busy = false;

  const showError = (msg: string | null) => {
    errorEl.style.display = msg ? 'block' : 'none';
    errorEl.textContent = msg || '';
  };

  const setEditing = (key: string | null) => {
    editing = key;
    const cfg = key ? LEDGER_CATEGORY[key] : null;
    emojiEl.value = cfg?.emoji || '';
    labelEl.value = cfg?.label || '';
    colorEl.value = cfg?.color || '#8C6A55';
    budgetEl.value = cfg?.budget ? String(cfg.budget) : '';
    $('#adv-lcat-form-title').textContent = cfg ? `修改「${cfg.label}」` : '新增分類';
    $('#adv-lcat-submit').textContent = cfg ? '儲存修改' : '新增';
    $('#adv-lcat-cancel-edit').hidden = !cfg;
    if (cfg) labelEl.focus();
  };

  const renderList = () => {
    const keys = Object.keys(LEDGER_CATEGORY);
    listEl.innerHTML = keys.map((key, i) => {
      const cfg = LEDGER_CATEGORY[key];
      const used = usage.get(key) || 0;
      return `
        <div class="adv-lcat-row ${cfg.hidden ? 'adv-lcat-row--hidden' : ''}" style="--cat-color:${esc(cfg.color)}">
          <span class="adv-lcat-row__emoji" aria-hidden="true">${esc(cfg.emoji)}</span>
          <span class="adv-lcat-row__label">${esc(cfg.label)}<small>${cfg.hidden ? '隱藏中・' : ''}${used ? `用了 ${used} 筆` : '還沒用過'}${cfg.budget ? `・預算 ${money(cfg.budget)}／月` : ''}</small></span>
          <button type="button" class="adv-lcat-btn" data-move="-1" data-key="${esc(key)}" ${i === 0 ? 'disabled' : ''} aria-label="往前">↑</button>
          <button type="button" class="adv-lcat-btn" data-move="1" data-key="${esc(key)}" ${i === keys.length - 1 ? 'disabled' : ''} aria-label="往後">↓</button>
          <button type="button" class="adv-lcat-btn" data-toggle="${esc(key)}" aria-label="${cfg.hidden ? '顯示' : '隱藏'}">${cfg.hidden ? '顯示' : '隱藏'}</button>
          <button type="button" class="adv-lcat-btn" data-edit="${esc(key)}" aria-label="修改">✏️</button>
          ${used ? '' : `<button type="button" class="adv-lcat-btn" data-del="${esc(key)}" aria-label="刪除">🗑️</button>`}
        </div>`;
    }).join('');
  };

  /** 每次只送一個請求，送完重畫清單 */
  const run = async (task: () => Promise<string | null>) => {
    if (busy) return false;
    busy = true;
    showError(null);
    const err = await task();
    busy = false;
    showError(err);
    renderList();
    return !err;
  };

  listEl.addEventListener('click', async (ev) => {
    const t = ev.target as HTMLElement;
    const btn = t.closest<HTMLButtonElement>('button');
    if (!btn || btn.disabled) return;
    const keys = Object.keys(LEDGER_CATEGORY);

    if (btn.dataset.move) {
      const i = keys.indexOf(btn.dataset.key || '');
      const j = i + Number(btn.dataset.move);
      [keys[i], keys[j]] = [keys[j], keys[i]];
      await run(() => handlers.reorder(keys));
    } else if (btn.dataset.toggle) {
      const key = btn.dataset.toggle;
      const cfg = LEDGER_CATEGORY[key];
      await run(() => handlers.save(key, { emoji: cfg.emoji, label: cfg.label, color: cfg.color, hidden: !cfg.hidden, budget: cfg.budget ?? null }));
    } else if (btn.dataset.edit) {
      setEditing(btn.dataset.edit);
    } else if (btn.dataset.del) {
      const key = btn.dataset.del;
      if (editing === key) setEditing(null);
      await run(() => handlers.remove(key));
    }
  });

  $('#adv-lcat-submit').addEventListener('click', async () => {
    const label = labelEl.value.trim();
    if (!label) return showError('名稱不能空白');
    const duplicate = Object.entries(LEDGER_CATEGORY).some(([k, c]) => c.label === label && k !== editing);
    if (duplicate) return showError('已經有同名的分類');
    const hidden = editing ? !!LEDGER_CATEGORY[editing]?.hidden : false;
    const budget = Math.round(parseAmount(budgetEl.value));
    if (budget < 0) return showError('預算不能是負數');
    const ok = await run(() => handlers.save(editing, { emoji: emojiEl.value.trim() || '🏷️', label, color: colorEl.value, hidden, budget: budget || null }));
    if (ok) setEditing(null);
  });
  $('#adv-lcat-cancel-edit').addEventListener('click', () => setEditing(null));
  $('#adv-lcat-close').addEventListener('click', close);

  renderList();
}
