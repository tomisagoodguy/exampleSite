/**
 * 📷 加照片：選好照片後替每張寫說明、逐張上傳，失敗的可單獨重試。按下「加照片」才載入（分包）。
 * 上傳編號（uuid）在選照片時就決定，重試用同一個，伺服器不會存成兩張。
 */
import { encodePhoto, type EncodedPhoto } from './photo-encode';
import { esc, openModal, showToast } from './ui';

export interface PhotoUploadItem extends EncodedPhoto {
  id: string;
  caption: string;
}

interface Row {
  id: string;
  file: File;
  state: 'reading' | 'ready' | 'uploading' | 'done' | 'failed' | 'unreadable';
  error: string;
  photo: EncodedPhoto | null;
  el: HTMLElement;
}

const STATE_TEXT: Record<Row['state'], string> = {
  reading: '處理中…',
  ready: '',
  uploading: '上傳中…',
  done: '✅ 已上傳',
  failed: '',
  unreadable: '',
};

/**
 * upload 失敗時丟出可直接顯示的中文訊息；onSaved 在每一輪上傳結束、至少成功一張時呼叫一次。
 */
export function openPhotoUpload(options: {
  targetName: string;
  files: File[];
  upload: (item: PhotoUploadItem) => Promise<void>;
  onSaved: () => void;
}) {
  const { targetName, files, upload, onSaved } = options;
  const { root, close } = openModal(`
    <h3>📷 加照片到「${esc(targetName)}」</h3>
    <ul class="adv-photo-up"></ul>
    <p class="adv-photo-up__note">拍攝位置會自動移除，只留下拍照時間。只有知道密碼的人看得到。</p>
    <div class="adv-modal-actions">
      <button type="button" class="adv-modal-btn adv-modal-btn--ghost" data-up="close">取消</button>
      <button type="button" class="adv-modal-btn adv-modal-btn--primary" data-up="start" disabled>處理中…</button>
    </div>
  `);
  // 不小心點到外面不能關：選好的照片和寫好的說明會不見
  root.addEventListener('click', (e) => {
    if (e.target === root) e.stopImmediatePropagation();
  }, true);

  const list = root.querySelector('.adv-photo-up') as HTMLElement;
  const closeBtn = root.querySelector('[data-up="close"]') as HTMLButtonElement;
  const startBtn = root.querySelector('[data-up="start"]') as HTMLButtonElement;
  const previews: string[] = [];
  let busy = false;

  const rows: Row[] = files.map((file) => {
    const el = document.createElement('li');
    el.className = 'adv-photo-up__row';
    el.innerHTML = `
      <div class="adv-photo-up__pic" aria-hidden="true">🖼️</div>
      <div class="adv-photo-up__main">
        <input type="text" maxlength="200" placeholder="寫一句說明（可不寫）" aria-label="${esc(file.name)} 的說明">
        <div class="adv-photo-up__state" role="status"></div>
      </div>
      <button type="button" class="adv-card-btn adv-photo-up__btn" data-up="retry" hidden>重試</button>
      <button type="button" class="adv-card-btn adv-card-btn--ghost adv-photo-up__btn" data-up="remove" aria-label="不要這張" title="不要這張">✕</button>`;
    list.appendChild(el);
    return { id: crypto.randomUUID(), file, state: 'reading', error: '', photo: null, el };
  });

  const paint = () => {
    for (const row of rows) {
      const text = row.error || STATE_TEXT[row.state];
      (row.el.querySelector('.adv-photo-up__state') as HTMLElement).textContent = text;
      row.el.dataset.state = row.state;
      (row.el.querySelector('input') as HTMLInputElement).disabled = !['reading', 'ready', 'failed'].includes(row.state);
      (row.el.querySelector('[data-up="retry"]') as HTMLButtonElement).hidden = row.state !== 'failed' || busy;
      (row.el.querySelector('[data-up="remove"]') as HTMLButtonElement).hidden = busy || row.state === 'done';
    }
    const waiting = rows.filter((r) => r.state === 'ready' || r.state === 'failed').length;
    const reading = rows.some((r) => r.state === 'reading');
    const anyDone = rows.some((r) => r.state === 'done');
    startBtn.hidden = !busy && !reading && !waiting;
    startBtn.disabled = busy || reading || !waiting;
    startBtn.textContent = busy
      ? `上傳中 ${rows.filter((r) => r.state === 'done').length}／${rows.filter((r) => r.state !== 'unreadable').length}`
      : reading
        ? '處理中…'
        : `上傳 ${waiting} 張`;
    closeBtn.disabled = busy;
    closeBtn.textContent = anyDone ? '完成' : '取消';
  };

  const finish = () => {
    previews.forEach((url) => URL.revokeObjectURL(url));
    close();
  };

  const run = async (targets: Row[]) => {
    if (busy || !targets.length) return;
    busy = true;
    let saved = 0;
    for (const row of targets) {
      if (!row.photo) continue;
      row.state = 'uploading';
      row.error = '';
      paint();
      try {
        const caption = (row.el.querySelector('input') as HTMLInputElement).value.trim();
        await upload({ id: row.id, caption, ...row.photo });
        row.state = 'done';
        saved += 1;
      } catch (err) {
        console.error('照片上傳失敗', row.file.name, err);
        row.state = 'failed';
        row.error = `⚠️ ${err instanceof Error ? err.message : '上傳失敗'}`;
      }
    }
    busy = false;
    paint();
    if (saved) onSaved();
    if (rows.every((r) => r.state === 'done')) {
      finish();
      showToast(`📷 加好 ${rows.length} 張照片了`);
    }
  };

  startBtn.addEventListener('click', () => void run(rows.filter((r) => r.state === 'ready' || r.state === 'failed')));
  closeBtn.addEventListener('click', finish);
  list.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-up]');
    const row = btn && rows.find((r) => r.el.contains(btn));
    if (!btn || !row || busy) return;
    if (btn.dataset.up === 'retry') {
      void run([row]);
      return;
    }
    rows.splice(rows.indexOf(row), 1);
    row.el.remove();
    if (rows.length) paint();
    else finish();
  });

  paint();
  // 一張一張處理：手機原圖很大，同時解開好幾張會吃光記憶體
  void (async () => {
    for (const row of [...rows]) {
      if (!rows.includes(row)) continue;
      try {
        row.photo = await encodePhoto(row.file);
        row.state = 'ready';
        const url = URL.createObjectURL(row.photo.thumb);
        previews.push(url);
        const img = document.createElement('img');
        img.src = url;
        img.alt = '';
        row.el.querySelector('.adv-photo-up__pic')?.replaceChildren(img);
      } catch (err) {
        console.warn('照片讀不了', row.file.name, err);
        row.state = 'unreadable';
        row.error = '⚠️ 這張的格式瀏覽器讀不了，換成 JPG 再試';
      }
      paint();
    }
  })();
}
