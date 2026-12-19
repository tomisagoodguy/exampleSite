/** 「🎪 活動」分頁：分類篩選、依結束日或離我遠近排序、手動新增／刪除與一鍵收進願望清單 */
import type { EventCategory, EventEntry, EventInput } from './supabase';
import {
  EMPTY_TASTE,
  capThreads,
  eventTasteLine,
  isThreadsPick,
  placeExplore,
  sortEvents,
  THREADS_LABEL,
  type EventTaste,
} from '../../../supabase/functions/line-webhook/event-rank';
import { geocodePlace, lookupArea } from './geocode';

export type EventFilter = 'all' | EventCategory;
/** default＝精選在前再依結束日；nearby＝依離目前位置的直線距離 */
export type EventSort = 'default' | 'nearby';
export interface LatLng {
  lat: number;
  lng: number;
}

const CAT_META: Record<EventCategory, { label: string; emoji: string }> = {
  exhibition: { label: '展覽快閃', emoji: '🖼️' },
  market: { label: '市集', emoji: '🛍️' },
  season: { label: '花季限定', emoji: '🌸' },
  music: { label: '演出講座', emoji: '🎵' },
};

const FILTER_ORDER: EventFilter[] = ['all', 'exhibition', 'market', 'season', 'music'];
const INITIAL_LIMIT = 8;

let showAll = false;
/** 說明展開中的活動，重畫後保持展開 */
const openSummaries = new Set<number>();
let summaryObserver: ResizeObserver | null = null;

/** 票價篩選：all 不限／free 免費／paid 需購票（is_free 為 false 的都算需購票） */
type PriceFilter = 'all' | 'free' | 'paid';
let priceFilter: PriceFilter = 'all';
const PRICE_LABEL: Record<PriceFilter, string> = { all: '不限', free: '🆓 免費', paid: '🎫 需購票' };

/** 🧵 專區：只看 Threads 推薦的，可以跟類型、票價疊加 */
let threadsOnly = false;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

function todayTaipei(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());
}

