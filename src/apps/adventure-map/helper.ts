/**
 * 懶人包分頁的「🤖 小幫手」：旅遊快訊、推薦準不準、一年前的今天、回憶、行程健檢、附近名店（/web-text），
 * 以及去哪玩、明天排一天、順路排路線、附近交通、約中間、幫我選、二選一偵探（/web-ask，回 LINE 同一張卡的文字與按鈕）。
 * 每一顆都請 LINE bot 跑跟 LINE 同名指令同一支函式，兩邊不會各算一套。用到才動態載入
 */
import type { WebAskRequest, WebButton, WebReply, WebTextRequest } from './supabase';

/** 回 null 表示使用者取消（沒選身分、沒輸入密碼），不顯示錯誤 */
export type AskHelper = (req: WebTextRequest) => Promise<string | null>;
export type AskLine = (req: WebAskRequest) => Promise<WebReply[] | null>;

/** 跟 LINE 打字一樣的指令；有 fill 的先放進輸入框讓人補完 */
const ASKS: { label: string; text?: string; fill?: string; title: string }[] = [
  { label: '🗺️ 去哪玩', text: '去哪玩', title: '跟 LINE「去哪玩」同一套：看天氣、空品、營業時間挑路線' },
  { label: '📅 明天排一天', fill: '排一天 明天 ', title: '一句話排一天，例如「排一天 明天 下午 咖啡 展覽 預算1500」' },
  { label: '🧭 順路排路線', fill: '排路線 ', title: '幾個地點排出最順的順序，例如「排路線 士林夜市 北美館 圓山」' },
  { label: '🚌 附近交通', text: '附近交通', title: '附近的 YouBike 與公車（會用網頁定位）' },
  { label: '🤝 約中間', text: '約中間', title: '兩人 1 小時內的位置算中間點找吃的（會用網頁定位）' },
  { label: '🎲 幫我選', fill: '抽 ', title: '轉盤抽籤，例如「抽 拉麵 咖哩 麥當勞」' },
  { label: '🕵️ 二選一', text: '二選一', title: '偏好偵探：五題二選一，之後去哪玩會參考' },
];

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

export function renderHelperCard(mount: HTMLElement, ask: AskHelper, askLine: AskLine): void {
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
      <div class="adv-helper__btns adv-helper__btns--line">
        ${ASKS.map((a, i) => `<button type="button" class="adv-guide-season" data-ask="${i}" title="${esc(a.title)}">${a.label}</button>`).join('')}
      </div>
      <form class="adv-helper__recall" data-helper-ask>
        <input type="text" class="adv-helper__input" maxlength="120" placeholder="💬 跟在 LINE 打字一樣，例如「抽 拉麵 咖哩」" aria-label="跟 LINE 小幫手說" />
        <button type="submit" class="adv-guide-season">問</button>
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

  // ───── /web-ask：回 LINE 的卡片轉成文字＋按鈕，按鈕再問一次 ─────
  let last: WebAskRequest | null = null;

  const repliesHTML = (replies: WebReply[]) =>
    replies
      .map((r, ri) => {
        const btns = r.buttons
          .map((b, bi) =>
            b.url
              ? `<a class="adv-guide-season" href="${esc(b.url)}" target="_blank" rel="noopener noreferrer">${esc(b.label)}</a>`
              : `<button type="button" class="adv-guide-season" data-reply="${ri}:${bi}">${esc(b.label)}</button>`
          )
          .join('');
        return `<div class="adv-helper__reply">${r.text ? `<div>${helperHTML(r.text)}</div>` : ''}${btns ? `<div class="adv-helper__btns">${btns}</div>` : ''}</div>`;
      })
      .join('');

  const runLine = async (req: WebAskRequest) => {
    if (busy) return;
    busy = true;
    out.hidden = false;
    out.innerHTML = '<p class="adv-helper__wait">問 LINE 小幫手中…</p>';
    try {
      const replies = await askLine(req);
      if (replies == null) {
        out.hidden = true;
        return;
      }
      last = req;
      out.innerHTML = repliesHTML(replies.length ? replies : [{ text: '沒有內容', buttons: [] }]);
      out.querySelectorAll<HTMLButtonElement>('[data-reply]').forEach((btn) => {
        const [ri, bi] = (btn.dataset.reply ?? '').split(':').map(Number);
        const b: WebButton | undefined = replies[ri]?.buttons[bi];
        if (b) btn.addEventListener('click', () => void pressLine(b));
      });
    } catch (err) {
      console.warn('LINE 小幫手失敗', err);
      out.innerHTML = '<p class="adv-helper__wait">暫時問不到，等一下再按一次</p>';
    } finally {
      busy = false;
    }
  };

  /** 位置按鈕：拿網頁定位，把上一個問題帶位置重問；其他按鈕等於在 LINE 按同一顆 */
  const pressLine = async (b: WebButton) => {
    if (b.location) {
      const at = await currentPosition();
      if (!at) {
        out.insertAdjacentHTML('beforeend', '<p class="adv-helper__wait">拿不到位置，請允許網頁讀取位置後再按一次</p>');
        return;
      }
      if (last) await runLine({ ...last, ...at });
      return;
    }
    if (b.text) await runLine({ text: b.text });
    else if (b.data) await runLine({ data: b.data });
  };

  /** 附近交通、約中間要位置：先拿網頁定位一起送，拿不到就照 LINE 用存的位置 */
  const needsPlace = (text: string) => /交通|公車|youbike|ubike|中間/i.test(text);
  const askText = async (text: string) => {
    const at = needsPlace(text) ? await currentPosition() : null;
    await runLine(at ? { text, ...at } : { text });
  };

  const askForm = mount.querySelector<HTMLFormElement>('[data-helper-ask]')!;
  const askInput = askForm.querySelector<HTMLInputElement>('input')!;
  askForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = askInput.value.trim();
    if (text) void askText(text);
  });
  mount.querySelectorAll<HTMLButtonElement>('[data-ask]').forEach((btn) => {
    const a = ASKS[Number(btn.dataset.ask)];
    btn.addEventListener('click', () => {
      if (a.text) {
        void askText(a.text);
        return;
      }
      askInput.value = a.fill ?? '';
      askInput.focus();
    });
  });
}
