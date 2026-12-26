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

/** 版本裡的內容指紋；只重新部署時秒數會變、指紋不變 */
const fingerprint = (build: string | null) => build?.split('-')[1] ?? null;

const buildMeta = (doc: Document) => doc.querySelector<HTMLMetaElement>('meta[name="adv-build"]');

/** no-store 的請求 sw.js 不攔，拿到的一定是線上的 */
async function fetchOnline(url: string): Promise<Response> {
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
  return res;
}

async function sha256(data: ArrayBuffer): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function offlineCaches(): Promise<Cache[]> {
  if (!('caches' in window)) return [];
  const names = (await caches.keys()).filter((k) => k.startsWith('adv-offline-'));
  return Promise.all(names.map((name) => caches.open(name)));
}

/**
 * 新頁面要用的程式與樣式全部抓齊、存好才能提示，按下去時沒訊號也打得開。
 * CDN 不看 `?v=`，剛部署完可能還給舊檔，所以兩支固定檔名的要核對內容；不對就丟錯，下次再查
 */
async function prepareAssets(doc: Document): Promise<void> {
  const js = doc.querySelector('[data-adv-asset="js"]')?.getAttribute('src');
  const css = doc.querySelector('[data-adv-asset="css"]')?.getAttribute('href');
  const meta = buildMeta(doc);
  if (!js || !css || !meta?.dataset.js || !meta.dataset.css) throw new Error('新頁面讀不出程式與樣式');
  const expected = new Map([[js, meta.dataset.js], [css, meta.dataset.css]]);
  const chunks = [...doc.querySelectorAll('link[rel="modulepreload"]')].flatMap((el) => el.getAttribute('href') ?? []);

  const files = await Promise.all([js, css, ...chunks].map(async (url) => {
    const res = await fetchOnline(url);
    const want = expected.get(url);
    if (want && (await sha256(await res.clone().arrayBuffer())) !== want) throw new Error(`${url} 還是舊的`);
    return { url, res };
  }));
  for (const cache of await offlineCaches()) {
    await Promise.all(files.map(({ url, res }) => cache.put(url, res.clone())));
  }
}

/** 把 sw.js 存的頁面換成新的再重新整理，不然重新整理還是先拿到舊的 */
async function applyUpdate(html: string): Promise<void> {
  const here = location.href.split('#')[0];
  for (const cache of await offlineCaches()) {
    const saved = (await cache.keys()).map((req) => req.url).filter((url) => new URL(url).pathname === HOME);
    for (const url of new Set([here, ...saved])) {
      await cache.put(url, new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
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
  const current = buildMeta(document)?.content ?? null;
  if (!current) return;
  let lastCheck = 0;
  /** 提示過的內容指紋：按了 ✕ 就不再為同一版跳出來 */
  let offered: string | null = null;

  const check = async () => {
    if (document.visibilityState !== 'visible' || navigator.onLine === false || Date.now() - lastCheck < CHECK_GAP_MS) return;
    lastCheck = Date.now();
    try {
      const html = await (await fetchOnline(HOME)).text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const latest = buildMeta(doc)?.content ?? null;
      if (fingerprint(latest) === offered || !isNewerBuild(current, latest)) return;
      await prepareAssets(doc);
      offered = fingerprint(latest);
      showBanner(html);
    } catch (err) {
      // 沒網路、逾時或新版還沒上架完：下次切回來就再查，不用等間隔
      lastCheck = 0;
      console.warn('查不到有沒有新版', err);
    }
  };
  setTimeout(() => void check(), FIRST_CHECK_MS);
  document.addEventListener('visibilitychange', () => void check());
}
