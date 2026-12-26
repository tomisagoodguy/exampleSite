/**
 * 回憶照片：圖檔在私有 Cloudflare R2（Worker 在 workers/photo-store/），紀錄在 Supabase `dating_map_photos`。
 * 搬移期間同時顯示 repo 裡的舊靜態照片（Hugo 建置時由 list.html 掃資料夾注入 window.DATING_MAP_PHOTOS）；
 * 舊照片只要有對應紀錄（包括在垃圾桶裡的）就不再顯示靜態檔。
 */

interface PhotoFolder {
  files: string[];
  /** captions.txt 原文：每行「檔名 說明」 */
  captions: string;
}

/** dating_map_photos 的一列 */
export interface PhotoRecord {
  id: number;
  object_key: string;
  target_kind: 'place' | 'achievement';
  target_id: number;
  target_name: string;
  caption: string;
  bytes: number;
  width: number;
  height: number;
  uploaded_by: string | null;
  created_at: string;
  deleted_at: string | null;
  deleted_by: string | null;
  /** 從 repo 搬來的原路徑，例如 ach-18/01.jpg */
  legacy_path: string | null;
  /** 拍照當地時間 `YYYY-MM-DDTHH:MM:SS`；照片沒寫就是 null */
  taken_at: string | null;
}

export interface Photo {
  src: string;
  thumb: string;
  caption: string;
  /** 舊靜態照片沒有紀錄，不能改說明或刪除 */
  record?: PhotoRecord;
}

declare global {
  interface Window {
    DATING_MAP_PHOTOS?: Record<string, PhotoFolder>;
    DATING_MAP_PHOTO_BASE?: string;
    DATING_MAP_PHOTO_API?: string;
  }
}

/** 一個縮圖列最多顯示幾張，其餘在燈箱裡左右切換 */
const STRIP_MAX = 4;

function parseCaptions(text: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const m = line.trim().match(/^(\S+)\s+(.+)$/);
    if (m) map.set(m[1], m[2].trim());
  }
  return map;
}

/** 照片掛在哪：地點 id，或 `ach-<成就 id>`（直接掛在成就上，地點被刪也還在） */
export type PhotoKey = number | `ach-${number}`;

export function recordPhoto(record: PhotoRecord, api: string, token: string | null): Photo {
  const query = token ? `?t=${encodeURIComponent(token)}` : '';
  return {
    src: `${api}/photos/${record.object_key}.jpg${query}`,
    thumb: `${api}/photos/${record.object_key}.thumb.jpg${query}`,
    caption: record.caption,
    record,
  };
}

/** 把紀錄與舊靜態照片合成「掛在哪 → 照片」；舊照片照原檔名排前面，新照片依上傳順序接在後面 */
export function buildPhotoIndex(input: {
  records: readonly PhotoRecord[];
  legacy: Record<string, PhotoFolder>;
  legacyBase: string;
  api: string;
  token: string | null;
}): Map<string, Photo[]> {
  const { records, legacy, legacyBase, api, token } = input;
  const migrated = new Set(records.map((r) => r.legacy_path).filter((path) => path != null));
  const entries: { key: string; legacyPath: string | null; id: number; photo: Photo }[] = [];

  for (const [key, folder] of Object.entries(legacy)) {
    const captions = parseCaptions(folder.captions || '');
    for (const file of folder.files) {
      const legacyPath = `${key}/${file}`;
      if (migrated.has(legacyPath)) continue;
      const src = legacyBase + legacyPath;
      const photo = { src, thumb: src.replace(/\.jpe?g$/i, '.thumb.jpg'), caption: captions.get(file) || '' };
      entries.push({ key, legacyPath, id: 0, photo });
    }
  }
  for (const record of records) {
    if (record.deleted_at) continue;
    const key = record.target_kind === 'achievement' ? `ach-${record.target_id}` : String(record.target_id);
    entries.push({ key, legacyPath: record.legacy_path, id: record.id, photo: recordPhoto(record, api, token) });
  }

  entries.sort((a, b) => {
    if (a.legacyPath && b.legacyPath) return a.legacyPath < b.legacyPath ? -1 : 1;
    if (a.legacyPath || b.legacyPath) return a.legacyPath ? -1 : 1;
    return a.id - b.id;
  });
  const index = new Map<string, Photo[]>();
  for (const { key, photo } of entries) {
    const list = index.get(key);
    if (list) list.push(photo);
    else index.set(key, [photo]);
  }
  return index;
}

