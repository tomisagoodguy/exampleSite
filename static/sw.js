// 全站部落格 Service Worker（突破 GitHub Pages 10 分鐘快取限制）
// 規則：明確跳過 /adventure-map/（由其專屬 SW 管理）與 /uploads/
const CACHE_VERSION = 'toms-note-v1';
const IMMUTABLE_CACHE = `${CACHE_VERSION}-immutable`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;
const MAX_IMMUTABLE_ENTRIES = 180;

const IMMUTABLE_RE = /(\.[a-f0-9]{16,}\.(css|js)|_hu[a-f0-9]+.*\.webp)$/i;
const STATIC_ASSET_RE = /\.(css|js|woff2?|ttf|eot|svg|png|jpe?g|webp|ico)$/i;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('toms-note-') && k !== IMMUTABLE_CACHE && k !== RUNTIME_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxEntries) {
    await Promise.all(keys.slice(0, keys.length - maxEntries).map((k) => cache.delete(k)));
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/adventure-map') || url.pathname.startsWith('/uploads/')) return;

  // 1. 不可變指紋資產（CSS/JS bundle、Hugo WebP 縮圖）：Cache-First（0ms 命中）
  if (IMMUTABLE_RE.test(url.pathname)) {
    event.respondWith(
      caches.open(IMMUTABLE_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const resp = await fetch(req);
        if (resp && resp.ok) {
          cache.put(req, resp.clone());
          trimCache(IMMUTABLE_CACHE, MAX_IMMUTABLE_ENTRIES);
        }
        return resp;
      })
    );
    return;
  }

  // 2. HTML 頁面與一般靜態資源：Stale-While-Revalidate（先秒開快取，背景靜默更新）
  const isNav = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  if (isNav || STATIC_ASSET_RE.test(url.pathname)) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req)
          .then((resp) => {
            if (resp && resp.ok) cache.put(req, resp.clone());
            return resp;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const fresh = await networkPromise;
        return fresh || new Response('離線狀態，無法載入頁面。', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      })
    );
  }
});
