/* MAT Codex service worker: version-bound public offline cache. */
importScripts('./cache-version.js', './offline-policy.js');
const CACHE = self.MAT_CACHE_NAME;
const INDEX = new URL('./offline-index.json', self.location.href).href;
const policy = self.MATOfflinePolicy;
let loadedManifest;

async function installedManifest(cache) {
  if (loadedManifest) return loadedManifest;
  // Never use a newer network index to authorize writes into an old cache.
  const response = await cache.match(INDEX);
  if (!response) throw new Error('Installed offline index missing');
  loadedManifest = policy.validateIndex(await response.json(), CACHE, self.location.href);
  return loadedManifest;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch(INDEX, { cache: 'no-store', credentials: 'omit' });
    if (!policy.canStore(response, self.location.origin)) throw new Error('Public offline index unavailable');
    const manifest = policy.validateIndex(await response.clone().json(), CACHE, self.location.href);
    const cache = await caches.open(CACHE);
    // Do not fetch the index twice: save the exact validated response so an
    // edition change between requests cannot bind the wrong index to CACHE.
    const app = [...manifest.app].filter(url => url !== INDEX);
    let next = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (next < app.length) {
        const request = new Request(app[next++], { cache: 'reload', credentials: 'omit' });
        const asset = await fetch(request);
        if (!policy.canStore(asset, self.location.origin)) throw new Error('Public offline shell unavailable');
        await cache.put(request, asset);
      }
    }));
    await cache.put(INDEX, response);
    loadedManifest = manifest;
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(key => key.startsWith('mat-codex-') && key !== CACHE)
      .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

async function networkWithDeadline(request, ms) {
  // AbortSignal.timeout is not available in every supported reader browser.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  try { return await fetch(request, { signal: controller.signal, credentials: 'omit' }); }
  finally { clearTimeout(timeout); }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('authorization') || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    let cache, manifest;
    try {
      cache = await caches.open(CACHE);
      manifest = await installedManifest(cache);
    } catch {
      return fetch(request); // no valid public allowlist; no cache operations
    }
    if (!manifest.all.has(url.href)) return fetch(request);
    let hit;
    try { hit = await cache.match(request); } catch { /* online still works */ }
    if (url.href === INDEX && hit) return hit;
    const isDynamic = /\.(html|json|md|yaml|mjs|js|css)$/.test(url.pathname) || url.pathname.endsWith('/');
    if (hit && !isDynamic) return hit;
    let response;
    try {
      response = await networkWithDeadline(request, hit ? 3000 : 20000);
    } catch {
      return hit || new Response('This resource has not been saved for offline reading.', {
        status: 503, headers: { 'Content-Type': 'text/plain' }
      });
    }
    // A transient server error must not hide an already saved chapter, but
    // explicit 4xx responses (including authorization refusals) must stand.
    if (hit && response.status >= 500 && response.status < 600) return hit;
    if (url.href !== INDEX && policy.canStore(response, self.location.origin)) {
      try { await cache.put(request, response.clone()); } catch { /* quota must not break online reading */ }
    }
    return response;
  })());
});
