/**
 * 📴 離線看行程：網頁每次讀完資料，把今天起 7 天有排的行程與那幾天的懶人包存一份在這支手機（localStorage），
 * 山上沒訊號時打開破關地圖就直接顯示這份。網頁本身（HTML、程式、樣式）由 static/adventure-map/sw.js 存著。
 * 挑哪幾天、哪幾條懶人包、文字怎麼寫在 line-webhook/offline-core.ts，LINE「離線行程」用同一支。
 *
 * 只存行程與懶人包，不存公帳、銀行這些；密碼打錯時整份刪掉
 */
import type { PlaceEntry } from '../../shared/types';
import { esc, showToast } from './ui';
import { fetchOutingLogsRange, type Guide } from './supabase';
import { todayTaipei } from './occasions';
import {
  OFFLINE_DAYS,
  OFFLINE_SNAPSHOT_VERSION,
  offlineAddDays,
  offlineDayLabel,
  offlineDayText,
  offlineMapUrl,
  offlineNavUrl,
  nextStepIndex,
  pickOfflineDays,
  plannedLogs,
  tripDayStatus,
  tripSteps,
  type TripStep,
  type OfflineDay,
  type OfflineSnapshot,
} from '../../../supabase/functions/line-webhook/offline-core';

const SNAPSHOT_KEY = 'adv-offline-snapshot';
/** 有存離線版時，驗密碼最多等幾秒；山上訊號很弱時連線會一直卡著，等太久就先開離線版 */
export const OFFLINE_WAIT_MS = 8000;

const CATEGORY_EMOJI: Record<string, string> = {
  food: '🍜', cafe: '☕', shop: '🛍️', walk: '🚶', museum: '🏛️', diy: '🎨', scenery: '🏞️', stay: '🏨', quest: '🏆',
};

/** 讀這支手機存的離線版；昨天以前的日子拿掉。沒有、格式不對回 null */
export function loadOfflineSnapshot(today = todayTaipei()): OfflineSnapshot | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    const snap = JSON.parse(raw) as OfflineSnapshot;
    if (snap?.v !== OFFLINE_SNAPSHOT_VERSION || !Array.isArray(snap.days)) return null;
    return { ...snap, days: snap.days.filter((d) => d.date >= today) };
  } catch {
    return null;
  }
}

export function clearOfflineSnapshot(): void {
  try {
    localStorage.removeItem(SNAPSHOT_KEY);
  } catch {
    // 存不了也刪不了，忽略
  }
}

let saving: Promise<OfflineSnapshot | null> = Promise.resolve(null);

/**
 * 用剛讀到的資料重存一份。出遊紀錄讀不到就不存（不拿缺一塊的資料蓋掉上一份好的）。
 * 一次只跑一個，連續呼叫會排隊
 */
export function saveOfflineSnapshot(places: PlaceEntry[], guides: Guide[], today = todayTaipei()): Promise<OfflineSnapshot | null> {
  saving = saving.then(async () => {
    try {
      const to = offlineAddDays(today, OFFLINE_DAYS - 1);
      const logs = await fetchOutingLogsRange(today, to);
      const days = pickOfflineDays({ from: today, places, guides, logs: plannedLogs(logs) });
      const snap: OfflineSnapshot = { v: OFFLINE_SNAPSHOT_VERSION, savedAt: new Date().toISOString(), from: today, days };
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snap));
      return snap;
    } catch (err) {
      console.warn('離線版沒存成功', err);
      return null;
    }
  });
  return saving;
}