/** 掛的地點或成就已經被刪掉的照片。清單是空的代表沒讀到，不能當成全被刪了 */
export function findLoose(all: readonly PhotoRecord[], placeIds: Iterable<number>, achievementIds: Iterable<number>): PhotoRecord[] {
  const alive = { place: new Set(placeIds), achievement: new Set(achievementIds) };
  return all.filter((r) => !r.deleted_at && alive[r.target_kind].size > 0 && !alive[r.target_kind].has(r.target_id));
}

const DAY_MS = 86_400_000;
/** 跟資料庫 dating_map_photo_restore 的期限一致 */
const TRASH_DAYS = 30;

/** 垃圾桶裡還能救回的照片，最近刪的在前 */
export function findTrash(all: readonly PhotoRecord[], now: number): { record: PhotoRecord; daysLeft: number }[] {
  return all
    .flatMap((record) => {
      if (!record.deleted_at) return [];
      const left = Date.parse(record.deleted_at) + TRASH_DAYS * DAY_MS - now;
      return left > 0 ? [{ record, daysLeft: Math.ceil(left / DAY_MS) }] : [];
    })
    .sort((a, b) => Date.parse(b.record.deleted_at || '') - Date.parse(a.record.deleted_at || ''));
}

// ─── 目前的清單與通行碼 ───

let records: PhotoRecord[] = [];
let token: string | null = null;
let index: Map<string, Photo[]> | null = null;

const photoApi = () => window.DATING_MAP_PHOTO_API || '';

/** 換上新讀到的清單；跟原本一樣就回 false，不用重畫 */
export function setPhotoRecords(next: PhotoRecord[]): boolean {
  if (JSON.stringify(next) === JSON.stringify(records)) return false;
  records = next;
  index = null;
  return true;
}

/** 改完一張（說明、換地方、刪除、救回）直接換掉那一列，不用等重讀 */
export function replacePhotoRecord(next: PhotoRecord) {
  records = records.map((r) => (r.id === next.id ? next : r));
  index = null;
}

export function photoRecord(id: number): PhotoRecord | undefined {
  return records.find((r) => r.id === id);
}

export function loosePhotos(placeIds: Iterable<number>, achievementIds: Iterable<number>): Photo[] {
  return findLoose(records, placeIds, achievementIds).map((r) => recordPhoto(r, photoApi(), token));
}

/** 沒在垃圾桶的全部照片，新的在前；只掛在行程地點、不在相簿裡的也有 */
export function livePhotos(): Photo[] {
  return records.filter((r) => !r.deleted_at).sort((a, b) => b.id - a.id).map((r) => recordPhoto(r, photoApi(), token));
}

export function trashedPhotos(): { photo: Photo; daysLeft: number }[] {
  return findTrash(records, Date.now()).map(({ record, daysLeft }) => ({ photo: recordPhoto(record, photoApi(), token), daysLeft }));
}

/** 換上看照片的通行碼；同一週內拿到的都一樣，沒變就回 false */
export function setPhotoToken(next: string | null): boolean {
  if (next === token) return false;
  token = next;
  index = null;
  return true;
}

export function folderPhotos(key: PhotoKey | string): Photo[] {
  index ??= buildPhotoIndex({
    records,
    legacy: window.DATING_MAP_PHOTOS || {},
    legacyBase: window.DATING_MAP_PHOTO_BASE || '/adventure-map/photos/',
    api: photoApi(),
    token,
  });
  return index.get(String(key)) || [];
}

// ─── 讀不到圖：通行碼過期就換一次再重畫，還是不行就顯示佔位圖 ───

const MISSING_HTML = '<span class="adv-photo-missing" role="img" aria-label="照片暫時讀不到">🖼️</span>';

let renewToken: (() => Promise<void>) | null = null;
/** 失敗的通行碼 → 換過的結果；每個通行碼只換一次，不會反覆重試 */
const renewals = new Map<string, Promise<boolean>>();

/** 回傳有沒有換到不一樣的通行碼（一樣就代表問題不在過期） */
function renewOnce(failed: string): Promise<boolean> {
  if (token !== failed) return Promise.resolve(token != null);
  let job = renewals.get(failed);
  if (!job) {
    job = (renewToken?.() ?? Promise.resolve()).then(() => token != null && token !== failed);
    renewals.set(failed, job);
  }
  return job;
}

