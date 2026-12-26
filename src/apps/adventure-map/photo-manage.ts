/** 📷 照片的「編輯說明」與「換地方」視窗。按下才載入（分包），存檔由呼叫端做。 */
import type { PhotoRecord } from './photos';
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
