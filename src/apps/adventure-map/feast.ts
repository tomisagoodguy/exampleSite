/**
 * 🥂 吃大餐：平常日或過節 → 類型 → 每人預算，跟 LINE 打「吃大餐」同一套，符合的店一次列完。
 * 規則從 line-webhook/feast-rules 直接 import，網頁只負責讀資料和畫面
 */
import { esc, openModal } from './ui';
import { fetchFeastLearned, fetchFeastListed, fetchFeastShops } from './supabase';
import {
  BUDGETS,
  BUDGET_ORDER,
  EXPLORE_TEXT,
  FEAST_FAILED,
  FEAST_KINDS,
  FEAST_KIND_ORDER,
  FEAST_LEARN_FAILED,
  FEAST_REACTION_ORDER,
  FEAST_TITLE,
  FEAST_HOME,
  ANY_DAY,
  daysLeftText,
  feastDates,
  feastDay,
  feastDistanceText,
  holidayNote,
  isBudget,
  isFeastKind,
  isFeastReaction,
  kindPickLabel,
  missingNote,
  pickFeast,
  reactionLabel,
  reactionsFor,
  type Budget,
  type FeastKindPick,
  type FeastLearned,
  type FeastListed,
  type FeastOrigin,
  type FeastPick,
  type FeastReaction,
  type FeastReactionRow,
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
  /** 按一下回饋；回傳這家店目前全部的回饋，沒存成回 null（訊息由呼叫端跳） */
  react: (pick: FeastPick, reaction: FeastReaction) => Promise<FeastReactionRow[] | null>;
}

const chip = (attr: string, value: string, label: string, active: boolean) =>
  `<button type="button" class="adv-guide-season${active ? ' is-active' : ''}" ${attr}="${esc(value)}" aria-pressed="${active}">${esc(label)}</button>`;
const hint = (s: string) => `<p class="adv-modal-hint">${esc(s)}</p>`;

/** 四種狀態各一顆，按過的人名寫在按鈕上 */
const reactHtml = (p: FeastPick): string =>
  FEAST_REACTION_ORDER.map((r) => {
    const who = Object.keys(p.reactions).filter((x) => p.reactions[x] === r);
    return `<button type="button" class="adv-guide-season${who.length ? ' is-active' : ''}" data-feast-react="${r}" data-feast-key="${esc(p.keys[0])}">${esc(reactionLabel(r))}${who.length ? `<small>${esc(who.join('、'))}</small>` : ''}</button>`;
  }).join('');

function pickHtml(p: FeastPick, no: number, origin: FeastOrigin): string {
  const far = feastDistanceText(p.km, origin);
  const links = p.sources.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join('・');
  return `<li class="adv-ff-item adv-feast-item" data-feast-no="${no}">
    ${p.explore ? `<div class="adv-feast-explore">${esc(EXPLORE_TEXT)}</div>` : ''}
    <div class="adv-feast-name">${no}. ${esc(p.name)}</div>
    <div class="adv-ff-meta">${esc([p.area, p.kinds.map((k) => FEAST_KINDS[k]).join('・')].filter(Boolean).join('｜'))}</div>
    ${far ? `<div class="adv-ff-meta">${esc(far)}</div>` : ''}
    ${p.badges.length ? `<div class="adv-ff-badges">${esc(p.badges.join('・'))}</div>` : ''}
    <div class="adv-feast-price">💰 ${esc(p.price)}</div>
    ${p.reason ? `<p class="adv-feast-reason">${esc(p.reason)}</p>` : ''}
    ${p.buzz ? `<div class="adv-ff-meta">💬 ${esc(p.buzz)}（討論量，不是評分）</div>` : ''}
    ${p.closedText ? `<div class="adv-ff-meta">🗓️ ${esc(p.closedText)}</div>` : ''}
    ${p.closedUnknown ? '<div class="adv-ff-hours is-warn">公休日沒確認，訂位時問一下</div>' : ''}
    <div class="adv-feast-actions">
      ${p.phone ? `<a class="adv-modal-btn adv-modal-btn--primary" href="tel:${esc(p.phone.replace(/\D/g, ''))}">📞 訂位 ${esc(p.phone)}</a>` : ''}
      <a class="adv-modal-btn adv-modal-btn--ghost" href="${esc(p.url)}" target="_blank" rel="noopener">📍 地圖</a>
    </div>
    <div class="adv-feast-react" role="group" aria-label="${esc(p.name)}：你們覺得呢">${reactHtml(p)}</div>
    <div class="adv-ff-meta adv-ff-sources">來源：${links}${p.checkedAt ? `｜${esc(p.checkedAt)} 查的，訂位時再確認` : ''}</div>
  </li>`;
}

