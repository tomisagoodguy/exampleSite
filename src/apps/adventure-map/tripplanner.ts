/**
 * 🧳 長假規劃器（網頁 modal）：輸入放幾天、兩人總預算、出發日與交通方式，從全台懶人包組出 3 個多日方案。
 *
 * 規劃邏輯（候選、分數、住宿、雨天備案、預算、天氣重排、文字）在
 * supabase/functions/line-webhook/tripplan-core.ts，LINE「連假 N天」用同一份；這裡只把網頁的
 * Guide／PlaceEntry 轉成它吃的形狀，加上 modal 與寫入（排行程、存旅行卡片交給呼叫端 callback）。
 * 由 index.ts 動態載入。
 */
import type { PlaceEntry } from '../../shared/types';
import type { Guide, Occasion, TripInput } from './supabase';
import { esc, openModal, showToast } from './ui';
import { todayTaipei } from './occasions';
import { hasTaste, peopleOn, toGuideRow, toPlace, type TasteBundle } from './pairtaste';
import {
  dateRange,
  forecastable,
  hoursText,
  missedPlaceIds,
  money,
  nextWeekend,
  planText,
  planTrips,
  rainText,
  shortDate,
  SLOW_MAX_STOPS,
  weatherText,
  withWeather,
  type Budget,
  type PlanDay,
  type PlannerData,
  type PlannerInput,
  type PlanOption,
  type TripTransportPref,
} from '../../../supabase/functions/line-webhook/tripplan-core';
import { RAIN_CHANCE } from '../../../supabase/functions/line-webhook/weather-rules';

export interface TripPlannerOptions {
  guides: Guide[];
  places: PlaceEntry[];
  occasions: Occasion[];
  /** 兩人的個人與情境喜好（偵探、回饋、二選一）；沒有或讀不到就不列入分數 */
  taste?: TasteBundle | null;
  /** 依序把每天的懶人包排進那天的行程，跳過來不及的地點（呼叫端負責密碼與寫入） */
  onSchedule: (days: { guide: Guide; date: string; skipPlaceIds: number[] }[]) => Promise<void>;
  /** 存成「✈️ 旅行」卡片 */
  onSaveTrip: (input: TripInput) => Promise<void>;
  /** 點懶人包標題：關掉規劃器、捲到那條 */
  onOpenGuide: (guideId: number) => void;
}

/** 網頁資料轉成 tripplan-core 吃的形狀；口味依出發日（季節、平假日）算，跟 LINE 一樣 */
function plannerData(opts: TripPlannerOptions, startDate: string): PlannerData {
  const placeById = new Map(opts.places.map((p) => [p.id, p]));
  return {
    guides: opts.guides.map((g) => toGuideRow(g, placeById)),
    places: opts.places.map(toPlace),
    occasions: opts.occasions,
    people: hasTaste(opts.taste ?? null) ? peopleOn(opts.taste!, startDate) : null,
    saved: opts.taste?.saved ?? null,
  };
}

export function tripInputFor(o: PlanOption): TripInput {
  const summary = o.days.map((d, i) => `D${i + 1} ${d.info.guide.title.replace(/^.*?Day\s*\d+[^：:]*[：:]\s*/, '')}`).join('／');
  return {
    title: o.title.replace(/（懶人包拼的）$/, ''),
    date_text: dateRange(o),
    summary: summary.length > 140 ? `${summary.slice(0, 139)}…` : summary,
    emoji: '🧳',
    tags: ['🧳長假規劃器'],
    area_prefix: o.county,
  };
}

// ───────────────────────── Modal ─────────────────────────

function askModal(title: string, body: string, okLabel: string): Promise<boolean> {
  return new Promise((resolve) => {
    const { root, close } = openModal(`
      <h3>${esc(title)}</h3>
      <div class="adv-tp-ask">${body}</div>
      <div class="adv-modal-actions">
        <button class="adv-modal-btn adv-modal-btn--ghost" data-tp-ask="no">取消</button>
        <button class="adv-modal-btn adv-modal-btn--primary" data-tp-ask="yes">${esc(okLabel)}</button>
      </div>
    `);
    root.querySelectorAll<HTMLButtonElement>('[data-tp-ask]').forEach((btn) =>
      btn.addEventListener('click', () => {
        close();
        resolve(btn.dataset.tpAsk === 'yes');
      })
    );
    root.addEventListener('click', (e) => e.target === root && resolve(false));
  });
}