/** 圖片網址裡的通行碼；不是 R2 的照片回 null */
function tokenOf(src: string): string | null {
  const api = photoApi();
  return api && src.startsWith(`${api}/photos/`) ? new URL(src).searchParams.get('t') : null;
}

/** 縮圖；還沒拿到通行碼時先放佔位圖，拿到後會重畫 */
export function photoThumbHTML(photo: Photo, alt = photo.caption): string {
  if (photo.record && !token) return MISSING_HTML;
  return `<img src="${esc(photo.thumb)}" alt="${esc(alt)}" loading="lazy" decoding="async">`;
}

/** renew 要負責換通行碼並重畫；換不到就什麼都不做 */
export function setupPhotoFallback(renew: () => Promise<void>) {
  renewToken = renew;
  // error 事件不會冒泡，要在捕獲階段聽
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || img.classList.contains('adv-photo-viewer__img')) return;
    const failed = tokenOf(img.src);
    if (!failed) return;
    img.outerHTML = MISSING_HTML;
    void renewOnce(failed);
  }, true);
}

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** 依序收集多個資料夾的照片當一組（成就牆：成就自己的資料夾＋連結的各地點） */
export function collectPhotos(keys: (PhotoKey | string)[]): Photo[] {
  return keys.flatMap(folderPhotos);
}

/** 卡片上的縮圖列；沒有照片回傳空字串 */
export function photoStripHTML(keys: PhotoKey[]): string {
  const photos = collectPhotos(keys);
  if (!photos.length) return '';
  const more = photos.length - STRIP_MAX;
  const ids = keys.join(',');
  return `
    <div class="adv-photo-strip">
      ${photos.slice(0, STRIP_MAX).map((p, i) => `
        <button type="button" class="adv-photo-thumb" data-photo-ids="${ids}" data-photo-index="${i}" title="${esc(p.caption || '看照片')}">
          ${photoThumbHTML(p)}
          ${i === STRIP_MAX - 1 && more > 0 ? `<span class="adv-photo-more">+${more}</span>` : ''}
        </button>`).join('')}
    </div>
  `;
}

/** 📷 加照片按鈕；點擊由 index.ts 委派處理 */
export function photoAddHTML(kind: PhotoRecord['target_kind'], id: number): string {
  return `<button type="button" class="adv-card-btn adv-card-btn--ghost" data-photo-add="${kind}" data-photo-target="${id}">📷 加照片</button>`;
}

/** 燈箱裡管理照片的動作；取消或失敗回 null（提示由呼叫端顯示） */
export interface PhotoActions {
  editCaption: (record: PhotoRecord) => Promise<PhotoRecord | null>;
  move: (record: PhotoRecord) => Promise<PhotoRecord | null>;
  trash: (record: PhotoRecord) => Promise<PhotoRecord | null>;
  /** 一次選多張刪除或換地方；回傳改到的那幾張 */
  pick: (photos: Photo[]) => Promise<PhotoRecord[]>;
}

let actions: PhotoActions | null = null;

