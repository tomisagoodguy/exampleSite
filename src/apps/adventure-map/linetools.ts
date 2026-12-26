/**
 * 網頁版的「🔗 貼連結收藏」「📍 附近有什麼」，和 LINE bot 用同一套算法：
 * - 連結解析與存法在 LINE bot（/link），網頁只負責貼上與選候選
 * - 附近清單用 line-webhook/nearby.ts
 * 用到才動態載入
 */
import { nearBox, nearbyPicks, distanceText, categoryEmoji, FOOD_WIDE_KM, GUIDE_KM, type NearGuide, type NearListed, type NearPlace, type NearbyPicks } from '../../../supabase/functions/line-webhook/nearby';
import { esc, openModal, showToast } from './ui';
import { fetchNearbyData, webLink, type WebLinkOption, type WebPasteItem } from './supabase';
import type { PlaceEntry } from '../../shared/types';

export interface LineToolsDeps {
  places: () => PlaceEntry[];
  /** 拿密碼與身分；使用者取消回 null */
  auth: () => Promise<{ passphrase: string; person: string } | null>;
  refresh: () => Promise<void>;
}

const todayTaipei = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date());

function currentPosition(): Promise<{ lat: number; lng: number } | null> {
  if (!('geolocation' in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 5 * 60_000 }
    );
  });
}

