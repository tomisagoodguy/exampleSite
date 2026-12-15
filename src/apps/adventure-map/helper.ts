/**
 * 懶人包分頁的「🤖 小幫手」：旅遊快訊、推薦準不準、一年前的今天、回憶、行程健檢、附近名店。
 * 每一顆都請 LINE bot（line-webhook /web-text）跑跟 LINE 同名指令同一支函式，回同一段文字，兩邊不會各算一套。
 * 用到才動態載入
 */
import type { WebTextRequest } from './supabase';

/** 回 null 表示使用者取消（沒選身分、沒輸入密碼），不顯示錯誤 */
export type AskHelper = (req: WebTextRequest) => Promise<string | null>;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** 先跳脫再把網址變連結；只認 https，避免把別的東西做成可點的 */
export function helperHTML(text: string): string {
  return esc(text).replace(/https:\/\/[^\s<]+/g, (url) => {
    const short = url.replace(/^https:\/\/(www\.)?/, '').slice(0, 32);
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${short}…</a>`;
  });
}

const BUTTONS: { kind: 'travel_news' | 'accuracy' | 'year_ago' | 'checkup' | 'food_lists'; label: string; title: string }[] = [
  { kind: 'food_lists', label: '🏅 附近名店', title: '米其林、必比登、500 碗名單裡離你最近的店（跟 LINE「附近名店」一樣）' },
  { kind: 'checkup', label: '🩺 行程健檢', title: '下一次排好的行程：營業時間、順路、時間夠不夠（跟 LINE「健檢」一樣）' },
  { kind: 'travel_news', label: '📰 旅遊快訊', title: '機票優惠、新景點、鐵道消息（跟 LINE「旅遊快訊」一樣）' },
  { kind: 'year_ago', label: '📔 一年前的今天', title: '去年這幾天去了哪、花了什麼' },
  { kind: 'accuracy', label: '🎯 推薦準不準', title: '每日推薦後來有沒有真的去、喜不喜歡' },
];

/** 網頁拿目前位置；拒絕或 8 秒內拿不到就回 null，由 LINE bot 改用 LINE 存的位置或士林站 */
function currentPosition(): Promise<{ lat: number; lng: number } | null> {
  if (!('geolocation' in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 10 * 60_000 }
    );
  });
}

export function renderHelperCard(mount: HTMLElement, ask: AskHelper): void {
  if (mount.dataset.ready === '1') return;
  mount.dataset.ready = '1';
  mount.hidden = false;
  mount.innerHTML = `
    <div class="adv-helper">
      <div class="adv-helper__head">🤖 小幫手<span class="adv-helper__sub">跟 LINE 同一套</span></div>
      <div class="adv-helper__btns">
        ${BUTTONS.map((b) => `<button type="button" class="adv-guide-season" data-helper="${b.kind}" title="${esc(b.title)}">${b.label}</button>`).join('')}
      </div>
      <form class="adv-helper__recall" data-helper-recall>
        <input type="text" class="adv-helper__input" maxlength="30" placeholder="🔎 回憶：輸入去過的地點" aria-label="回憶：輸入去過的地點" />
        <button type="submit" class="adv-guide-season">那天做了什麼</button>
      </form>
      <div class="adv-helper__out" aria-live="polite" hidden></div>
    </div>`;
  const out = mount.querySelector<HTMLElement>('.adv-helper__out')!;
  let busy = false;

  const run = async (label: string, build: () => Promise<WebTextRequest>) => {
    if (busy) return;
    busy = true;
    out.hidden = false;
    out.innerHTML = `<p class="adv-helper__wait">${esc(label)}查詢中…</p>`;
    try {
      const text = await ask(await build());
      if (text == null) {
        out.hidden = true;
        return;
      }
      out.innerHTML = helperHTML(text || `${label}沒有內容`);
    } catch (err) {
      console.warn('小幫手讀取失敗', err);
      out.innerHTML = `<p class="adv-helper__wait">${esc(label)}暫時讀不到，等一下再按一次</p>`;
    } finally {
      busy = false;
    }
  };

  mount.querySelectorAll<HTMLButtonElement>('[data-helper]').forEach((btn) => {
    const kind = btn.dataset.helper as (typeof BUTTONS)[number]['kind'];
    const label = BUTTONS.find((b) => b.kind === kind)?.label.replace(/^\S+\s/, '') ?? '';
    btn.addEventListener('click', () =>
      run(label, async () => {
        if (kind === 'food_lists') {
          const at = await currentPosition();
          return at ? { kind, ...at } : { kind };
        }
        if (kind === 'checkup') return { kind, date: null };
        return { kind };
      })
    );
  });

  const form = mount.querySelector<HTMLFormElement>('[data-helper-recall]')!;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = form.querySelector<HTMLInputElement>('input')!.value.trim();
    if (!q) return;
    void run('回憶', async () => ({ kind: 'recall', q }));
  });
}