function dayHTML(d: PlanDay, i: number): string {
  const meta = [`${d.info.guide.stops.length} 站`, d.info.span].filter(Boolean).join('・');
  const w = weatherText(d.weather);
  const wet = d.weather?.rainChance != null && d.weather.rainChance >= RAIN_CHANCE;
  const rain = rainText(d.rain);
  const rainLine =
    d.rain.kind === 'guide'
      ? `改走 <button type="button" class="adv-tp-link" data-tp-guide="${d.rain.guide.id}">${esc(d.rain.guide.title)}</button>`
      : esc(rain);
  return `<li class="adv-tp-day${wet ? ' is-wet' : ''}">
      <div class="adv-tp-day__head"><span class="adv-tp-day__n">Day ${i + 1}</span><span class="adv-tp-day__date">${shortDate(d.date)}</span>${w ? `<span class="adv-tp-day__wx">${w}</span>` : ''}</div>
      <button type="button" class="adv-tp-link adv-tp-day__title" data-tp-guide="${d.info.guide.id}">${esc(d.info.guide.title)}</button>
      <div class="adv-tp-day__meta">${esc(meta)}${d.info.district ? `・📍 ${esc(d.info.district)}` : ''}</div>
      ${d.stay ? `<div class="adv-tp-day__line">🛏️ 住 ${esc(d.stay.area)}${d.stay.hints.length ? `<span class="adv-tp-muted">（附近存過：${d.stay.hints.map((p) => esc(p.name)).join('、')}）</span>` : ''}</div>` : ''}
      ${d.missed.length ? `<div class="adv-tp-day__line adv-tp-day__line--missed">⏰ 來不及：${d.missed.map((m) => esc(m.label)).join('、')}</div>` : ''}
      ${rain ? `<div class="adv-tp-day__line${wet ? ' adv-tp-day__line--wet' : ''}">☔ ${rainLine}</div>` : ''}
    </li>`;
}

function budgetHTML(b: Budget): string {
  const row = (label: string, n: number) => `<div class="adv-tp-budget__row"><span>${label}</span><span>${money(n)}</span></div>`;
  const verdict =
    b.ok == null
      ? ''
      : b.ok
        ? `<div class="adv-tp-verdict is-ok">✅ 在預算 ${money(b.budget!)} 內，還剩 ${money(b.budget! - b.total)}</div>`
        : `<div class="adv-tp-verdict is-over">⚠️ 超過預算 ${money(b.total - b.budget!)}</div>`;
  return `<div class="adv-tp-budget">
      <div class="adv-tp-budget__title">💰 花費估算（兩人）</div>
      ${row('交通', b.transport)}${row('住宿', b.stay)}${row('吃', b.food)}${row('門票（懶人包有寫的）', b.tickets)}
      <div class="adv-tp-budget__row adv-tp-budget__total"><span>合計</span><span>${money(b.total)}</span></div>
      ${verdict}
    </div>`;
}