export function openFeast(opts: FeastOptions): void {
  let saved = opts.saved;
  let dates = feastDates(opts.occasions, saved, opts.today);
  let dateKey: string | null = dates.some((d) => d.key === opts.dateKey) ? (opts.dateKey as string) : null;
  /** 「其他日子」自己挑的日期；有值時蓋過 dateKey */
  let custom: string | null = null;
  let kind: FeastKindPick = 'all';
  let budget: Budget = 'any';
  /** undefined＝還在讀，null＝讀不到 */
  let shops: FeastShop[] | null | undefined;
  let listed: FeastListed[] | null | undefined;
  let learned: FeastLearned | null | undefined;
  /** 畫面上的店，按回饋時用鍵找回來 */
  let shown = new Map<string, FeastPick>();
  /** 距離起點；按「從我這裡算」才向瀏覽器要定位，只存在這次打開的視窗 */
  let origin: FeastOrigin = FEAST_HOME;
  let locating = false;

  const { root, close } = openModal(`
    <h3>${FEAST_TITLE}</h3>
    ${hint('平常日、過節都能挑，跟 LINE 打「吃大餐」同一套。')}
    <label>哪一天吃</label>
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
      chip('data-feast-date', '', ANY_DAY, !custom && !dateKey) +
      dates
        .map((d) => chip('data-feast-date', d.key, `${d.emoji} ${d.label} ${feastDay(d.date)}・${daysLeftText(d.daysLeft)}`, !custom && d.key === dateKey))
        .join('');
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
    if (shops === undefined || listed === undefined || learned === undefined) {
      box.innerHTML = hint('找店中…');
      return;
    }
    if (!shops && !listed) {
      box.innerHTML = `${hint(FEAST_FAILED)}<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-retry>🔄 再試一次</button></div>`;
      return;
    }
    const date = currentDate();
    const r = pickFeast(shops ?? [], listed ?? [], { kind, budget, date, origin }, learned ?? undefined);
    const all = [...r.picks, ...r.unknownPrice];
    shown = new Map([...all, ...r.hidden].map((p) => [p.keys[0], p]));
    const summary = r.picks.length
      ? `符合的有 ${r.picks.length} 家${r.unknownPrice.length ? `，另外 ${r.unknownPrice.length} 家價格沒查到排後面` : ''}`
      : `沒有符合的店${budget === 'any' ? '，換個類型看看' : ''}${all.length ? `；下面 ${all.length} 家價格沒查到，先給你參考` : ''}`;
    const notes = [
      missingNote(Boolean(shops), Boolean(listed)),
      learned ? null : FEAST_LEARN_FAILED,
      holidayNote(date),
      r.closed.length ? `那天公休，先拿掉：${r.closed.join('、')}` : null,
    ].filter((n): n is string => Boolean(n));
    box.innerHTML = `
      <p class="adv-ff-head"><b>${esc([date ? feastDay(date) : ANY_DAY, kindPickLabel(kind), BUDGETS[budget].label].filter(Boolean).join('・'))}</b><br>${esc(summary)}</p>
      ${notes.map(hint).join('')}
      <p class="adv-modal-hint">📍 距離從${esc(origin.label)}算（直線）${origin === FEAST_HOME ? ` <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-feast-locate${locating ? ' disabled' : ''}>${locating ? '定位中…' : '📍 從我這裡算'}</button>` : ''}</p>
      ${!r.picks.length && budget !== 'any' ? '<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" data-feast-any>💰 不限預算</button></div>' : ''}
      ${all.length ? `<ol class="adv-ff-list">${all.map((p, i) => pickHtml(p, i + 1, origin)).join('')}</ol>` : ''}
      ${r.hidden.length ? `<details class="adv-ff-onelist" id="adv-feast-hidden"><summary class="adv-modal-hint">👎 不要的店 ${r.hidden.length} 家</summary>${hint('再按一次 👎 就會放回來。')}<ul class="adv-ff-list">${r.hidden.map((p) => `<li class="adv-ff-item adv-feast-item"><div class="adv-feast-name">${esc(p.name)}</div><div class="adv-feast-react" role="group" aria-label="${esc(p.name)}">${reactHtml(p)}</div></li>`).join('')}</ul></details>` : ''}`;
  };

  const load = async () => {
    shops = undefined;
    listed = undefined;
    learned = undefined;
    renderResults();
    const orNull = <T>(label: string, p: Promise<T>): Promise<T | null> =>
      p.catch((err: unknown) => {
        console.error(`吃大餐：${label}讀取失敗`, err);
        return null;
      });
    const [a, b, c] = await Promise.all([
      orNull('精選店', fetchFeastShops()),
      orNull('米其林名單', fetchFeastListed()),
      orNull('回饋', fetchFeastLearned()),
    ]);
    shops = a;
    listed = b;
    learned = c;
    renderResults();
  };

  /** 那張卡馬上更新，順序等換條件或重開才重排，免得畫面跳走；沒存成就維持原樣 */
  const react = async (button: HTMLElement, key: string, reaction: FeastReaction) => {
    const pick = shown.get(key);
    const group = button.closest<HTMLElement>('.adv-feast-react');
    if (!pick || !group || group.dataset.busy) return;
    group.dataset.busy = '1';
    const after = await opts.react(pick, reaction);
    delete group.dataset.busy;
    if (!after) return;
    const next = { ...pick, reactions: reactionsFor(pick.keys, after) };
    shown.set(key, next);
    group.innerHTML = reactHtml(next);
    group.querySelector<HTMLElement>(`[data-feast-react="${reaction}"]`)?.focus({ preventScroll: true });
    group.closest('.adv-feast-item')?.classList.toggle('is-noped', Object.values(next.reactions).includes('nope'));
    if (learned) learned = { ...learned, reactions: [...learned.reactions.filter((r) => !pick.keys.includes(r.shop_key)), ...after] };
    // 類型喜好由資料庫算，重讀後下次排序就用新的；讀不到就先沿用舊的
    fetchFeastLearned()
      .then((fresh) => (learned = fresh))
      .catch((err: unknown) => console.warn('吃大餐：回饋重讀失敗', err));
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
    if (!dates.some((d) => d.key === dateKey)) dateKey = null;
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

  const locate = () => {
    if (locating) return;
    if (!navigator.geolocation) return void (el('results').insertAdjacentHTML('afterbegin', hint('這個瀏覽器拿不到定位，先從士林站算')));
    locating = true;
    renderResults();
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        locating = false;
        origin = { lat: pos.coords.latitude, lng: pos.coords.longitude, label: '你' };
        renderResults();
      },
      (err) => {
        locating = false;
        console.warn('吃大餐：定位失敗', err.message);
        renderResults();
        el('results').insertAdjacentHTML('afterbegin', hint('沒拿到定位，先從士林站算'));
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  };

  customInput.addEventListener('change', () => {
    custom = customInput.value && customInput.value >= opts.today ? customInput.value : null;
    renderChoices();
    renderResults();
  });

  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    const d = b.dataset;
    if (d.feastKey && isFeastReaction(d.feastReact)) return void react(b, d.feastKey, d.feastReact);
    if (d.feastRemove) return void store(saved.filter((x) => x.key !== d.feastRemove));
    if (d.feastAdd !== undefined) return addDate();
    if (d.feastRetry !== undefined) return void load();
    if (d.feastLocate !== undefined) return locate();
    if (d.feastDate !== undefined) {
      dateKey = d.feastDate || null;
      custom = null;
    } else if (d.feastKind === 'all' || isFeastKind(d.feastKind)) kind = d.feastKind;
    else if (isBudget(d.feastBudget)) budget = d.feastBudget;
    else if (d.feastAny !== undefined) budget = 'any';
    else return;
    renderChoices();
    renderResults();
  });

  renderChoices();
  renderSaved();
  void load();
}
