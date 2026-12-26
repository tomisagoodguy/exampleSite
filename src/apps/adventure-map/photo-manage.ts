/** 📷 照片的「編輯說明」「換地方」「選取多張」視窗。按下才載入（分包），存檔由呼叫端做。 */
import { photoThumbHTML, type Photo, type PhotoRecord } from './photos';
import { esc, openModal } from './ui';

export interface PhotoTarget {
  kind: PhotoRecord['target_kind'];
  id: number;
  name: string;
  /** 名稱旁的小字，例如行政區或日期 */
  detail: string;
}

/** 沒打字時先列幾個，打字後最多列幾個 */
const TARGETS_SHOWN = 30;

/** 取消回 null；清空說明回空字串 */
export function askCaption(current: string): Promise<string | null> {
  return new Promise((resolve) => {
    const { root, close } = openModal(`
      <form>
        <h3>✏️ 編輯說明</h3>
        <textarea rows="3" maxlength="200" aria-label="照片說明" placeholder="寫一句說明（可不寫）">${esc(current)}</textarea>
        <div class="adv-modal-actions">
          <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-act="cancel">取消</button>
          <button type="submit" class="adv-modal-btn adv-modal-btn--primary">存起來</button>
        </div>
      </form>
    `);
    const input = root.querySelector('textarea') as HTMLTextAreaElement;
    const done = (value: string | null) => {
      close();
      resolve(value);
    };
    root.querySelector('[data-act="cancel"]')?.addEventListener('click', () => done(null));
    root.addEventListener('click', (e) => e.target === root && resolve(null));
    root.querySelector('form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      done(input.value.trim());
    });
    input.focus();
  });
}

/** 選要掛到哪個地點或成就；取消回 null */
export function askTarget(targets: PhotoTarget[]): Promise<PhotoTarget | null> {
  return new Promise((resolve) => {
    const { root, close } = openModal(`
      <h3>📍 照片要掛到哪裡？</h3>
      <input type="search" placeholder="打地點或成就名稱" aria-label="搜尋地點或成就">
      <div class="adv-photo-targets"></div>
      <div class="adv-modal-actions">
        <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-act="cancel">取消</button>
      </div>
    `);
    const search = root.querySelector('input') as HTMLInputElement;
    const list = root.querySelector('.adv-photo-targets') as HTMLElement;
    const paint = () => {
      const q = search.value.trim().toLowerCase();
      const hits = targets.filter((t) => `${t.name} ${t.detail}`.toLowerCase().includes(q));
      list.innerHTML = hits.length
        ? hits.slice(0, TARGETS_SHOWN).map((t) => `
            <button type="button" class="adv-photo-target" data-target="${targets.indexOf(t)}">
              <span>${t.kind === 'achievement' ? '🏆' : '📍'} ${esc(t.name)}</span>
              ${t.detail ? `<small>${esc(t.detail)}</small>` : ''}
            </button>`).join('') + (hits.length > TARGETS_SHOWN ? `<p>還有 ${hits.length - TARGETS_SHOWN} 個，打字縮小範圍</p>` : '')
        : '<p>找不到。只能掛在行程裡的地點，或已解鎖的成就</p>';
    };
    const done = (value: PhotoTarget | null) => {
      close();
      resolve(value);
    };
    search.addEventListener('input', paint);
    list.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-target]');
      if (btn) done(targets[Number(btn.dataset.target)]);
    });
    root.querySelector('[data-act="cancel"]')?.addEventListener('click', () => done(null));
    root.addEventListener('click', (e) => e.target === root && resolve(null));
    paint();
  });
}

export interface PhotoBatch {
  label: string;
  /** 回傳改好的那幾張；使用者取消就回空的 */
  run: (list: PhotoRecord[], onProgress: (done: number) => void) => Promise<PhotoRecord[]>;
}

/** 選取多張一起處理（最後一個動作是主要按鈕）；names＝標出照片在哪，all＝給「全選」。關掉視窗才結束，回傳這段期間改到的照片 */
export function openPhotoPicker(photos: Photo[], show: { names?: boolean; all?: boolean }, batches: PhotoBatch[]): Promise<PhotoRecord[]> {
  return new Promise((resolve) => {
    const changed: PhotoRecord[] = [];
    const picked = new Set<number>();
    let items = photos.flatMap((photo) => (photo.record ? [{ photo, record: photo.record }] : []));
    let busy = false;
    const { root, close } = openModal(`
      <h3>☑️ 選取照片</h3>
      <div class="adv-photo-pick-head">
        <span role="status"></span>
        ${show.all ? '<button type="button" class="adv-card-btn adv-card-btn--ghost" data-act="all"></button>' : ''}
      </div>
      <div class="adv-photo-pick-grid">
        ${items.map(({ photo, record }) => `
          <button type="button" class="adv-photo-pick" data-pick="${record.id}" aria-pressed="false">
            ${photoThumbHTML(photo, photo.caption || record.target_name)}
            ${show.names ? `<small>${esc(record.target_name)}</small>` : ''}
          </button>`).join('')}
      </div>
      <div class="adv-modal-actions adv-photo-pick-actions">
        <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-act="cancel">關閉</button>
        ${batches.map((batch, i) => `
          <button type="button" class="adv-modal-btn adv-modal-btn--${i === batches.length - 1 ? 'primary' : 'ghost'}" data-batch="${i}">${batch.label}</button>`).join('')}
      </div>
    `);
    const status = root.querySelector('[role="status"]') as HTMLElement;
    const all = root.querySelector<HTMLButtonElement>('[data-act="all"]');
    const allPicked = () => picked.size === items.length;
    const paint = () => {
      status.textContent = picked.size ? `已選 ${picked.size} 張` : '點照片來選取';
      root.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((el) => {
        el.setAttribute('aria-pressed', String(picked.has(Number(el.dataset.pick))));
        el.disabled = busy;
      });
      root.querySelectorAll<HTMLButtonElement>('[data-batch]').forEach((el) => (el.disabled = busy || !picked.size));
      if (all) {
        all.textContent = allPicked() ? '全部取消' : '全選';
        all.disabled = busy;
      }
    };
    const done = () => {
      close();
      // 還在存的時候關掉視窗：等存完再回報
      if (!busy) resolve(changed);
    };
    const run = async (batch: PhotoBatch) => {
      const list = items.map((item) => item.record).filter((r) => picked.has(r.id));
      busy = true;
      paint();
      const saved = await batch.run(list, (n) => (status.textContent = `處理中 ${n}／${list.length}`));
      busy = false;
      changed.push(...saved);
      const gone = new Set(saved.map((r) => r.id));
      // 沒存成功的留在畫面上而且還選著，可以直接再按一次
      items = items.filter((item) => !gone.has(item.record.id));
      gone.forEach((id) => {
        picked.delete(id);
        root.querySelector(`[data-pick="${id}"]`)?.remove();
      });
      if (!root.isConnected) resolve(changed);
      else if (gone.size && !picked.size) done();
      else paint();
    };
    root.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const pick = target.closest<HTMLElement>('[data-pick]');
      const act = target.closest<HTMLElement>('[data-act]')?.dataset.act;
      const batch = target.closest<HTMLElement>('[data-batch]')?.dataset.batch;
      if (target === root || act === 'cancel') done();
      else if (batch) void run(batches[Number(batch)]);
      else if (pick || act === 'all') {
        const id = Number(pick?.dataset.pick);
        if (pick) picked.has(id) ? picked.delete(id) : picked.add(id);
        else if (allPicked()) picked.clear();
        else items.forEach((item) => picked.add(item.record.id));
        paint();
      }
    });
    paint();
  });
}
