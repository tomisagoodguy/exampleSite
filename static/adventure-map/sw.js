/*
 * 📴 破關地圖的離線網頁（src/apps/adventure-map/offline.ts 註冊，範圍 /adventure-map/）。
 * 只存「打開網頁需要的檔案」：頁面 HTML、程式與樣式、字型、圖示。資料（行程、懶人包）不經過這裡，
 * 由網頁自己存一份在 localStorage；Supabase、LINE、地圖圖磚、回憶照片一律不存。
 *
 * - 頁面：Stale-While-Revalidate（有快取立刻回傳秒開，同時背景抓取新版更新快取供下次使用）
 * - 檔名帶 hash 或 ?v= 的程式與樣式：內容不會變，存過就直接用（Cache-First）
 * - 其他同站檔案與字型：Stale-While-Revalidate（有快取立刻用，背景更新）
 */
const CACHE = 'adv-offline-v2';
const MAX_ENTRIES = 160;
const HOME = '/adventure-map/';
const CROSS_ORIGIN_OK = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdnjs.cloudflare.com'];

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('adv-offline-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function cacheable(url) {
  if (url.protocol !== 'https:' && url.hostname !== 'localhost') return false;
  if (url.origin === self.location.origin) {
    // 回憶照片很多又用不到離線，不存
    return !url.pathname.startsWith('/adventure-map/photos/');
  }
  return CROSS_ORIGIN_OK.includes(url.hostname);
}

/** 內容不會變的檔案：Vite 分包（/assets/名稱-hash.js）、帶 ?v= 的入口與樣式、字型檔 */
function immutable(url) {
  return url.pathname.startsWith('/assets/') || url.searchParams.has('v') || url.hostname === 'fonts.gstatic.com';
}

/** 同一支入口換了 ?v= 就刪掉舊版；總數超過上限從最舊的刪 */
async function prune(cache, url) {
  const keys = await cache.keys();
  if (url && url.searchParams.has('v')) {
    for (const req of keys) {
      const old = new URL(req.url);
      if (old.origin === url.origin && old.pathname === url.pathname && old.search !== url.search) await cache.delete(req);
    }
  }
  const left = await cache.keys();
  for (let i = 0; i < left.length - MAX_ENTRIES; i++) await cache.delete(left[i]);
}

async function put(request, response) {
  if (!response || (!response.ok && response.type !== 'opaque')) return;
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
  await prune(cache, new URL(request.url));
}

async function fromCache(request) {
  const cache = await caches.open(CACHE);
  return cache.match(request, { ignoreVary: true });
}

async function navigate(event) {
  const request = event.request;
  const cached = (await fromCache(request)) || (await fromCache(new URL(HOME, self.location.origin).href));
  const network = fetch(request)
    .then((res) => {
      if (res.ok) event.waitUntil(put(request, res.clone()));
      return res;
    })
    .catch(() => null);
  // ⚡ App Shell SWR：有存過 HTML 直接秒開，背景把新版 HTML 寫回快取供下次使用
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  const res = await network;
  if (res) return res;
  return fetch(request);
}

async function staleWhileRevalidate(event) {
  const request = event.request;
  const cached = await fromCache(request);
  const network = fetch(request)
    .then((res) => {
      event.waitUntil(put(request, res.clone()));
      return res;
    })
    .catch(() => null);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  const res = await network;
  if (res) return res;
  return fetch(request);
}

async function cacheFirst(event) {
  const cached = await fromCache(event.request);
  if (cached) return cached;
  const res = await fetch(event.request);
  event.waitUntil(put(event.request, res.clone()));
  return res;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  // 查有沒有新版（update-check.ts）：一定要拿到線上的，不能回存過的
  if (request.cache === 'no-store') return;
  const url = new URL(request.url);
  if (request.mode === 'navigate') {
    if (url.origin === self.location.origin && url.pathname.startsWith(HOME)) event.respondWith(navigate(event));
    return;
  }
  if (!cacheable(url)) return;
  event.respondWith(immutable(url) ? cacheFirst(event) : staleWhileRevalidate(event));
});

/** 第一次註冊時頁面已經載完、沒經過這裡：網頁把用到的檔案網址傳過來，補存一次 */
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'adv-cache-urls' || !Array.isArray(data.urls)) return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      for (const raw of data.urls.slice(0, 120)) {
        let url;
        try {
          url = new URL(raw, self.location.origin);
        } catch {
          continue;
        }
        const isPage = url.origin === self.location.origin && url.pathname.startsWith(HOME) && !url.pathname.includes('.');
        if (!isPage && !cacheable(url)) continue;
        if (await cache.match(url.href, { ignoreVary: true })) continue;
        try {
          const cross = url.origin !== self.location.origin;
          const res = await fetch(url.href, cross ? { mode: 'no-cors', credentials: 'omit' } : { credentials: 'same-origin' });
          await put(url.href, res);
        } catch {
          // 抓不到就算了，下次打開再存
        }
      }
    })()
  );
});
