/**
 * 懶人包分頁的「🤖 小幫手」：旅遊快訊、推薦準不準、一年前的今天、回憶、行程健檢、附近名店（/web-text），
 * 以及去哪玩、明天排一天、順路排路線、附近交通、約中間、幫我選、二選一偵探（/web-ask，回 LINE 同一張卡的文字與按鈕）。
 * 按鈕清單跟 LINE「📋 全部功能」同一份（menu.ts）；要補內容的（黃色）按了會列出可點的詞。
 * 每一顆都請 LINE bot 跑跟 LINE 同名指令同一支函式，兩邊不會各算一套。用到才動態載入
 */
import { MENU_GROUPS, type MenuFill, type MenuItem } from '../../../supabase/functions/line-webhook/menu';
import type { WebAskRequest, WebButton, WebReply, WebTextRequest } from './supabase';

/** 回 null 表示使用者取消（沒選身分、沒輸入密碼），不顯示錯誤 */
export type AskHelper = (req: WebTextRequest) => Promise<string | null>;
export type AskLine = (req: WebAskRequest) => Promise<WebReply[] | null>;

/** 網頁能用的項目；其他功能網頁有自己的畫面，或只適合在 LINE 用 */
const GROUPS = MENU_GROUPS.map((g) => ({ title: g.title, items: g.items.filter((i) => i.web || i.webText) })).filter((g) => g.items.length);
const ITEMS: MenuItem[] = GROUPS.flatMap((g) => g.items);

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** 先跳脫再把網址變連結；只認 https，避免把別的東西做成可點的 */
export function helperHTML(text: string): string {
  return esc(text).replace(/https:\/\/[^\s<]+/g, (url) => {
    const short = url.replace(/^https:\/\/(www\.)?/, '').slice(0, 32);
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${short}…</a>`;
  });
}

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

const PANEL_KEY = 'adv_panel_open_helper';

function isPanelOpen(): boolean {
  try {
    return localStorage.getItem(PANEL_KEY) === '1';
  } catch {
    return false;
  }
}

function savePanelOpen(open: boolean): void {
  try {
    localStorage.setItem(PANEL_KEY, open ? '1' : '0');
  } catch {
    // 無痕或儲存空間受限時忽略
  }
}

export function renderHelperCard(mount: HTMLElement, ask: AskHelper, askLine: AskLine): void {
  if (mount.dataset.ready === '1') return;
  mount.dataset.ready = '1';
  mount.hidden = false;
  mount.innerHTML = `
    <details class="adv-helper adv-panel" aria-label="小幫手"${isPanelOpen() ? ' open' : ''}>
      <summary class="adv-panel__summary adv-helper__head">
        <span class="adv-panel__title">🤖 小幫手</span>
        <span class="adv-helper__sub">跟 LINE 同一套</span>
      </summary>
      <div class="adv-panel__body adv-helper__body">
        ${GROUPS.map(
          (g) => `<div class="adv-helper__group">
          <div class="adv-helper__title">${esc(g.title)}</div>
          <div class="adv-helper__btns">${g.items
            .map((i) => `<button type="button" class="adv-guide-season${i.fill ? ' adv-helper__fill' : ''}" data-item="${ITEMS.indexOf(i)}" title="${esc(i.hint)}">${esc(i.label)}</button>`)
            .join('')}</div>
        </div>`
        ).join('')}
        <form class="adv-helper__recall" data-helper-recall>
          <input type="text" class="adv-helper__input" maxlength="30" placeholder="🔎 回憶：輸入去過的地點" aria-label="回憶：輸入去過的地點" />
          <button type="submit" class="adv-guide-season">那天做了什麼</button>
        </form>
        <div class="adv-helper__guide" data-helper-guide hidden></div>
        <form class="adv-helper__recall" data-helper-ask>
          <input type="text" class="adv-helper__input" maxlength="120" placeholder="💬 跟在 LINE 打字一樣，例如「抽 拉麵 咖哩」" aria-label="跟 LINE 小幫手說" />
          <button type="submit" class="adv-guide-season">問</button>
        </form>
        <div class="adv-helper__out" aria-live="polite" hidden></div>
      </div>
    </details>`;

  const details = mount.querySelector<HTMLDetailsElement>('details.adv-panel');
  details?.addEventListener('toggle', () => savePanelOpen(details.open));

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

  const runText = (item: MenuItem) => {
    const kind = item.webText;
    if (!kind) return;
    void run(item.label.replace(/^\S+\s/, ''), async () => {
      if (kind === 'food_lists') {
        const at = await currentPosition();
        return at ? { kind, ...at } : { kind };
      }
      if (kind === 'checkup') return { kind, date: null };
      return { kind };
    });
  };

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
  const guide = mount.querySelector<HTMLElement>('[data-helper-guide]')!;

  /** 要補內容的指令：開頭先放進輸入框，列出可以直接按的句子與可以接上去的詞 */
  const openGuide = (item: MenuItem, fill: MenuFill) => {
    const chips = (list: string[] | undefined, attr: string) =>
      (list ?? []).map((t) => `<button type="button" class="adv-guide-season" ${attr}="${esc(t)}">${esc(t)}</button>`).join('');
    guide.hidden = false;
    guide.innerHTML = `
      <div class="adv-helper__title">${esc(item.label)}：${esc(item.hint)}</div>
      ${fill.words ? `<div>點幾個詞接上去，再按「問」</div><div class="adv-helper__btns">${chips(fill.words, 'data-word')}</div>` : `<div>例如「${esc(fill.example)}」</div>`}
      ${fill.ready ? `<div>或直接用現成的</div><div class="adv-helper__btns">${chips(fill.ready, 'data-ready')}</div>` : ''}`;
    askInput.value = fill.prefix;
    guide.querySelectorAll<HTMLButtonElement>('[data-word]').forEach((b) =>
      b.addEventListener('click', () => {
        askInput.value = `${askInput.value.trimEnd()} ${b.dataset.word}`.trimStart();
      })
    );
    guide.querySelectorAll<HTMLButtonElement>('[data-ready]').forEach((b) =>
      b.addEventListener('click', () => {
        askInput.value = b.dataset.ready ?? '';
        void askText(askInput.value);
      })
    );
    // 有詞可點的不搶焦點，手機才不會跳出鍵盤把詞蓋住
    if (!fill.words) askInput.focus();
  };

  mount.querySelectorAll<HTMLButtonElement>('[data-item]').forEach((btn) => {
    const item = ITEMS[Number(btn.dataset.item)];
    btn.addEventListener('click', () => {
      if (item.fill) {
        openGuide(item, item.fill);
        return;
      }
      guide.hidden = true;
      if (item.webText) runText(item);
      else if (item.text) void askText(item.text);
    });
  });
}
