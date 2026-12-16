/**
 * 🍴 去哪吃：跟 LINE「找吃的」同一套（營業時間、早午晚餐、米其林等名單），
 * 規則從 line-webhook/foodrules 直接 import，找店交給 LINE bot 的 /web-food，網頁只負責畫面
 */
import type { WebFoodQuery, WebFoodReply } from './supabase';
import { esc, openModal } from './ui';
import {
  EXPERT,
  FOOD,
  LISTS,
  LIST_ORDER,
  MEALS,
  MEAL_ORDER,
  kindsFor,
  mealOf,
  taipeiClock,
  type FoodKind,
  type ListPick,
  type Meal,
} from '../../../supabase/functions/line-webhook/foodrules';

/** 士林站，與 LINE 找吃的預設位置相同 */
const HOME = { lat: 25.0936, lng: 121.5262, label: '士林站' };

export interface FoodFinderOptions {
  /** 帶密碼與身分呼叫 /web-food；使用者取消輸入密碼回 null */
  find: (query: WebFoodQuery) => Promise<WebFoodReply | { failure: string } | null>;
}

type FoodPick = { kind: FoodKind } | { list: ListPick };

const kmText = (km: number) => (km < 1 ? `${Math.round(km * 1000)} 公尺` : `${km.toFixed(1)} 公里`);

/** 「附近 1 公里也有專家說好吃的」：跟 LINE 找吃的卡片下面那一段一樣 */
function nearListedHtml(near: NonNullable<WebFoodReply['nearListed']>): string {
  if (!near.length) return '';
  const rows = near
    .map(
      (x) => `<li class="adv-ff-item">
        <a class="adv-ff-name" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>
        <div class="adv-ff-badges">${esc(x.badge)}</div>
        <div class="adv-ff-meta">${esc([kmText(x.km), x.hours ?? ''].filter(Boolean).join('・'))}</div>
      </li>`
    )
    .join('');
  const hint = near.some((x) => !x.hours) ? '<p class="adv-modal-hint">沒寫營業時間的是還沒查過，出發前看一下。</p>' : '';
  return `<p class="adv-ff-head"><b>🏅 附近 1 公里也有專家說好吃的</b></p><ul class="adv-ff-list adv-ff-near">${rows}</ul>${hint}`;
}

const chip = (attr: string, value: string, label: string, active: boolean) =>
  `<button type="button" class="adv-guide-season${active ? ' is-active' : ''}" ${attr}="${value}" aria-pressed="${active}">${esc(label)}</button>`;

