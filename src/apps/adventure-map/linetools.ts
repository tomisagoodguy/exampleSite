/**
 * 網頁版的「🔗 貼連結收藏」「📍 附近有什麼」「📷 照片打卡」，和 LINE bot 用同一套算法：
 * - 連結解析與存法在 LINE bot（/link），網頁只負責貼上與選候選
 * - 附近清單用 line-webhook/nearby.ts，照片位置用 exif.ts，打卡判斷用 checkin.ts
 * 用到才動態載入
 */
import { nearBox, nearbyPicks, distanceText, categoryEmoji, FOOD_WIDE_KM, GUIDE_KM, type NearGuide, type NearListed, type NearPlace, type NearbyPicks } from '../../../supabase/functions/line-webhook/nearby';
import { readExif } from '../../../supabase/functions/line-webhook/exif';
import { pickCheckin, photoDate, type CheckinPlace } from '../../../supabase/functions/line-webhook/checkin';
import { esc, openModal, showToast } from './ui';
import { fetchNearbyData, webLink, type WebLinkOption } from './supabase';
import type { PlaceEntry } from '../../shared/types';

export interface LineToolsDeps {
  places: () => PlaceEntry[];
  /** 拿密碼與身分；使用者取消回 null */
  auth: () => Promise<{ passphrase: string; person: string } | null>;
  /** 用網站原本的「標記已去過」流程（會問日期與筆記） */
  markDone: (place: PlaceEntry, date?: string) => Promise<void>;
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

export async function openLinkSave(deps: LineToolsDeps): Promise<void> {
  const { root, close } = openModal(`
    <h3>🔗 貼連結收藏</h3>
    <p class="adv-lt-hint">Google 地圖、IG 貼文或部落格文章的網址都可以，跟傳給 LINE bot 一樣：找到地點就放進提案中並幫你按 ❤️，美食名單上的店會標出來。</p>
    <input type="url" id="adv-lt-url" placeholder="https://maps.app.goo.gl/…" inputmode="url" autocomplete="off" />
    <div class="adv-lt-result" id="adv-lt-result"></div>
    <div class="adv-modal-actions">
      <button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lt-cancel">關閉</button>
      <button class="adv-modal-btn adv-modal-btn--primary" id="adv-lt-go">找地點</button>
    </div>
  `);
  const input = root.querySelector('#adv-lt-url') as HTMLInputElement;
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

  go.addEventListener('click', async () => {
    const url = input.value.trim();
    if (!/^https?:\/\//i.test(url)) {
      out.innerHTML = '<p class="adv-lt-hint">請貼上 http 開頭的網址</p>';
      return;
    }
    const auth = await deps.auth();
    if (!auth) return;
    go.disabled = true;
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
        .map(({ item, km }) => `<li>${categoryEmoji(item.category)} ${esc(item.name)} <small>${distanceText(km)}</small></li>`)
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
        .map(({ item, km }) => `<li>${esc(item.title)} <small>最近一站 ${distanceText(km)}</small></li>`)
        .join('')}</ul>`
    );
  }
  if (picks.doneCount) sections.push(`<p class="adv-lt-hint">這附近你們已經去過 ${picks.doneCount} 個地方 🏁</p>`);
  return sections.length ? sections.join('') : '<p class="adv-lt-hint">這附近還沒有清單上的地點或名單美食</p>';
}

export async function openNearby(): Promise<void> {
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
  } catch (err) {
    console.warn('附近有什麼讀取失敗', err);
    out.innerHTML = '<p class="adv-lt-hint">暫時讀不到，等一下再試一次</p>';
  }
}

// ─── 📷 照片打卡 ───

const HEAD_BYTES = 256 * 1024;

export function openPhotoCheckin(deps: LineToolsDeps): void {
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = 'image/jpeg,image/*';
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    const info = readExif(new Uint8Array(await f.slice(0, HEAD_BYTES).arrayBuffer()));
    const today = todayTaipei();
    const date = photoDate(info.takenAt) ?? today;
    const gps = info.lat != null && info.lng != null ? { lat: info.lat, lng: info.lng } : null;
    // 照片沒位置、又是今天拍的：用現在的位置當候選
    const near = !gps && date === today ? await currentPosition() : null;
    const all = deps.places();
    const byId = new Map(all.map((p) => [p.id, p]));
    const candidates: CheckinPlace[] = all.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      status: p.status,
      lat: p.lat ?? null,
      lng: p.lng ?? null,
      visit_date: p.visit_date ?? null,
    }));
    const pick = pickCheckin(candidates, { gps, near, date });
    const visitDate = date > today ? today : date;
    if (pick.sure) {
      const place = byId.get(pick.sure.id);
      if (place) {
        showToast(`📷 照片是在「${place.name}」拍的`);
        await deps.markDone(place, visitDate);
      }
      return;
    }
    if (!pick.options.length) {
      showToast(gps ? '照片附近沒有清單上的地點，可以直接在卡片上按「去過了」' : '這張照片沒有位置資訊，可以直接在卡片上按「去過了」');
      return;
    }
    const { root, close } = openModal(`
      <h3>📷 這張是在哪拍的？</h3>
      <p class="adv-lt-hint">${pick.basis === 'gps' ? '照片附近有這幾個' : pick.basis === 'near' ? '你現在附近有這幾個' : '這天行程上有這幾個'}</p>
      <div class="adv-lt-result">${pick.options
        .map((p, i) => `<button class="adv-lt-option" data-i="${i}"><strong>🏁 ${esc(p.name)}</strong></button>`)
        .join('')}</div>
      <div class="adv-modal-actions"><button class="adv-modal-btn adv-modal-btn--ghost" id="adv-lt-close">都不是</button></div>
    `);
    root.querySelector('#adv-lt-close')?.addEventListener('click', close);
    root.querySelectorAll<HTMLButtonElement>('.adv-lt-option').forEach((b) =>
      b.addEventListener('click', async () => {
        const place = byId.get(pick.options[Number(b.dataset.i)].id);
        close();
        if (place) await deps.markDone(place, visitDate);
      })
    );
  });
  file.click();
}