function openViewer(list: Photo[], start: number) {
  const photos = [...list];
  let index = start;
  const root = document.createElement('div');
  root.className = 'adv-photo-viewer';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.innerHTML = `
    <button type="button" class="adv-photo-viewer__close" aria-label="關閉">✕</button>
    <button type="button" class="adv-card-btn adv-photo-viewer__pick" hidden>☑️ 選多張</button>
    <figure class="adv-photo-viewer__figure">
      <img class="adv-photo-viewer__img" alt="" draggable="false">
      <span class="adv-photo-viewer__missing" role="status" hidden>🖼️ 照片暫時讀不到</span>
      <figcaption class="adv-photo-viewer__caption"></figcaption>
      <div class="adv-photo-viewer__tools" hidden>
        <button type="button" class="adv-card-btn" data-viewer-act="editCaption">✏️ 編輯說明</button>
        <button type="button" class="adv-card-btn" data-viewer-act="move">📍 換地方</button>
        <button type="button" class="adv-card-btn adv-card-btn--danger" data-viewer-act="trash">🗑️ 刪除</button>
      </div>
    </figure>
    ${photos.length > 1 ? `
      <button type="button" class="adv-photo-viewer__nav adv-photo-viewer__nav--prev" aria-label="上一張">‹</button>
      <button type="button" class="adv-photo-viewer__nav adv-photo-viewer__nav--next" aria-label="下一張">›</button>` : ''}
  `;
  const img = root.querySelector('img') as HTMLImageElement;
  const caption = root.querySelector('figcaption') as HTMLElement;
  const missing = root.querySelector('.adv-photo-viewer__missing') as HTMLElement;
  const tools = root.querySelector('.adv-photo-viewer__tools') as HTMLElement;
  const pick = root.querySelector('.adv-photo-viewer__pick') as HTMLElement;
  const pickable = () => photos.filter((p) => p.record && !p.record.deleted_at);

  // ─── 縮放：雙指捏合／點兩下（電腦雙擊、滾輪）放大，放大後拖曳看細節 ───
  const MAX_ZOOM = 4;
  const DOUBLE_TAP_ZOOM = 2.5;
  let scale = 1;
  let tx = 0;
  let ty = 0;
  const apply = () => {
    // 不讓圖被拖出畫面：位移上限是放大後多出來的一半
    const maxX = (img.offsetWidth * (scale - 1)) / 2;
    const maxY = (img.offsetHeight * (scale - 1)) / 2;
    tx = Math.max(-maxX, Math.min(maxX, tx));
    ty = Math.max(-maxY, Math.min(maxY, ty));
    img.style.transform = scale === 1 ? '' : `translate(${tx}px, ${ty}px) scale(${scale})`;
    root.classList.toggle('is-zoomed', scale > 1);
  };
  /** 以畫面座標 (cx, cy) 為中心縮放，該點在縮放前後停在同一處 */
  const zoomTo = (next: number, cx: number, cy: number) => {
    next = Math.max(1, Math.min(MAX_ZOOM, next));
    const r = img.getBoundingClientRect();
    const px = cx - (r.left + r.width / 2) + tx;
    const py = cy - (r.top + r.height / 2) + ty;
    tx = px - (px - tx) * (next / scale);
    ty = py - (py - ty) * (next / scale);
    scale = next;
    if (scale === 1) tx = ty = 0;
    apply();
  };

  const show = () => {
    const p = photos[index];
    scale = 1;
    tx = ty = 0;
    apply();
    img.hidden = false;
    missing.hidden = true;
    // 開著燈箱時通行碼可能換過，網址用當下的重組
    img.src = p.record ? recordPhoto(p.record, photoApi(), token).src : p.src;
    img.alt = p.caption;
    const taken = p.record?.taken_at?.slice(0, 10).replaceAll('-', '/');
    caption.textContent = [p.caption, taken && `${taken} 拍`, photos.length > 1 && `${index + 1} / ${photos.length}`].filter(Boolean).join('　');
    caption.hidden = !caption.textContent.trim();
    // 舊靜態照片沒有紀錄、垃圾桶裡的要先救回，都不能改
    tools.hidden = !actions || !p.record || p.record.deleted_at != null;
    pick.hidden = !actions || pickable().length < 2;
  };
  img.addEventListener('error', () => {
    const shown = index;
    const failed = tokenOf(img.src);
    img.hidden = true;
    missing.hidden = false;
    if (failed) void renewOnce(failed).then((renewed) => renewed && root.isConnected && index === shown && show());
  });
  const step = (d: number) => {
    index = (index + d + photos.length) % photos.length;
    show();
  };
  const close = () => {
    document.removeEventListener('keydown', onKey);
    root.remove();
  };
  const pickMany = async () => {
    const changed = new Set((await actions?.pick(pickable()))?.map((r) => r.id));
    if (!changed.size || !root.isConnected) return;
    const current = photos[index];
    const left = photos.filter((p) => !p.record || !changed.has(p.record.id));
    if (!left.length) {
      close();
      return;
    }
    photos.splice(0, photos.length, ...left);
    index = Math.max(0, photos.indexOf(current));
    show();
  };
  const act = async (name: Exclude<keyof PhotoActions, 'pick'>) => {
    const photo = photos[index];
    if (!actions || !photo.record) return;
    const next = await actions[name](photo.record);
    if (!next || !root.isConnected) return;
    const at = photos.indexOf(photo);
    if (name === 'editCaption') {
      photos[at] = { ...photo, caption: next.caption, record: next };
    } else {
      // 換地方、刪除後就不屬於正在看的這一組了
      photos.splice(at, 1);
      if (!photos.length) {
        close();
        return;
      }
      index = Math.min(at, photos.length - 1);
    }
    show();
  };
  const onKey = (e: KeyboardEvent) => {
    // 上面疊著說明或換地方的視窗時，方向鍵與 Esc 是給那個視窗用的
    if (document.querySelector('.adv-modal-backdrop')) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
  };

  // 拖曳或滑動結束時瀏覽器仍會送 click，不能被當成「點背景關閉」
  let moved = false;
  root.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const tool = t.closest<HTMLElement>('[data-viewer-act]');
    if (tool) void act(tool.dataset.viewerAct as Exclude<keyof PhotoActions, 'pick'>);
    else if (t.closest('.adv-photo-viewer__pick')) void pickMany();
    else if (t.closest('.adv-photo-viewer__nav--prev')) step(-1);
    else if (t.closest('.adv-photo-viewer__nav--next')) step(1);
    else if (t.closest('.adv-photo-viewer__close') || (t === root && !moved)) close();
  });

  // 手勢用 pointer events 統一處理觸控與滑鼠：兩指＝捏合；一指在放大時＝拖曳，沒放大時＝左右滑換張
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch: { dist: number; scale: number } | null = null;
  let drag: { x: number; y: number; tx: number; ty: number } | null = null;
  let down: { x: number; y: number; time: number } | null = null;
  let multiTouch = false;
  let lastTap = 0;
  const pair = () => [...pointers.values()];

  root.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      moved = false;
      multiTouch = false;
      down = { x: e.clientX, y: e.clientY, time: Date.now() };
      drag = scale > 1 ? { x: e.clientX, y: e.clientY, tx, ty } : null;
    } else if (pointers.size === 2) {
      const [a, b] = pair();
      multiTouch = true;
      drag = null;
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale };
    }
  });

  root.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) moved = true;
    if (pinch && pointers.size === 2) {
      const [a, b] = pair();
      zoomTo((pinch.scale * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.dist, (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (drag) {
      tx = drag.tx + e.clientX - drag.x;
      ty = drag.ty + e.clientY - drag.y;
      apply();
    }
  });

  const onPointerUp = (e: PointerEvent) => {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size > 0) {
      // 捏合放開一指：剩下那指接著拖曳
      pinch = null;
      const [p] = pair();
      drag = scale > 1 ? { x: p.x, y: p.y, tx, ty } : null;
      return;
    }
    const wasDragging = drag != null;
    drag = null;
    if (!down || multiTouch) return;
    const dx = e.clientX - down.x;
    const quick = Date.now() - down.time < 300;
    down = null;

    if (!wasDragging && Math.abs(dx) > 50 && photos.length > 1) {
      step(dx > 0 ? -1 : 1);
    } else if (!moved && quick && e.target === img) {
      const now = Date.now();
      if (now - lastTap < 300) {
        zoomTo(scale > 1 ? 1 : DOUBLE_TAP_ZOOM, e.clientX, e.clientY);
        lastTap = 0;
      } else {
        lastTap = now;
      }
    }
  };
  root.addEventListener('pointerup', onPointerUp);
  root.addEventListener('pointercancel', onPointerUp);

  root.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomTo(scale * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY);
  }, { passive: false });

  document.addEventListener('keydown', onKey);
  document.body.appendChild(root);
  show();
}

/** 卡片每次重繪都會換掉 DOM，所以縮圖點擊用 document 層級委派，只綁一次 */
export function setupPhotoViewer(photoActions: PhotoActions) {
  actions = photoActions;
  document.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-photo-ids]');
    if (!btn) return;
    const ids = (btn.dataset.photoIds || '').split(',').filter(Boolean);
    const photos = collectPhotos(ids);
    if (photos.length) openViewer(photos, Number(btn.dataset.photoIndex) || 0);
  });
}

export function bindPhotoGallery(root: ParentNode, photos: Photo[]) {
  root.querySelectorAll<HTMLButtonElement>('[data-memory-photo-index]').forEach((btn) => {
    const index = Number(btn.dataset.memoryPhotoIndex);
    if (!Number.isInteger(index) || index < 0 || index >= photos.length) return;
    btn.addEventListener('click', () => openViewer(photos, index));
  });
}