function optionHTML(o: PlanOption, i: number): string {
  const hours = hoursText(o);
  return `<article class="adv-tp-opt" data-tp-opt="${i}">
      <header class="adv-tp-opt__head">
        <span class="adv-tp-opt__rank">方案 ${i + 1}</span>
        <h4>${esc(o.title)}</h4>
        <span class="adv-tp-muted">${esc(o.county)}・${dateRange(o)}</span>
      </header>
      ${o.reasons.length ? `<div class="adv-tp-reasons">${o.reasons.map((r) => `<span class="adv-tp-reason">${esc(r)}</span>`).join('')}</div>` : ''}
      ${hours ? `<p class="adv-tp-muted adv-tp-hours">${esc(hours)}</p>` : ''}
      <ol class="adv-tp-days">${o.days.map(dayHTML).join('')}</ol>
      <div class="adv-tp-transport">${esc(o.transportText)}</div>
      ${budgetHTML(o.budget)}
      ${o.notes.length ? `<ul class="adv-tp-notes">${o.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
      <div class="adv-tp-actions">
        <button type="button" class="adv-card-btn adv-card-btn--primary" data-tp-act="schedule">📅 排進行程</button>
        <button type="button" class="adv-card-btn" data-tp-act="trip">✈️ 存成旅行卡片</button>
        <button type="button" class="adv-card-btn" data-tp-act="copy">📋 複製文字</button>
      </div>
    </article>`;
}

const chip = (attr: string, value: string, label: string, active: boolean) =>
  `<button type="button" class="adv-guide-season${active ? ' is-active' : ''}" ${attr}="${value}" aria-pressed="${active}">${label}</button>`;

export function openTripPlanner(opts: TripPlannerOptions): void {
  const today = todayTaipei();
  const state: PlannerInput = { days: 3, budget: null, startDate: nextWeekend(today), transport: 'public', preferNew: false, slow: false, avoidQueue: false };
  let options: PlanOption[] = [];
  let run = 0;

  const { root, close } = openModal(`
    <h3>🧳 長假規劃器</h3>
    <p class="adv-modal-hint">放幾天、帶多少預算，從全台懶人包幫你們湊一趟。交通、住宿、吃的都是<b>估算</b>，門票只算懶人包有寫的。</p>
    <label>放幾天</label>
    <div class="adv-gf-toggles" data-tp-group="days">${[2, 3, 4, 5].map((n) => chip('data-tp-days', String(n), `${n} 天`, n === state.days)).join('')}</div>
    <label for="adv-tp-budget">兩人總預算（元，可留空）</label>
    <input type="number" id="adv-tp-budget" inputmode="numeric" min="0" step="500" placeholder="例如 15000" />
    <label for="adv-tp-start">出發日</label>
    <input type="date" id="adv-tp-start" value="${state.startDate}" min="${today}" />
    <label>交通</label>
    <div class="adv-gf-toggles" data-tp-group="transport">${chip('data-tp-transport', 'public', '🚆 大眾運輸', true)}${chip('data-tp-transport', 'drive', '🚗 開車', false)}</div>
    <div class="adv-gf-toggles">${chip('data-tp-flag', 'preferNew', '🗺️ 優先沒去過的縣市', false)}${chip('data-tp-flag', 'slow', `🐢 慢步調（一天 ${SLOW_MAX_STOPS} 站內）`, false)}${chip('data-tp-flag', 'avoidQueue', '🚫 避開排隊', false)}</div>
    <div class="adv-tp-times">
      <div><label for="adv-tp-depart">第一天幾點出門（可留空）</label><input type="time" id="adv-tp-depart" /></div>
      <div><label for="adv-tp-home">最後一天幾點前到家（可留空）</label><input type="time" id="adv-tp-home" /></div>
    </div>
    <div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--primary" id="adv-tp-run">幫我排</button></div>
    <div class="adv-tp-results" id="adv-tp-results" aria-live="polite"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-tp-close">關閉</button>
    </div>
  `);
  root.querySelector('.adv-modal')?.classList.add('adv-modal--planner');
  const results = root.querySelector('#adv-tp-results') as HTMLElement;

  const setActive = (attr: string, value: string) =>
    root.querySelectorAll<HTMLButtonElement>(`[${attr}]`).forEach((b) => {
      const on = b.getAttribute(attr) === value;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });

  root.querySelectorAll<HTMLButtonElement>('[data-tp-days]').forEach((b) =>
    b.addEventListener('click', () => {
      state.days = Number(b.dataset.tpDays);
      setActive('data-tp-days', String(state.days));
    })
  );
  root.querySelectorAll<HTMLButtonElement>('[data-tp-transport]').forEach((b) =>
    b.addEventListener('click', () => {
      state.transport = b.dataset.tpTransport as TripTransportPref;
      setActive('data-tp-transport', state.transport);
    })
  );
  root.querySelectorAll<HTMLButtonElement>('[data-tp-flag]').forEach((b) =>
    b.addEventListener('click', () => {
      const key = b.dataset.tpFlag as 'preferNew' | 'slow' | 'avoidQueue';
      const on = !state[key];
      state[key] = on;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    })
  );
  root.querySelector('#adv-tp-close')?.addEventListener('click', close);

  const render = () => {
    results.innerHTML = options.length
      ? options.map(optionHTML).join('')
      : '<p class="adv-empty">湊不出這麼多天的行程，少一天或換個季節試試</p>';
  };

  const plan = async () => {
    const budgetRaw = (root.querySelector('#adv-tp-budget') as HTMLInputElement).value.trim();
    const startRaw = (root.querySelector('#adv-tp-start') as HTMLInputElement).value;
    state.budget = budgetRaw ? Math.max(0, Number(budgetRaw)) || null : null;
    state.startDate = /^\d{4}-\d{2}-\d{2}$/.test(startRaw) && startRaw >= today ? startRaw : nextWeekend(today);
    state.departAt = (root.querySelector('#adv-tp-depart') as HTMLInputElement).value || null;
    state.homeBy = (root.querySelector('#adv-tp-home') as HTMLInputElement).value || null;
    const input = { ...state };
    const mine = ++run;
    const data = plannerData(opts, state.startDate);
    options = planTrips(data, input);
    render();
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!forecastable(state.startDate, today) || !options.length) return;
    results.insertAdjacentHTML('afterbegin', '<p class="adv-tp-muted adv-tp-wxwait">🌦️ 查各天天氣中…</p>');
    try {
      const updated = await withWeather(options, data, input, today);
      if (mine !== run) return;
      options = updated;
    } catch (err) {
      console.warn('長假規劃器天氣查不到', err);
      if (mine !== run) return;
    }
    render();
  };
  root.querySelector('#adv-tp-run')?.addEventListener('click', () => void plan());

  results.addEventListener('click', async (e) => {
    const target = e.target as HTMLElement;
    const guideBtn = target.closest<HTMLElement>('[data-tp-guide]');
    if (guideBtn) {
      close();
      opts.onOpenGuide(Number(guideBtn.dataset.tpGuide));
      return;
    }
    const act = target.closest<HTMLElement>('[data-tp-act]');
    const card = target.closest<HTMLElement>('[data-tp-opt]');
    if (!act || !card) return;
    const o = options[Number(card.dataset.tpOpt)];
    if (!o) return;

    if (act.dataset.tpAct === 'copy') {
      try {
        await navigator.clipboard.writeText(planText(o));
        showToast('已複製，可以貼到 LINE 了');
      } catch {
        showToast('複製失敗');
      }
    } else if (act.dataset.tpAct === 'schedule') {
      const list = o.days.map((d) => `<li>${shortDate(d.date)}：${esc(d.info.guide.title)}</li>`).join('');
      const skipped = o.days.flatMap((d, i) => {
        const skip = new Set(missedPlaceIds(d));
        return d.missed.filter((m) => m.placeId != null && skip.has(m.placeId)).map((m) => `Day ${i + 1} ${esc(m.label)}`);
      });
      const skipLine = skipped.length ? `<p>⏰ 來不及、那天不會排：${skipped.join('、')}</p>` : '';
      const ok = await askModal('排進行程？', `<p>每天的懶人包各站會照順序定案到那天，已在行程中的地點跳過：</p><ul>${list}</ul>${skipLine}`, '排進去');
      if (!ok) return;
      const guideById = new Map(opts.guides.map((g) => [g.id, g]));
      const days = o.days.flatMap((d) => {
        const guide = guideById.get(d.info.guide.id);
        return guide ? [{ guide, date: d.date, skipPlaceIds: missedPlaceIds(d) }] : [];
      });
      await opts.onSchedule(days);
    } else if (act.dataset.tpAct === 'trip') {
      const input = tripInputFor(o);
      const ok = await askModal(
        '存成旅行卡片？',
        `<p>會在「✈️ 旅行」新增一張卡片：</p><ul><li>${esc(input.title)}（${esc(input.date_text)}）</li><li>地圖範圍：${esc(input.area_prefix)}</li></ul><p class="adv-tp-muted">介紹頁之後再補。</p>`,
        '存起來'
      );
      if (ok) await opts.onSaveTrip(input);
    }
  });
}
