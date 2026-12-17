/**
 * 🥂 過節大餐：選日子 → 類型 → 每人預算，跟 LINE 打「過節大餐」同一套。
 * 規則從 line-webhook/feast-rules 直接 import，網頁只負責讀資料和畫面
 */
import { esc, openModal } from './ui';
import { fetchFeastListed, fetchFeastShops } from './supabase';
import {
  BUDGETS,
  BUDGET_ORDER,
  FEAST_FAILED,
  FEAST_KINDS,
  FEAST_KIND_ORDER,
  FEAST_PAGE,
  daysLeftText,
  feastDates,
  feastDay,
  holidayNote,
  isBudget,
  isFeastKind,
  kindPickLabel,
  missingNote,
  pickFeast,
  type Budget,
  type FeastKindPick,
  type FeastListed,
  type FeastPick,
  type FeastShop,
  type SavedFeastDate,
} from '../../../supabase/functions/line-webhook/feast-rules';
import type { OccasionRow } from '../../../supabase/functions/line-webhook/ranking';

const DATES_MAX = 10;
const LABEL_MAX = 12;

export interface FeastOptions {
  occasions: OccasionRow[];
  saved: SavedFeastDate[];
  today: string;
  /** 從訂位提醒打開時先選好那一天 */
  dateKey?: string;
  /** 存起來；取消輸入密碼或存失敗回 null（失敗訊息由呼叫端跳） */
  saveDates: (dates: SavedFeastDate[]) => Promise<SavedFeastDate[] | null>;
}

const chip = (attr: string, value: string, label: string, active: boolean) =>
  `<button type="button" class="adv-guide-season${active ? ' is-active' : ''}" ${attr}="${esc(value)}" aria-pressed="${active}">${esc(label)}</button>`;
const hint = (s: string) => `<p class="adv-modal-hint">${esc(s)}</p>`;

function pickHtml(p: FeastPick, no: number): string {
  const links = p.sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join('・');
  return `<li class="adv-ff-item adv-feast-item">
    <div class="adv-feast-name">${no}. ${esc(p.name)}</div>
    <div class="adv-ff-meta">${esc([p.area, p.kinds.map((k) => FEAST_KINDS[k]).join('・')].filter(Boolean).join('｜'))}</div>
    ${p.badges.length ? `<div class="adv-ff-badges">${esc(p.badges.join('・'))}</div>` : ''}
    <div class="adv-feast-price">💰 ${esc(p.price)}</div>
    ${p.reason ? `<p class="adv-feast-reason">${esc(p.reason)}</p>` : ''}
    ${p.buzz ? `<div class="adv-ff-meta">💬 ${esc(p.buzz)}（討論量，不是評分）</div>` : ''}
    ${p.closedUnknown ? '<div class="adv-ff-hours is-warn">公休日沒確認，訂位時問一下</div>' : ''}
    <div class="adv-feast-actions">
      ${p.phone ? `<a class="adv-modal-btn adv-modal-btn--primary" href="tel:${esc(p.phone.replace(/\D/g, ''))}">📞 訂位 ${esc(p.phone)}</a>` : ''}
      <a class="adv-modal-btn adv-modal-btn--ghost" href="${esc(p.url)}" target="_blank" rel="noopener">📍 地圖</a>
    </div>
    <div class="adv-ff-meta adv-ff-sources">來源：${links}${p.checkedAt ? `｜${esc(p.checkedAt)} 查的，訂位時再確認` : ''}</div>
  </li>`;
}