const mapsLink = (name: string, address: string | null) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address ? `${name} ${address}` : name)}`;

// ─── 🔗 貼連結收藏 ───

/** 一個 http 網址、沒有別的字：走原本的連結解析 */
const singleUrl = (text: string): string | null => {
  const t = text.trim();
  return /^https?:\/\/\S+$/i.test(t) ? t : null;
};

/** 一次最多勾幾個（跟 LINE 的 PASTE_MAX 一樣） */
const PASTE_PICK_MAX = 12;

export async function openLinkSave(deps: LineToolsDeps): Promise<void> {
  const { root, close } = openModal(`
    <h3>🔗 貼連結或貼文收藏</h3>
    <p class="adv-lt-hint">貼 Google 地圖、IG、部落格的網址，或直接貼整段文字（部落格內文、IG 說明、ChatGPT 排的行程），跟傳給 LINE bot 一樣：網址找到地點就收藏；文字會拆成地點讓你勾。</p>
    <textarea id="adv-lt-url" class="adv-lt-input" rows="4" placeholder="https://maps.app.goo.gl/… 或貼一段行程文字" autocomplete="off"></textarea>
    <div class="adv-lt-result" id="adv-lt-result"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lt-cancel">關閉</button>
      <button class="adv-modal-btn adv-modal-btn--primary" id="adv-lt-go">找地點</button>
    </div>
  `);
  const input = root.querySelector('#adv-lt-url') as HTMLTextAreaElement;
  const out = root.querySelector('#adv-lt-result') as HTMLElement;
  const go = root.querySelector('#adv-lt-go') as HTMLButtonElement;
  root.querySelector('#adv-lt-cancel')?.addEventListener('click', close);
  input.focus();

  const save = async (opt: WebLinkOption) => {
    const auth = await deps.auth();
    if (!auth) return;
    out.innerHTML = '<p class="adv-lt-hint">收藏中…</p>';
    try {
      const res = await webLink(auth.passphrase, auth.person, { action: 'save', pick: opt.pick });
      close();
      showToast(String(res.text ?? '收藏好了').split('\n')[0]);
      await deps.refresh();
    } catch (err) {
      console.warn('連結收藏失敗', err);
      out.innerHTML = '<p class="adv-lt-hint">沒有存成功，等一下再試一次</p>';
    }
  };

  const resolveUrl = async (url: string) => {
    const auth = await deps.auth();
    if (!auth) return;
    out.innerHTML = '<p class="adv-lt-hint">讀取中…</p>';
    try {
      const res = await webLink(auth.passphrase, auth.person, { action: 'resolve', url });
      const options: WebLinkOption[] = res.sure ? [{ label: `📌 ${res.sure.n}`, address: res.sure.a ?? null, badges: [], pick: res.sure }] : res.options ?? [];
      if (!options.length) {
        out.innerHTML = `<p class="adv-lt-hint">${esc(res.failure ?? '認不出這個連結在講哪裡')}，也可以用右下角 ＋ 手動新增</p>`;
        return;
      }
      out.innerHTML =
        `<p class="adv-lt-hint">${res.sure ? '找到了：' : '可能是這幾個，要收藏哪一個？'}</p>` +
        options
          .map(
            (o, i) =>
              `<button class="adv-lt-option" data-i="${i}"><strong>${esc(o.label)}</strong>` +
              `${o.badges.length ? `<span class="adv-lt-badges">${esc(o.badges.slice(0, 2).join('・'))}</span>` : ''}` +
              `${o.address ? `<small>${esc(o.address)}</small>` : ''}</button>`
          )
          .join('');
      out.querySelectorAll<HTMLButtonElement>('.adv-lt-option').forEach((b) =>
        b.addEventListener('click', () => save(options[Number(b.dataset.i)]))
      );
    } catch (err) {
      console.warn('連結解析失敗', err);
      out.innerHTML = '<p class="adv-lt-hint">連結暫時讀不到，等一下再試一次</p>';
    }
  };

  const savePicked = async (names: string[], btn: HTMLButtonElement) => {
    const auth = await deps.auth();
    if (!auth) return;
    btn.disabled = true;
    btn.textContent = '收藏中…';
    try {
      const res = await webLink(auth.passphrase, auth.person, { action: 'paste-save', names });
      close();
      const first = res.saved ? `📌 收藏了 ${res.saved} 個地點${res.nameOnly ? `（${res.nameOnly} 個還沒有地址）` : ''}` : String(res.text ?? '收藏好了').split('\n')[0];
      showToast(first);
      await deps.refresh();
    } catch (err) {
      console.warn('貼文收藏失敗', err);
      btn.disabled = false;
      btn.textContent = '再試一次';
      out.querySelector('.adv-lt-paste-err')?.remove();
      btn.insertAdjacentHTML('beforebegin', '<p class="adv-lt-hint adv-lt-paste-err">沒有存成功，等一下再試一次</p>');
    }
  };

  const resolveText = async (text: string) => {
    const auth = await deps.auth();
    if (!auth) return;
    out.innerHTML = '<p class="adv-lt-hint">拆地點中…</p>';
    try {
      const { items } = await webLink(auth.passphrase, auth.person, { action: 'paste', text });
      if (!items?.length) {
        out.innerHTML = '<p class="adv-lt-hint">這段文字裡找不到地點名稱。可以一行一個地點再貼一次，或用右下角 ＋ 手動新增</p>';
        return;
      }
      const tag = (it: WebPasteItem) => (it.existing ? (it.existing.status === 'done' ? '去過了' : '已在清單') : '');
      out.innerHTML =
        `<p class="adv-lt-hint">拆出 ${items.length} 個地點，勾要收藏的（新的會查地址、放進提案並幫你按 ❤️）：</p>` +
        `<div class="adv-lt-checklist">${items
          .map((it, i) => {
            const t = tag(it);
            const checked = it.existing?.status === 'done' ? '' : ' checked';
            return (
              `<label class="adv-lt-check"><input type="checkbox" data-i="${i}"${checked} />` +
              `<span>${esc(it.name)}${t ? ` <small>（${t}）</small>` : ''}</span></label>`
            );
          })
          .join('')}</div>` +
        '<button class="adv-modal-btn adv-modal-btn--primary adv-lt-paste-save" type="button"></button>';
      const boxes = Array.from(out.querySelectorAll<HTMLInputElement>('.adv-lt-check input'));
      const btn = out.querySelector('.adv-lt-paste-save') as HTMLButtonElement;
      const picked = () => boxes.filter((b) => b.checked).map((b) => items[Number(b.dataset.i)].name);
      const sync = () => {
        const n = picked().length;
        btn.disabled = n === 0 || n > PASTE_PICK_MAX;
        btn.textContent = n > PASTE_PICK_MAX ? `一次最多 ${PASTE_PICK_MAX} 個` : n ? `📌 收藏勾選的 ${n} 個` : '先勾要收藏的';
      };
      boxes.forEach((b) => b.addEventListener('change', sync));
      sync();
      btn.addEventListener('click', () => savePicked(picked(), btn));
    } catch (err) {
      console.warn('貼文拆地點失敗', err);
      out.innerHTML = '<p class="adv-lt-hint">網站暫時讀不到，等一下再貼一次</p>';
    }
  };

  go.addEventListener('click', async () => {
    const text = input.value.trim();
    if (!text) {
      out.innerHTML = '<p class="adv-lt-hint">先貼上網址或一段文字</p>';
      return;
    }
    if (text.length > 8000) {
      out.innerHTML = '<p class="adv-lt-hint">文字太長了，貼行程那一段就好（8000 字以內）</p>';
      return;
    }
    go.disabled = true;
    try {
      const url = singleUrl(text);
      if (url) await resolveUrl(url);
      else await resolveText(text);
    } finally {
      go.disabled = false;
    }
  });
}

// ─── 📍 附近有什麼 ───

function nearbyHTML(picks: NearbyPicks): string {
  const sections: string[] = [];
  if (picks.wish.length) {
    sections.push(
      `<h4>📝 想做清單</h4><ul>${picks.wish
        .map(
          ({ item, km }) =>
            `<li>${categoryEmoji(item.category)} <a href="${esc(mapsLink(item.name, item.address ?? null))}" target="_blank" rel="noopener noreferrer">${esc(item.name)}</a> ` +
            `<small>${distanceText(km)}</small></li>`
        )
        .join('')}</ul>`
    );
  }
  if (picks.food.length) {
    sections.push(
      `<h4>🏅 名單美食（${picks.foodKm} 公里內）</h4><ul>${picks.food
        .map(
          ({ item, km }) =>
            `<li><a href="${esc(mapsLink(item.name, item.address))}" target="_blank" rel="noopener noreferrer">${esc(item.name)}</a> ` +
            `<small>${esc(item.badges.slice(0, 2).join('・'))}・${distanceText(km)}</small></li>`
        )
        .join('')}</ul>`
    );
  }
  if (picks.guides.length) {
    sections.push(
      `<h4>🗺️ 經過這裡的懶人包</h4><ul>${picks.guides
        .map(
          ({ item, km }) =>
            `<li><a href="#" class="adv-lt-guide-link" data-near-guide="${item.id}">${esc(item.title)}</a> ` +
            `<small>最近一站 ${distanceText(km)}</small></li>`
        )
        .join('')}</ul>`
    );
  }
  if (picks.doneCount) sections.push(`<p class="adv-lt-hint">這附近你們已經去過 ${picks.doneCount} 個地方 🏁</p>`);
  return sections.length ? sections.join('') : '<p class="adv-lt-hint">這附近還沒有清單上的地點或名單美食</p>';
}

/** 點「經過這裡的懶人包」：由主程式清篩選、切到懶人包分頁並展開那條 */
export async function openNearby(onOpenGuide?: (guideId: number) => void): Promise<void> {
  const { root, close } = openModal(`
    <h3>📍 附近有什麼</h3>
    <div class="adv-lt-result" id="adv-lt-near"><p class="adv-lt-hint">讀取你的位置中…</p></div>
    <div class="adv-modal-actions"><button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lt-close">關閉</button></div>
  `);
  root.querySelector('#adv-lt-close')?.addEventListener('click', close);
  const out = root.querySelector('#adv-lt-near') as HTMLElement;
  const at = await currentPosition();
  if (!at) {
    out.innerHTML = '<p class="adv-lt-hint">拿不到你的位置，請允許瀏覽器使用定位再試一次（LINE 傳位置給 bot 也可以）</p>';
    return;
  }
  try {
    const data = await fetchNearbyData(nearBox(at, FOOD_WIDE_KM), nearBox(at, GUIDE_KM));
    const picks = nearbyPicks(at, {
      listed: data.listed as NearListed[],
      places: data.places as NearPlace[],
      guides: data.guides as NearGuide[],
    });
    out.innerHTML = nearbyHTML(picks);
    out.querySelectorAll<HTMLAnchorElement>('[data-near-guide]').forEach((a) =>
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const id = Number(a.dataset.nearGuide);
        if (!Number.isFinite(id) || !onOpenGuide) return;
        close();
        onOpenGuide(id);
      })
    );
  } catch (err) {
    console.warn('附近有什麼讀取失敗', err);
    out.innerHTML = '<p class="adv-lt-hint">暫時讀不到，等一下再試一次</p>';
  }
}