function shortDate(date: string): string {
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

function badgeHTML(ev: EventEntry, today: string): string {
  const left = daysBetween(today, ev.end_date);
  const toStart = daysBetween(today, ev.start_date);
  if (left === 0) return '<span class="adv-ev-badge adv-ev-badge--urgent">🔥 今天結束</span>';
  if (left > 0 && left <= 7) return `<span class="adv-ev-badge adv-ev-badge--urgent">🔥 剩 ${left} 天</span>`;
  if (!isThreadsPick(ev) && (ev.featured || ev.source === 'curated')) return '<span class="adv-ev-badge adv-ev-badge--pick">⭐ 精選</span>';
  if (toStart > 0 && toStart <= 7) return `<span class="adv-ev-badge adv-ev-badge--new">🆕 ${shortDate(ev.start_date)} 開始</span>`;
  if (toStart <= 0 && toStart >= -7) return '<span class="adv-ev-badge adv-ev-badge--new">🆕 新開展</span>';
  return '';
}

function mapHref(ev: EventEntry): string | null {
  if (ev.lat != null && ev.lng != null) {
    return `https://maps.google.com/?q=${ev.lat.toFixed(5)},${ev.lng.toFixed(5)}`;
  }
  const q = [ev.venue, ev.address].filter(Boolean).join(' ').trim();
  return q ? `https://maps.google.com/?q=${encodeURIComponent(q)}` : null;
}

/** 兩點直線距離（公里，haversine） */
function distanceKm(a: LatLng, b: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** 有座標的依距離由近到遠，沒座標的保持原順序排在後面；回傳每筆的距離（沒座標為 null） */
export function sortByDistance(events: EventEntry[], origin: LatLng): { ev: EventEntry; km: number | null }[] {
  const withKm = events.map((ev) => ({
    ev,
    km: ev.lat != null && ev.lng != null ? distanceKm(origin, { lat: ev.lat, lng: ev.lng }) : null,
  }));
  const known = withKm.filter((x) => x.km != null).sort((a, b) => (a.km as number) - (b.km as number));
  return [...known, ...withKm.filter((x) => x.km == null)];
}

/** 兩人的活動喜好；index.ts 讀到後設進來，「推薦」排序與卡片小標跟 LINE「近期活動」同一套 */
let eventTaste: EventTaste = EMPTY_TASTE;
export function setEventTaste(taste: EventTaste): void {
  eventTaste = taste;
}

/** 這週末（六日；今天是週日就只有今天），跟 LINE 一樣用來加「本週末開跑」的分 */
function weekendOf(today: string): string[] {
  const d = new Date(`${today}T00:00:00Z`);
  const wd = d.getUTCDay();
  const add = (n: number) => new Date(d.getTime() + n * 86_400_000).toISOString().slice(0, 10);
  if (wd === 0) return [today];
  const sat = (6 - wd + 7) % 7;
  return [add(sat), add(sat + 1)];
}

export interface EventHandlers {
  onFilterChange: (next: EventFilter) => void;
  onSortChange: (next: EventSort) => void;
  onAddEvent: () => void;
  onDeleteEvent: (ev: EventEntry) => void;
  onSaveToIdea: (ev: EventEntry) => void;
  /** 🙅 沒興趣：跟 LINE 的按鈕一樣記成 skip，之後不再推、類似的往後排 */
  onSkip: (ev: EventEntry) => void;
}

export function renderRecentEvents(
  events: EventEntry[],
  search: string,
  filter: EventFilter,
  sort: EventSort,
  origin: LatLng | null,
  handlers: EventHandlers
): void {
  const mount = document.getElementById('adv-events-mount');
  if (!mount) return;

  const today = todayTaipei();
  const ongoing = events.filter((ev) => ev.end_date >= today).length;
  document.querySelectorAll('.adv-section-count[data-section="events"]').forEach((el) => {
    el.textContent = String(ongoing);
  });

  const q = search.trim().toLowerCase();
  const matched = events.filter((ev) => {
    if (!q) return true;
    return [ev.title, ev.venue, ev.area, ev.address, ev.summary]
      .filter(Boolean)
      .some((v) => v!.toLowerCase().includes(q));
  });

  const threadsCount = matched.filter(isThreadsPick).length;
  // 一個都沒有時按鈕會藏起來，篩選也要跟著失效，不然會卡在空清單
  const onlyThreads = threadsOnly && threadsCount > 0;
  const searched = onlyThreads ? matched.filter(isThreadsPick) : matched;

  const byCat = filter === 'all' ? searched : searched.filter((ev) => ev.category === filter);
  const priceCounts: Record<PriceFilter, number> = {
    all: byCat.length,
    free: byCat.filter((ev) => ev.is_free).length,
    paid: byCat.filter((ev) => !ev.is_free).length,
  };
  const filtered =
    priceFilter === 'all' ? byCat : byCat.filter((ev) => ev.is_free === (priceFilter === 'free'));

  const counts: Record<EventFilter, number> = {
    all: searched.length,
    exhibition: searched.filter((e) => e.category === 'exhibition').length,
    market: searched.filter((e) => e.category === 'market').length,
    season: searched.filter((e) => e.category === 'season').length,
    music: searched.filter((e) => e.category === 'music').length,
  };

  const nearby = sort === 'nearby' && origin != null;
  // 依距離排時全部列出，避免近的被「先列幾筆」截掉
  // 推薦順序：跟 LINE「近期活動」同一個分數（event-rank.ts），按過沒興趣的不列，第一頁最後一格換換口味
  const recommended = sortEvents(filtered.filter((ev) => !eventTaste.skip.has(ev.id)), today, weekendOf(today), eventTaste);
  capThreads(recommended, INITIAL_LIMIT);
  const exploreId = nearby ? null : placeExplore(recommended, eventTaste, INITIAL_LIMIT);
  const ranked: { ev: EventEntry; km: number | null }[] = nearby
    ? sortByDistance(filtered, origin)
    : recommended.map((ev) => ({ ev, km: null }));
  const visibleRows = nearby || showAll ? ranked : ranked.slice(0, INITIAL_LIMIT);
  const visible = visibleRows.map((x) => x.ev);

  const sortHTML = (['default', 'nearby'] as EventSort[])
    .map((key) => {
      const active = (key === 'nearby') === nearby;
      const label = key === 'default' ? '✨ 推薦' : '📍 離我近的';
      return `<button type="button" class="adv-ev-sort__btn${active ? ' is-active' : ''}" data-ev-sort="${key}" aria-pressed="${active}">${label}</button>`;
    })
    .join('');

  const threadsHTML = threadsCount
    ? `<button type="button" class="adv-ev-sort__btn${onlyThreads ? ' is-active' : ''}" data-ev-threads aria-pressed="${onlyThreads}">${THREADS_LABEL} ${threadsCount}</button>`
    : '';

  const chipHTML = FILTER_ORDER.map((key) => {
    const label = key === 'all' ? '全部' : `${CAT_META[key].emoji} ${CAT_META[key].label}`;
    const active = filter === key;
    return `<button type="button" class="adv-ev-chip${active ? ' is-active' : ''}" data-ev-cat="${key}" aria-pressed="${active}">${label} <span class="adv-ev-chip__cnt">${counts[key]}</span></button>`;
  }).join('');

  const priceHTML = (['all', 'free', 'paid'] as PriceFilter[])
    .map((key) => {
      const active = priceFilter === key;
      return `<button type="button" class="adv-ev-chip${active ? ' is-active' : ''}" data-ev-price="${key}" aria-pressed="${active}">${PRICE_LABEL[key]} <span class="adv-ev-chip__cnt">${priceCounts[key]}</span></button>`;
    })
    .join('');

  const rowsHTML = visibleRows.length
    ? visibleRows
        .map(({ ev, km }) => {
          const meta = CAT_META[ev.category];
          const period = ev.start_date === ev.end_date
            ? shortDate(ev.start_date)
            : `${shortDate(ev.start_date)}–${shortDate(ev.end_date)}`;
          const place = [ev.area, ev.venue].filter(Boolean).join('・') || ev.address || '雙北';
          const costTag = ev.is_free ? '🆓 免費' : ev.cost ? `🎫 ${ev.cost}` : '🎫 售票';
          const url = safeHref(ev.url);
          const mHref = mapHref(ev);
          const distTag = nearby
            ? km != null
              ? `<span class="adv-ev-dist">📏 ${km.toFixed(1)} km</span>`
              : '<span class="adv-ev-dist adv-ev-dist--unknown">📏 位置未知</span>'
            : '';
          return `
            <article class="adv-ev-item" data-ev-id="${ev.id}">
              <div class="adv-ev-item__top">
                <div class="adv-ev-item__title-wrap">
                  ${badgeHTML(ev, today)}
                  ${isThreadsPick(ev) ? `<span class="adv-ev-badge adv-ev-badge--threads">${THREADS_LABEL}</span>` : ''}
                  <span class="adv-ev-item__title">${escapeHtml(ev.title)}</span>
                </div>
                <span class="adv-ev-item__cat">${meta.emoji} ${meta.label}</span>
              </div>
              <div class="adv-ev-item__meta">
                ${distTag}
                <span>📅 ${escapeHtml(period)}</span>
                <span>📍 ${escapeHtml(place)}</span>
                <span>${ev.is_indoor ? '🏠 室內' : '☀️ 戶外'}</span>
                <span>${escapeHtml(costTag)}</span>
              </div>
              ${(() => {
                const line = eventTasteLine(ev, eventTaste, exploreId);
                return line ? `<p class="adv-ev-item__taste">${escapeHtml(line)}</p>` : '';
              })()}
              ${ev.summary ? `<p class="adv-ev-item__summary${openSummaries.has(ev.id) ? ' is-open' : ''}" id="adv-ev-sum-${ev.id}">${escapeHtml(ev.summary)}</p>
              <button type="button" class="adv-ev-item__more" data-ev-sum="${ev.id}" aria-controls="adv-ev-sum-${ev.id}" aria-expanded="${openSummaries.has(ev.id)}"${openSummaries.has(ev.id) ? '' : ' hidden'}>${openSummaries.has(ev.id) ? '收起' : '看全文'}</button>` : ''}
              <div class="adv-ev-item__actions">
                ${url ? `<a class="adv-ev-btn" href="${escapeHtml(url)}" target="_blank" rel="noopener">🔗 詳情</a>` : ''}
                ${mHref ? `<a class="adv-ev-btn" href="${escapeHtml(mHref)}" target="_blank" rel="noopener">📍 地圖</a>` : ''}
                <button type="button" class="adv-ev-btn adv-ev-btn--add" data-ev-idea="${ev.id}">➕ 收進願望</button>
                <button type="button" class="adv-ev-btn" data-ev-skip="${ev.id}" title="不再推這個，類似的往後排（跟 LINE 同一個按鈕）">🙅 沒興趣</button>
                ${ev.source !== 'iculture' ? `<button type="button" class="adv-ev-btn adv-ev-btn--del" data-ev-del="${ev.id}" aria-label="刪除活動">🗑️</button>` : ''}
              </div>
            </article>`;
        })
        .join('')
    : `<p class="adv-ev-empty">${q ? '沒有符合搜尋的近期活動' : priceFilter !== 'all' ? `這類目前沒有${priceFilter === 'free' ? '免費' : '需購票'}的活動` : '這類目前沒有活動，可以點右上「＋ 新增活動」記下來'}</p>`;

  const moreBtn =
    !nearby && filtered.length > INITIAL_LIMIT
      ? `<button type="button" class="adv-ev-more" id="adv-ev-more">${showAll ? '收起部分活動' : `展開全部 ${filtered.length} 個活動`}</button>`
      : '';

  mount.innerHTML = `
    <div class="adv-ev-body">
      <div class="adv-ev-top">
        <div class="adv-ev-sort" role="group" aria-label="活動排序">${sortHTML}</div>
        ${threadsHTML ? `<div class="adv-ev-sort" role="group" aria-label="Threads 推薦專區">${threadsHTML}</div>` : ''}
      </div>
      <div class="adv-ev-toolbar">
        <div class="adv-ev-chips" role="group" aria-label="篩選活動類型">${chipHTML}</div>
        <div class="adv-ev-chips" role="group" aria-label="篩選票價">${priceHTML}</div>
      </div>
      <div class="adv-ev-list">${rowsHTML}</div>
      ${moreBtn}
    </div>`;

  mount.querySelectorAll<HTMLButtonElement>('[data-ev-sort]').forEach((btn) => {
    btn.addEventListener('click', () => handlers.onSortChange(btn.dataset.evSort as EventSort));
  });

  mount.querySelectorAll<HTMLButtonElement>('[data-ev-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      showAll = false;
      handlers.onFilterChange(btn.dataset.evCat as EventFilter);
    });
  });

  mount.querySelectorAll<HTMLButtonElement>('[data-ev-price]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.evPrice as PriceFilter;
      priceFilter = next === priceFilter ? 'all' : next;
      showAll = false;
      renderRecentEvents(events, search, filter, sort, origin, handlers);
    });
  });

  mount.querySelector('[data-ev-threads]')?.addEventListener('click', () => {
    threadsOnly = !onlyThreads;
    showAll = false;
    renderRecentEvents(events, search, filter, sort, origin, handlers);
  });

  const newBtn = document.getElementById('adv-ev-new');
  if (newBtn) newBtn.onclick = () => handlers.onAddEvent();

  mount.querySelector('#adv-ev-more')?.addEventListener('click', () => {
    showAll = !showAll;
    renderRecentEvents(events, search, filter, sort, origin, handlers);
  });

  setupSummaryToggles(mount);

  const byId = new Map(visible.map((e) => [e.id, e]));
  mount.querySelectorAll<HTMLButtonElement>('[data-ev-idea]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ev = byId.get(Number(btn.dataset.evIdea));
      if (ev) handlers.onSaveToIdea(ev);
    });
  });
  mount.querySelectorAll<HTMLButtonElement>('[data-ev-skip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ev = byId.get(Number(btn.dataset.evSkip));
      if (ev) handlers.onSkip(ev);
    });
  });
  mount.querySelectorAll<HTMLButtonElement>('[data-ev-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ev = byId.get(Number(btn.dataset.evDel));
      if (ev) handlers.onDeleteEvent(ev);
    });
  });
}

