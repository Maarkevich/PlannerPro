/* ============================================================
   Planner Pro — Service Worker (v2.0.1)
   Полная поддержка офлайн-режима, атомарный precache,
   динамический BASE (работает и на /PlannerPro/, и на localhost).
============================================================ */

const APP_VERSION = '2.0.1';
const CACHE_NAME = 'planner-pro-v2.0.1';
const IMAGES_CACHE = 'planner-pro-images-v2';
const MAX_IMAGE_ENTRIES = 60;

const BASE = new URL('./', self.registration.scope).pathname;

const CRITICAL_SHELL_ASSETS = [
  `${BASE}`,
  `${BASE}index.html`,
  `${BASE}manifest.json`,
  `${BASE}version.json`,
  `${BASE}styles.css`,
  `${BASE}config.js`,
  `${BASE}db.js`,
  `${BASE}store.js`,
  `${BASE}utils.js`,
  `${BASE}icons.js`,
  `${BASE}components.js`,
  `${BASE}services.js`,
  `${BASE}views.js`,
  `${BASE}router.js`,
  `${BASE}app.js`,
  `${BASE}sw-register.js`,
  `${BASE}fonts/nunito-cyrillic-ext.woff2`,
  `${BASE}fonts/nunito-cyrillic.woff2`,
  `${BASE}fonts/nunito-vietnamese.woff2`,
  `${BASE}fonts/nunito-latin-ext.woff2`,
  `${BASE}fonts/nunito-latin.woff2`
];

const OPTIONAL_SHELL_ASSETS = [
  `${BASE}icon-72.png`,
  `${BASE}icon-96.png`,
  `${BASE}icon-128.png`,
  `${BASE}icon-144.png`,
  `${BASE}icon-152.png`,
  `${BASE}icon-192.png`,
  `${BASE}icon-384.png`,
  `${BASE}icon-512.png`,
  `${BASE}maskable-icon.png`,
  `${BASE}apple-touch-icon.png`
];

async function cacheCriticalAssets(cache) {
  const results = await Promise.all(
    CRITICAL_SHELL_ASSETS.map(async (url) => {
      const req = new Request(url, { cache: 'reload' });
      const res = await fetch(req);
      if (!res || !res.ok) {
        throw new Error(`Failed to precache ${url}: HTTP ${res ? res.status : 'network'}`);
      }
      await cache.put(url, res);
      return url;
    })
  );
  return results;
}

async function cacheOptionalAssets(cache) {
  await Promise.allSettled(
    OPTIONAL_SHELL_ASSETS.map(async (url) => {
      const req = new Request(url, { cache: 'reload' });
      const res = await fetch(req);
      if (res && res.ok) {
        await cache.put(url, res);
      }
    })
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cacheCriticalAssets(cache);
      await cacheOptionalAssets(cache);
    })
  );
});

self.addEventListener('activate', (event) => {
  const validCaches = new Set([CACHE_NAME, IMAGES_CACHE]);
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => (!validCaches.has(key) ? caches.delete(key) : Promise.resolve()))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // version.json: always network-first (no-store) for accurate update checks
  if (url.pathname.endsWith('/version.json') || url.pathname === `${BASE}version.json`) {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then(async (response) => {
          if (response && response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(`${BASE}version.json`, response.clone());
          }
          return response;
        })
        .catch(() => caches.match(`${BASE}version.json`, { ignoreSearch: true }))
    );
    return;
  }

  // Navigation: network-first with 2.5s timeout, fallback to cached index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        try {
          const response = await fetch(request, { signal: controller.signal });
          clearTimeout(timer);
          if (response && response.ok) {
            await cache.put(`${BASE}index.html`, response.clone());
          }
          return response;
        } catch (_) {
          clearTimeout(timer);
          return (
            (await cache.match(`${BASE}index.html`, { ignoreSearch: true })) ||
            (await cache.match(BASE, { ignoreSearch: true }))
          );
        }
      })()
    );
    return;
  }

  // Images: cache-first across CACHE_NAME and IMAGES_CACHE
  if (
    request.destination === 'image' ||
    /\.(png|jpg|jpeg|webp|svg|ico)$/i.test(url.pathname)
  ) {
    event.respondWith(
      (async () => {
        const shellCache = await caches.open(CACHE_NAME);
        const precached = await shellCache.match(request, { ignoreSearch: true });
        if (precached) return precached;

        const imgCache = await caches.open(IMAGES_CACHE);
        const cached = await imgCache.match(request, { ignoreSearch: true });
        if (cached) return cached;

        try {
          const response = await fetch(request);
          if (response && response.ok) {
            await imgCache.put(url.pathname, response.clone());
            await trimCache(imgCache, MAX_IMAGE_ENTRIES);
          }
          return response;
        } catch (_) {
          return new Response('', { status: 504, statusText: 'Offline' });
        }
      })()
    );
    return;
  }

  // App shell assets (.js, .css, .woff2, .json): cache-first ignoring ?v=
  if (
    request.destination === 'script' ||
    request.destination === 'style' ||
    request.destination === 'font' ||
    /\.(js|css|woff2|json)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;

        const response = await fetch(request);
        if (response && response.ok) {
          await cache.put(url.pathname, response.clone());
        }
        return response;
      })
    );
    return;
  }

  // Default: cache -> network
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(async (cached) => {
      if (cached) return cached;
      const response = await fetch(request);
      if (response && response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    })
  );
});

async function trimCache(cache, maxEntries) {
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const toDelete = keys.length - maxEntries;
  for (let i = 0; i < toDelete; i++) {
    await cache.delete(keys[i]);
  }
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data) return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'GET_VERSION') {
    const payload = { type: 'SW_VERSION', version: APP_VERSION, cache: CACHE_NAME };
    if (event.ports && event.ports[0]) {
      event.ports[0].postMessage(payload);
    } else if (event.source) {
      event.source.postMessage(payload);
    }
  }
});
