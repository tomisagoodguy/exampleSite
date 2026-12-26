/**
 * 🎉 有新版提示：sw.js 會先開手機裡存的舊頁面，所以拿線上的頁面比對，不一樣就請使用者點一下更新。
 * 版本寫在 list.html 的 `<meta name="adv-build" content="<建置秒數>-<內容指紋>">`。
 */

const HOME = '/adventure-map/';
/** 進站先讓資料讀完再查 */
const FIRST_CHECK_MS = 4_000;
/** 切回 App 時，距離上次查不到這麼久就不再查 */
const CHECK_GAP_MS = 5 * 60_000;
const FETCH_TIMEOUT_MS = 15_000;

/** 內容不同而且比較晚建置才算新版：只發文章時指紋不變，CDN 還沒換完時可能拿到更舊的頁面 */
export function isNewerBuild(current: string | null, latest: string | null): boolean {
  const parse = (text: string | null) => /^(\d+)-([0-9a-f]+)$/.exec(text ?? '');
  const a = parse(current);
  const b = parse(latest);
  return !!a && !!b && a[2] !== b[2] && Number(b[1]) > Number(a[1]);
}

const buildOf = (doc: Document) => doc.querySelector<HTMLMetaElement>('meta[name="adv-build"]')?.content ?? null;

/** no-store 的請求 sw.js 不攔，拿到的一定是線上的 */
async function fetchLatest(): Promise<string> {
  const res = await fetch(HOME, { cache: 'no-store', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** 把 sw.js 存的頁面換成新的再重新整理，不然重新整理還是先拿到舊的 */
async function applyUpdate(html: string): Promise<void> {
  if ('caches' in window) {
    const here = location.href.split('#')[0];
    for (const name of (await caches.keys()).filter((k) => k.startsWith('adv-offline-'))) {
      const cache = await caches.open(name);
      const saved = (await cache.keys()).map((req) => req.url).filter((url) => new URL(url).pathname === HOME);
      for (const url of new Set([here, ...saved])) {
        await cache.put(url, new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
      }
    }
  }
  location.reload();
}

function showBanner(html: string) {
  document.querySelector('.adv-update')?.remove();
  const bar = document.createElement('div');
  bar.className = 'adv-update';
  bar.setAttribute('role', 'status');
  bar.innerHTML = `
    <button type="button" class="adv-update__go">🎉 有新版，點一下更新</button>
    <button type="button" class="adv-update__close" aria-label="先不要更新">✕</button>`;
  const go = bar.querySelector('.adv-update__go') as HTMLButtonElement;
  go.addEventListener('click', () => {
    go.disabled = true;
    go.textContent = '更新中…';
    applyUpdate(html).catch((err) => {
      console.error('換成新版失敗', err);
      go.disabled = false;
      go.textContent = '沒更新成功，再點一次';
    });
  });
  bar.querySelector('.adv-update__close')?.addEventListener('click', () => bar.remove());
  document.body.appendChild(bar);
}

export function setupUpdateCheck(): void {
  const current = buildOf(document);
  if (!current) return;
  let lastCheck = 0;
  /** 提示過的版本：按了 ✕ 就不再為同一版跳出來 */
  let offered: string | null = null;

  const check = async () => {
    if (document.visibilityState !== 'visible' || navigator.onLine === false || Date.now() - lastCheck < CHECK_GAP_MS) return;
    lastCheck = Date.now();
    try {
      const html = await fetchLatest();
      const latest = buildOf(new DOMParser().parseFromString(html, 'text/html'));
      if (latest === offered || !isNewerBuild(current, latest)) return;
      offered = latest;
      showBanner(html);
    } catch (err) {
      // 沒網路或逾時：下次切回來再查
      console.warn('查不到有沒有新版', err);
    }
  };
  setTimeout(() => void check(), FIRST_CHECK_MS);
  document.addEventListener('visibilitychange', () => void check());
}