export function openFoodFinder(opts: FoodFinderOptions): void {
  const nowMeal = mealOf(taipeiClock(new Date()).minute);
  let meal: Meal | null = null;
  let at = HOME;
  let pick: FoodPick | null = null;
  let offset = 0;
  let run = 0;

  const { root, close } = openModal(`
    <h3>🍴 去哪吃</h3>
    <p class="adv-modal-hint">只列那個時間有開的店，快打烊的排後面。跟 LINE 打「找吃的」是同一套。</p>
    <label>在哪附近</label>
    <div class="adv-gf-toggles" id="adv-ff-where">
      ${chip('data-ff-where', 'home', '🏠 士林站', true)}${chip('data-ff-where', 'here', '📍 我現在的位置', false)}
    </div>
    <label>哪一餐</label>
    <div class="adv-gf-toggles" id="adv-ff-meals"></div>
    <label>想吃什麼</label>
    <div class="adv-gf-toggles" id="adv-ff-kinds"></div>
    <label>專家名單</label>
    <div class="adv-gf-toggles" id="adv-ff-lists">${chip('data-ff-list', 'expert', EXPERT.label, false)}</div>
    <details class="adv-ff-onelist">
      <summary class="adv-modal-hint">只看一份名單</summary>
      <div class="adv-gf-toggles">${LIST_ORDER.map((k) => chip('data-ff-list', k, LISTS[k].label, false)).join('')}</div>
      <p class="adv-modal-hint adv-ff-sources">名單整理頁：${LIST_ORDER.map(
        (k) => `<a href="${esc(LISTS[k].url)}" target="_blank" rel="noopener">${esc(LISTS[k].short)}</a>`
      ).join('・')}</p>
    </details>
    <div class="adv-tp-results" id="adv-ff-results" aria-live="polite"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-ff-close">關閉</button>
    </div>
  `);
  root.querySelector('.adv-modal')?.classList.add('adv-modal--planner');
  const results = root.querySelector('#adv-ff-results') as HTMLElement;
  const mealsEl = root.querySelector('#adv-ff-meals') as HTMLElement;
  const kindsEl = root.querySelector('#adv-ff-kinds') as HTMLElement;
  root.querySelector('#adv-ff-close')?.addEventListener('click', close);

  const currentMeal = () => meal ?? nowMeal;

  const renderMeals = () => {
    mealsEl.innerHTML = MEAL_ORDER.map((m) =>
      chip('data-ff-meal', m, m === nowMeal ? `${MEALS[m].label}（現在）` : MEALS[m].label, m === currentMeal())
    ).join('');
  };
  const renderKinds = () => {
    const active = pick && 'kind' in pick ? pick.kind : null;
    kindsEl.innerHTML = kindsFor(currentMeal())
      .map((k) => chip('data-ff-kind', k, FOOD[k].label, k === active))
      .join('');
  };
  const markLists = () => {
    const active = pick && 'list' in pick ? pick.list : null;
    root.querySelectorAll<HTMLButtonElement>('[data-ff-list]').forEach((b) => {
      const on = b.dataset.ffList === active;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  };
  const markWhere = (value: 'home' | 'here') =>
    root.querySelectorAll<HTMLButtonElement>('[data-ff-where]').forEach((b) => {
      const on = b.dataset.ffWhere === value;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });

  const renderReply = (reply: WebFoodReply) => {
    const head = `<p class="adv-ff-head"><b>${esc(reply.label)}</b>・${esc(at.label)}附近・${esc(reply.when)}</p>`;
    const notice = reply.notice ? `<p class="adv-modal-hint">${esc(reply.notice)}</p>` : '';
    const listLink = reply.list?.url
      ? `<p class="adv-ff-listlink"><a href="${esc(reply.list.url)}" target="_blank" rel="noopener">📖 看整份${esc(reply.list.label)}名單</a></p>`
      : '';
    const near = nearListedHtml(reply.nearListed ?? []);
    if (!reply.items.length) {
      results.innerHTML = `${head}${notice}<p class="adv-modal-hint">附近那個時間沒找到有開的店，換一餐或換一種看看。</p>${near}${listLink}`;
      return;
    }
    const rows = reply.items
      .map((r, i) => {
        const meta = [
          r.rating != null ? `⭐ ${r.rating.toFixed(1)}（${r.reviews}）` : '',
          r.price ?? '',
          kmText(r.km),
          r.type ?? '',
        ]
          .filter(Boolean)
          .join('・');
        return `<li class="adv-ff-item">
          <a class="adv-ff-name" href="${esc(r.url)}" target="_blank" rel="noopener">${offset + i + 1}. ${esc(r.name)}${r.saved ? ' 💛' : ''}</a>
          ${r.badges.length ? `<div class="adv-ff-badges">${esc(r.badges.join('・'))}</div>` : ''}
          <div class="adv-ff-hours${r.fit === 'open' ? '' : ' is-warn'}">${esc(r.hours)}</div>
          <div class="adv-ff-meta">${esc(meta)}</div>
        </li>`;
      })
      .join('');
    const more =
      reply.next > 0
        ? `<div class="adv-tp-go"><button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-ff-next="${reply.next}">再看 ${Math.min(5, reply.total - reply.next)} 家</button></div>`
        : '';
    results.innerHTML = `${head}${notice}<ol class="adv-ff-list">${rows}</ol>${more}${near}${listLink}`;
  };

  const search = async () => {
    if (!pick) {
      results.innerHTML = '<p class="adv-modal-hint">選一種想吃的，或點「專家說好吃的」。</p>';
      return;
    }
    const mine = ++run;
    results.innerHTML = '<p class="adv-modal-hint">找店中…</p>';
    const query: WebFoodQuery = {
      lat: at.lat,
      lng: at.lng,
      label: at.label,
      ...pick,
      ...(meal ? { meal } : {}),
      ...(offset ? { offset } : {}),
    };
    const reply = await opts.find(query).catch(() => ({ failure: '暫時找不到，晚點再試' }));
    if (mine !== run) return;
    if (!reply) {
      results.innerHTML = '';
      return;
    }
    if ('failure' in reply) {
      results.innerHTML = `<p class="adv-modal-hint">${esc(reply.failure)}</p>`;
      return;
    }
    renderReply(reply);
  };

  const useHere = () => {
    if (!navigator.geolocation) {
      results.innerHTML = '<p class="adv-modal-hint">這個瀏覽器拿不到位置，先用士林站。</p>';
      return;
    }
    results.innerHTML = '<p class="adv-modal-hint">取得位置中…</p>';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        at = { lat: pos.coords.latitude, lng: pos.coords.longitude, label: '目前位置' };
        markWhere('here');
        offset = 0;
        void search();
      },
      () => {
        at = HOME;
        markWhere('home');
        results.innerHTML = '<p class="adv-modal-hint">拿不到你的位置（可能沒允許定位），先用士林站。</p>';
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60_000 }
    );
  };

  root.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-ff-where],[data-ff-meal],[data-ff-kind],[data-ff-list],[data-ff-next]');
    if (!el) return;
    if (el.dataset.ffWhere === 'here') return useHere();
    if (el.dataset.ffWhere === 'home') {
      at = HOME;
      markWhere('home');
    } else if (el.dataset.ffMeal) {
      meal = el.dataset.ffMeal === nowMeal ? null : (el.dataset.ffMeal as Meal);
      renderMeals();
      renderKinds();
    } else if (el.dataset.ffKind) {
      pick = { kind: el.dataset.ffKind as FoodKind };
      renderKinds();
      markLists();
    } else if (el.dataset.ffList) {
      pick = { list: el.dataset.ffList as ListPick };
      renderKinds();
      markLists();
    } else if (el.dataset.ffNext) {
      offset = Number(el.dataset.ffNext) || 0;
      void search();
      return;
    }
    offset = 0;
    void search();
  });

  renderMeals();
  renderKinds();
  results.innerHTML = '<p class="adv-modal-hint">選一種想吃的，或點「專家說好吃的」。</p>';
}