export function openFeast(opts: FeastOptions): void {
  let saved = opts.saved;
  let dates = feastDates(opts.occasions, saved, opts.today);
  let dateKey: string | null = dates.some((d) => d.key === opts.dateKey) ? (opts.dateKey as string) : dates[0]?.key ?? null;
  /** 「其他日子」自己挑的日期；有值時蓋過 dateKey */
  let custom: string | null = null;
  let kind: FeastKindPick | null = null;
  let budget: Budget = 'any';
  let shown = FEAST_PAGE;
  /** undefined＝還在讀，null＝讀不到 */
  let shops: FeastShop[] | null | undefined;
  let listed: FeastListed[] | null | undefined;

  const { root, close } = openModal(`
    <h3>🥂 過節大餐</h3>
    ${hint('跟 LINE 打「過節大餐」是同一套。')}
    <label>要過哪個日子</label>
    <div class="adv-gf-toggles" id="adv-feast-dates"></div>
    <label class="adv-feast-other">📅 其他日子<input type="date" id="adv-feast-custom" min="${esc(opts.today)}"></label>
    <details class="adv-ff-onelist" id="adv-feast-manage">
      <summary class="adv-modal-hint">🎂 存生日、紀念日</summary>
      <div id="adv-feast-saved"></div>
    </details>
    <label>想吃哪一種</label>
    <div class="adv-gf-toggles" id="adv-feast-kinds"></div>
    <label>一個人的預算（未含服務費）</label>
    <div class="adv-gf-toggles" id="adv-feast-budgets"></div>
    <div class="adv-tp-results" id="adv-feast-results" aria-live="polite"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-feast-close">關閉</button>
    </div>
  `);
  root.querySelector('.adv-modal')?.classList.add('adv-modal--planner');
  const el = (id: string) => root.querySelector(`#adv-feast-${id}`) as HTMLElement;
  const customInput = el('custom') as HTMLInputElement;
  el('close').addEventListener('click', close);

  const currentDate = () => custom ?? dates.find((d) => d.key === dateKey)?.date ?? null;

  const renderChoices = () => {
    el('dates').innerHTML =
      dates
        .map((d) => chip('data-feast-date', d.key, `${d.emoji} ${d.label} ${feastDay(d.date)}・${daysLeftText(d.daysLeft)}`, !custom && d.key === dateKey))
        .join('') || hint('節日這次沒讀到，直接在下面選日期。');
    customInput.value = custom ?? '';
    const kinds: FeastKindPick[] = ['all', ...FEAST_KIND_ORDER];
    el('kinds').innerHTML = kinds.map((k) => chip('data-feast-kind', k, kindPickLabel(k), k === kind)).join('');
    el('budgets').innerHTML = BUDGET_ORDER.map((b) => chip('data-feast-budget', b, BUDGETS[b].label, b === budget)).join('');
  };

  const renderSaved = (error = '') => {
    const rows = saved
      .map(
        (d) => `<li><span>${esc(d.label)}　${esc(d.md.replace('-', '/'))}</span>
          <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-remove="${esc(d.key)}" aria-label="刪除 ${esc(d.label)}">刪除</button></li>`
      )
      .join('');
    el('saved').innerHTML = `
      ${hint('⚠️ 存在這裡兩個人都看得到，每年會自動算下一次。')}
      ${rows ? `<ul class="adv-feast-saved">${rows}</ul>` : ''}
      <div class="adv-feast-add">
        <input type="text" id="adv-feast-label" maxlength="${LABEL_MAX}" placeholder="例如：生日" aria-label="名稱">
        <input type="date" id="adv-feast-md" aria-label="日期（年份不用管）">
        <button type="button" class="adv-modal-btn adv-modal-btn--primary" data-feast-add>存起來</button>
      </div>
      <p class="adv-feast-error" role="alert">${esc(error)}</p>`;
  };

  const renderResults = () => {
    const box = el('results');
    if (!kind) {
      box.innerHTML = hint('選一種想吃的，或點「都可以」。');
      return;
    }
    if (shops === undefined || listed === undefined) {
      box.innerHTML = hint('找店中…');
      return;
    }
    if (!shops && !listed) {
      box.innerHTML = `${hint(FEAST_FAILED)}<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-retry>🔄 再試一次</button></div>`;
      return;
    }
    const date = currentDate();
    const r = pickFeast(shops ?? [], listed ?? [], { kind, budget, date });
    const all = [...r.picks, ...r.unknownPrice];
    const summary = r.picks.length
      ? `符合的有 ${r.picks.length} 家${r.unknownPrice.length ? `，另外 ${r.unknownPrice.length} 家價格沒查到排後面` : ''}`
      : `沒有符合的店${budget === 'any' ? '，換個類型看看' : ''}${all.length ? `；下面 ${all.length} 家價格沒查到，先給你參考` : ''}`;
    const notes = [
      missingNote(Boolean(shops), Boolean(listed)),
      holidayNote(date),
      r.closed.length ? `那天公休，先拿掉：${r.closed.join('、')}` : null,
    ].filter((n): n is string => Boolean(n));
    box.innerHTML = `
      <p class="adv-ff-head"><b>${esc([date ? feastDay(date) : '', kindPickLabel(kind), BUDGETS[budget].label].filter(Boolean).join('・'))}</b><br>${esc(summary)}</p>
      ${notes.map(hint).join('')}
      ${!r.picks.length && budget !== 'any' ? '<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" data-feast-any>💰 不限預算</button></div>' : ''}
      ${all.length ? `<ol class="adv-ff-list">${all.slice(0, shown).map((p, i) => pickHtml(p, i + 1)).join('')}</ol>` : ''}
      ${shown < all.length ? `<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-more>再看 ${Math.min(FEAST_PAGE, all.length - shown)} 家</button></div>` : ''}`;
  };

  const load = async () => {
    shops = undefined;
    listed = undefined;
    renderResults();
    const orNull = <T>(label: string, p: Promise<T>): Promise<T | null> =>
      p.catch((err: unknown) => {
        console.error(`過節大餐：${label}讀取失敗`, err);
        return null;
      });
    const [a, b] = await Promise.all([orNull('精選店', fetchFeastShops()), orNull('米其林名單', fetchFeastListed())]);
    shops = a;
    listed = b;
    renderResults();
  };

  /** 存失敗就停在原本的清單，訊息寫在表單下面 */
  const store = async (next: SavedFeastDate[]) => {
    const done = await opts.saveDates(next);
    if (!done) {
      renderSaved('沒存成功，原本的日子還在，再試一次');
      return;
    }
    saved = done;
    dates = feastDates(opts.occasions, saved, opts.today);
    if (!dates.some((d) => d.key === dateKey)) dateKey = dates[0]?.key ?? null;
    renderSaved();
    renderChoices();
    renderResults();
  };

  const addDate = () => {
    const label = (el('label') as HTMLInputElement).value.trim();
    const day = (el('md') as HTMLInputElement).value;
    if (!label || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return renderSaved('名稱和日期都要填');
    if (saved.length >= DATES_MAX) return renderSaved(`最多存 ${DATES_MAX} 個日子`);
    void store([...saved, { key: `d${Date.now().toString(36)}`, label, md: day.slice(5) }]);
  };

  customInput.addEventListener('change', () => {
    custom = customInput.value && customInput.value >= opts.today ? customInput.value : null;
    shown = FEAST_PAGE;
    renderChoices();
    renderResults();
  });

  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    const d = b.dataset;
    if (d.feastRemove) return void store(saved.filter((x) => x.key !== d.feastRemove));
    if (d.feastAdd !== undefined) return addDate();
    if (d.feastRetry !== undefined) return void load();
    if (d.feastMore !== undefined) {
      shown += FEAST_PAGE;
      return renderResults();
    }
    if (d.feastDate) {
      dateKey = d.feastDate;
      custom = null;
    } else if (d.feastKind === 'all' || isFeastKind(d.feastKind)) kind = d.feastKind;
    else if (isBudget(d.feastBudget)) budget = d.feastBudget;
    else if (d.feastAny !== undefined) budget = 'any';
    else return;
    shown = FEAST_PAGE;
    renderChoices();
    renderResults();
  });

  renderChoices();
  renderSaved();
  void load();
}