/** 說明超過兩行才出現「看全文」；分頁藏著時量不到高度，所以用 ResizeObserver 等顯示或改寬度再量 */
function setupSummaryToggles(mount: HTMLElement): void {
  summaryObserver?.disconnect();
  summaryObserver = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      const btn = target.nextElementSibling;
      if (!(btn instanceof HTMLButtonElement) || target.clientHeight === 0) continue;
      if (!target.classList.contains('is-open')) btn.hidden = target.scrollHeight <= target.clientHeight + 1;
    }
  });
  mount.querySelectorAll<HTMLButtonElement>('[data-ev-sum]').forEach((btn) => {
    const text = btn.previousElementSibling;
    if (!text) return;
    summaryObserver?.observe(text);
    btn.addEventListener('click', () => {
      const id = Number(btn.dataset.evSum);
      const open = text.classList.toggle('is-open');
      if (open) openSummaries.add(id);
      else openSummaries.delete(id);
      btn.textContent = open ? '收起' : '看全文';
      btn.setAttribute('aria-expanded', String(open));
    });
  });
}

/** 新增雙北期間限定活動 Modal（送出前自動用 ArcGIS 補座標與行政區） */
export function openEventModal(): Promise<EventInput | null> {
  return new Promise((resolve) => {
    const today = todayTaipei();
    const overlay = document.createElement('div');
    overlay.className = 'adv-modal-overlay';
    overlay.innerHTML = `
      <div class="adv-modal" role="dialog" aria-modal="true" aria-label="新增雙北活動">
        <div class="adv-modal-title">🎪 新增雙北活動</div>
        <form class="adv-modal-form" id="adv-ev-form">
          <label class="adv-modal-field">
            <span>活動名稱 *</span>
            <input name="title" type="text" required maxlength="160" placeholder="例如：華山插畫文創市集">
          </label>
          <div class="adv-ev-form-row">
            <label class="adv-modal-field">
              <span>類型 *</span>
              <select name="category">
                <option value="market">🛍️ 市集</option>
                <option value="exhibition">🖼️ 展覽快閃</option>
                <option value="season">🌸 花季限定</option>
                <option value="music">🎵 演出講座</option>
              </select>
            </label>
            <label class="adv-modal-field">
              <span>票價／費用</span>
              <input name="cost" type="text" maxlength="80" placeholder="例如：免費入場、全票 350 元">
            </label>
          </div>
          <div class="adv-ev-form-row">
            <label class="adv-modal-field">
              <span>開始日期 *</span>
              <input name="start_date" type="date" required value="${today}">
            </label>
            <label class="adv-modal-field">
              <span>結束日期 *</span>
              <input name="end_date" type="date" required value="${today}">
            </label>
          </div>
          <label class="adv-modal-field">
            <span>場地名稱</span>
            <input name="venue" type="text" maxlength="80" placeholder="例如：華山1914文創園區">
          </label>
          <label class="adv-modal-field">
            <span>地址（用來自動補座標與找附近吃的）</span>
            <input name="address" type="text" maxlength="160" placeholder="例如：台北市中正區八德路一段1號">
          </label>
          <label class="adv-modal-field">
            <span>活動網址</span>
            <input name="url" type="url" maxlength="500" placeholder="https://...">
          </label>
          <label class="adv-modal-field">
            <span>簡介</span>
            <textarea name="summary" rows="2" maxlength="300" placeholder="亮點、開放時間或注意事項"></textarea>
          </label>
          <div class="adv-ev-checks">
            <label><input type="checkbox" name="is_indoor" checked> 🏠 室內活動（雨天可去）</label>
            <label><input type="checkbox" name="is_free"> 🆓 免費入場</label>
          </div>
          <div class="adv-modal-actions">
            <button type="button" class="adv-modal-btn" id="adv-ev-cancel">取消</button>
            <button type="submit" class="adv-modal-btn adv-modal-btn--primary" id="adv-ev-submit">儲存活動</button>
          </div>
        </form>
      </div>`;

    const close = (result: EventInput | null) => {
      overlay.remove();
      resolve(result);
    };

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) close(null);
    });
    overlay.querySelector('#adv-ev-cancel')?.addEventListener('click', () => close(null));

    const form = overlay.querySelector('#adv-ev-form') as HTMLFormElement;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = overlay.querySelector('#adv-ev-submit') as HTMLButtonElement;
      const fd = new FormData(form);
      const title = String(fd.get('title') ?? '').trim();
      const startDate = String(fd.get('start_date') ?? '').trim();
      const endDate = String(fd.get('end_date') ?? '').trim();
      if (!title || !startDate || !endDate || endDate < startDate) return;

      const venue = String(fd.get('venue') ?? '').trim();
      const address = String(fd.get('address') ?? '').trim();
      const cost = String(fd.get('cost') ?? '').trim();
      const isFree = fd.get('is_free') === 'on' || /免費|自由入場/.test(cost);

      submitBtn.disabled = true;
      submitBtn.textContent = '定位中…';

      let lat: number | null = null;
      let lng: number | null = null;
      let area: string | null = null;
      if (venue || address) {
        const hit = await geocodePlace(venue || title, address);
        if (hit) {
          lat = hit.lat;
          lng = hit.lng;
          area = await lookupArea(hit.lat, hit.lng, address || hit.matched);
        }
      }

      close({
        title,
        category: String(fd.get('category') ?? 'exhibition') as EventCategory,
        start_date: startDate,
        end_date: endDate,
        area,
        venue: venue || null,
        address: address || null,
        lat,
        lng,
        is_indoor: fd.get('is_indoor') === 'on',
        is_free: isFree,
        cost: cost || (isFree ? '免費入場' : null),
        summary: String(fd.get('summary') ?? '').trim() || null,
        url: String(fd.get('url') ?? '').trim() || null,
        featured: true,
      });
    });

    document.body.appendChild(overlay);
    (overlay.querySelector('input[name="title"]') as HTMLInputElement | null)?.focus();
  });
}