function savedAtText(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('zh-TW', {
    timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('month')}/${get('day')} ${get('hour')}:${get('minute')}`;
}

/** 🧭 行程最上面一小行：存了哪幾天、什麼時候存的，「👀 看離線版」預覽沒訊號時會看到的畫面。7 天內沒排就不顯示 */
export function renderOfflineCard(snap: OfflineSnapshot | null): void {
  const mount = document.getElementById('adv-section-itinerary');
  if (!mount) return;
  mount.querySelector('.adv-offline-card')?.remove();
  if (!snap?.days.length) return;
  const card = document.createElement('div');
  card.className = 'adv-offline-card';
  card.innerHTML = `
    <p>📴 沒訊號也打得開：${esc(snap.days.map((d) => offlineDayLabel(d.date)).join('、'))} 已存在這支手機（${esc(savedAtText(snap.savedAt))}）</p>
    <button type="button" class="adv-offline-card__btn">👀 看離線版</button>
  `;
  card.querySelector('button')?.addEventListener('click', () => showOfflineView(snap, { preview: true }));
  mount.prepend(card);
}

function mapLink(x: { lat: number | null; lng: number | null; address?: string | null }): string {
  const url = offlineMapUrl(x);
  return url ? `<a class="adv-offline__map" href="${esc(url)}" target="_blank" rel="noopener">🗺️ 地圖</a>` : '';
}

function dayHTML(day: OfflineDay): string {
  const nextBlock = day.date === todayTaipei() ? tripNextHTML(day, false) : '';
  const places = day.places.length
    ? `<h3 class="adv-offline__h">🧭 行程</h3>
      <ol class="adv-offline__list">${day.places
        .map(
          (p) => `<li class="adv-offline__item${p.done ? ' is-done' : ''}">
            <div class="adv-offline__name">${CATEGORY_EMOJI[p.category] ?? '📍'} ${esc(p.name)}${p.done ? '<span class="adv-offline__done">✅ 去過了</span>' : ''}</div>
            ${p.note ? `<div class="adv-offline__line">📝 ${esc(p.note)}</div>` : ''}
            ${p.mrt ? `<div class="adv-offline__line">🚇 ${esc(p.mrt)}</div>` : ''}
            ${p.address ? `<div class="adv-offline__line">📍 ${esc(p.address)}</div>` : ''}
            ${mapLink(p)}
          </li>`
        )
        .join('')}</ol>`
    : '';
  const guides = day.guides
    .map(
      (g) => `<h3 class="adv-offline__h">📚 ${esc(g.title)}</h3>
      ${g.summary ? `<p class="adv-offline__summary">${esc(g.summary)}</p>` : ''}
      <ol class="adv-offline__list">${g.stops
        .map(
          (s) => `<li class="adv-offline__item${s.done ? ' is-done' : ''}">
            <div class="adv-offline__name">${s.time ? `<span class="adv-offline__time">${esc(s.time)}</span>` : ''}${esc(s.label)}</div>
            ${s.transit ? `<div class="adv-offline__line">🚌 ${esc(s.transit)}</div>` : ''}
            ${s.mustTry ? `<div class="adv-offline__line">⭐ ${esc(s.mustTry)}</div>` : ''}
            ${s.tip ? `<div class="adv-offline__line">💡 ${esc(s.tip)}</div>` : ''}
            ${s.cost ? `<div class="adv-offline__line">💰 ${esc(s.cost)}</div>` : ''}
            ${s.address ? `<div class="adv-offline__line">📍 ${esc(s.address)}</div>` : ''}
            ${mapLink(s)}
          </li>`
        )
        .join('')}</ol>`
    )
    .join('');
  return nextBlock + places + guides;
}

/** 下一站那一塊：網頁首頁（live＝可以按「🏁 到了」）和離線版（只能看）共用 */
function tripNextHTML(day: OfflineDay, live: boolean): string {
  const { steps } = tripSteps(day);
  if (!steps.length) return '';
  const next = nextStepIndex(steps);
  if (next >= steps.length) {
    return `<div class="adv-tripday__next is-finished">
      <p class="adv-tripday__big">🏠 ${steps.length} 站都走完了！</p>
      <p class="adv-tripday__line">打卡時寫的心得會收在 🧭 行程的「去過了」，就是今天的回憶。</p>
    </div>`;
  }
  const n: TripStep = steps[next];
  const nav = offlineNavUrl(n);
  return `<div class="adv-tripday__next">
    <p class="adv-tripday__label">👉 下一站（第 ${next + 1} 站）</p>
    <p class="adv-tripday__big">${n.time ? `<span class="adv-tripday__time">${esc(n.time)}</span>` : ''}${esc(n.name)}</p>
    ${n.transit ? `<p class="adv-tripday__line">🚌 ${esc(n.transit)}</p>` : ''}
    ${n.mustTry ? `<p class="adv-tripday__line">⭐ ${esc(n.mustTry)}</p>` : ''}
    ${n.tip ? `<p class="adv-tripday__line">💡 ${esc(n.tip)}</p>` : ''}
    ${n.address ? `<p class="adv-tripday__line">📍 ${esc(n.address)}</p>` : ''}
    <div class="adv-tripday__actions">
      ${nav ? `<a class="adv-tripday__btn" href="${esc(nav)}" target="_blank" rel="noopener">🧭 導航過去</a>` : ''}
      ${live && n.placeId != null ? `<button type="button" class="adv-tripday__btn adv-tripday__btn--primary" data-trip-arrive="${n.placeId}">🏁 到了，打卡</button>` : ''}
    </div>
  </div>`;
}

/**
 * 🎒 旅途中首頁：今天有排行程或選好懶人包時，整頁最上面直接是今天走到哪、下一站。
 * 資料用離線版那份（跟 LINE「下一站」同一套規則）；打卡完 refresh 會重存一次，這塊跟著更新。過了這天就不見
 */
export function renderTripDay(snap: OfflineSnapshot | null, onArrive: (placeId: number) => void, onSkip: (logId: number, title: string) => void, today = todayTaipei()): void {
  const mount = document.getElementById('adv-tripday');
  if (!mount) return;
  const day = snap?.days.find((d) => d.date === today);
  const { title, steps } = day ? tripSteps(day) : { title: '', steps: [] as TripStep[] };
  if (!day || !steps.length) {
    mount.hidden = true;
    mount.innerHTML = '';
    document.body.classList.remove('adv-trip-today');
    return;
  }
  const next = nextStepIndex(steps);
  const doneCount = steps.filter((s) => s.done).length;
  // 只有「👍 就去這條」選來的才能一鍵說沒去；排進 🧭 行程的用那邊的「↩️ 退回」
  const skipLogId = !day.places.length && !doneCount ? day.guides[0]?.logId : undefined;
  mount.innerHTML = `
    <div class="adv-tripday__head">
      <h2 class="adv-tripday__title">🎒 今天${tripDayStatus(steps)}：${esc(title)}</h2>
      <span class="adv-tripday__progress">走了 ${doneCount}／${steps.length} 站</span>
    </div>
    ${tripNextHTML(day, true)}
    <ol class="adv-tripday__steps">${steps
      .map(
        (s, i) => `<li class="adv-tripday__step${s.done ? ' is-done' : ''}${i === next ? ' is-next' : ''}">
          <span class="adv-tripday__mark" aria-hidden="true">${s.done ? '✅' : i === next ? '👉' : '⬜'}</span>
          ${s.time ? `<span class="adv-tripday__time">${esc(s.time)}</span>` : ''}${esc(s.name)}
          ${!s.done && i !== next && s.placeId != null ? `<button type="button" class="adv-tripday__mini" data-trip-arrive="${s.placeId}" title="跳過前面，直接打卡這站">🏁</button>` : ''}
        </li>`
      )
      .join('')}</ol>
    ${skipLogId != null ? '<div class="adv-tripday__actions"><button type="button" class="adv-tripday__btn" data-trip-skip>❌ 今天沒去</button></div>' : ''}
  `;
  mount.querySelector<HTMLButtonElement>('[data-trip-skip]')?.addEventListener('click', () => {
    if (skipLogId != null) onSkip(skipLogId, title);
  });
  mount.querySelectorAll<HTMLButtonElement>('[data-trip-arrive]').forEach((btn) =>
    btn.addEventListener('click', () => onArrive(Number(btn.dataset.tripArrive)))
  );
  mount.hidden = false;
  document.body.classList.add('adv-trip-today');
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

/**
 * 整頁的離線版。preview＝有網路時從「👀 看離線版」打開（有關閉鈕）；
 * 不是 preview＝真的連不上（有「🔄 再連一次」，收到 online 事件時提示可以重新整理）
 */
export function showOfflineView(snap: OfflineSnapshot, opts: { preview: boolean }): void {
  document.querySelector('.adv-offline')?.remove();
  const today = todayTaipei();
  const days = snap.days;
  let current = days.find((d) => d.date === today)?.date ?? days[0]?.date ?? null;

  const view = document.createElement('div');
  view.className = 'adv-offline';
  view.setAttribute('role', 'dialog');
  view.setAttribute('aria-label', '離線行程');
  const when = savedAtText(snap.savedAt);

  const render = () => {
    const day = days.find((d) => d.date === current) ?? null;
    view.innerHTML = `
      <div class="adv-offline__inner">
        <header class="adv-offline__top">
          <div class="adv-offline__title">📴 離線行程</div>
          ${opts.preview ? '<button type="button" class="adv-offline__btn" data-offline="close">✕ 關閉</button>' : '<button type="button" class="adv-offline__btn" data-offline="retry">🔄 再連一次</button>'}
        </header>
        <p class="adv-offline__note" data-offline-note>${
          opts.preview
            ? `沒訊號時打開破關地圖會看到這頁。資料是 ${esc(when)} 存的，有網路時打開一次就會更新。`
            : `現在連不上網，這是 ${esc(when)} 存在這支手機的行程。`
        }</p>
        ${
          days.length > 1
            ? `<div class="adv-offline__days">${days
                .map((d) => `<button type="button" class="adv-offline__day${d.date === current ? ' is-on' : ''}" data-offline-day="${esc(d.date)}">${esc(offlineDayLabel(d.date))}</button>`)
                .join('')}</div>`
            : ''
        }
        ${
          day
            ? `<div class="adv-offline__dayhead">
                <h2 class="adv-offline__date">${esc(offlineDayLabel(day.date))}</h2>
                <button type="button" class="adv-offline__btn" data-offline="copy">📋 複製文字</button>
              </div>
              ${dayHTML(day)}`
            : `<p class="adv-offline__empty">存的資料裡沒有今天以後的行程。下次出門前，有網路時先打開破關地圖一次，或在 LINE 打「離線行程」。</p>`
        }
        <p class="adv-offline__foot">🗺️ 地圖要手機先下載 Google 離線地圖才開得了。照片、天氣、記帳這些要有網路。</p>
      </div>
    `;
  };
  render();

  view.addEventListener('click', async (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-offline], [data-offline-day]');
    if (!el) return;
    if (el.dataset.offlineDay) {
      current = el.dataset.offlineDay;
      render();
      view.scrollTop = 0;
      return;
    }
    const action = el.dataset.offline;
    if (action === 'close') {
      view.remove();
      document.body.classList.remove('adv-offline-open');
    } else if (action === 'retry') {
      location.reload();
    } else if (action === 'copy') {
      const day = days.find((d) => d.date === current);
      if (day) showToast((await copyText(offlineDayText(day))) ? '📋 已複製，可以貼到備忘錄或 LINE' : '複製失敗，請長按文字自己選');
    }
  });

  if (!opts.preview) {
    window.addEventListener(
      'online',
      () => {
        const note = view.querySelector('[data-offline-note]');
        if (note) note.textContent = '有訊號了，按「🔄 再連一次」看最新的。';
      },
      { once: true }
    );
  }

  document.body.classList.add('adv-offline-open');
  document.body.appendChild(view);
}

/**
 * 註冊 sw.js（存網頁本身，沒訊號時才打得開頁面）。第一次註冊時這頁的檔案已經載完、沒經過 sw.js，
 * 所以等它接手後把這頁用到的檔案網址交給它補存
 */
export function registerOfflineWorker(): void {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  navigator.serviceWorker
    .register('/adventure-map/sw.js', { scope: '/adventure-map/' })
    .then(() => navigator.serviceWorker.ready)
    .then((reg) => {
      const urls = [
        location.href.split('#')[0],
        ...performance.getEntriesByType('resource').map((e) => e.name),
      ];
      reg.active?.postMessage({ type: 'adv-cache-urls', urls });
    })
    .catch((err) => console.warn('離線網頁沒註冊成功', err));
}
