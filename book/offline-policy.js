/* Public publication cache policy, shared by the worker and explicit saver. */
(() => {
  function publicationUrl(value, scriptUrl) {
    if (typeof value !== 'string' || !/^\.\.?\//.test(value) || /\\|%2f|%5c/i.test(value))
      throw new Error('Invalid offline path');
    const remainder = value.replace(/^\.\.?\//, '');
    if (remainder.split('/').some(part => decodeURIComponent(part).startsWith('.')))
      throw new Error('Noncanonical offline path');
    const root = new URL('../', scriptUrl);
    const url = new URL(value, scriptUrl);
    const path = decodeURIComponent(url.pathname);
    const rootPath = decodeURIComponent(root.pathname);
    if (url.origin !== root.origin || !path.startsWith(rootPath) || url.hash || url.username || url.password
        || path.split('/').some(part => part.startsWith('.')))
      throw new Error('Offline path outside public publication');
    return url.href;
  }
  function validateIndex(index, cacheName, scriptUrl) {
    if (!index || index.cacheName !== cacheName || !cacheName.startsWith('mat-codex-')
        || !Array.isArray(index.app) || !Array.isArray(index.all))
      throw new Error('Offline index/cache version mismatch');
    const app = new Set(index.app.map(value => publicationUrl(value, scriptUrl)));
    const all = new Set(index.all.map(value => publicationUrl(value, scriptUrl)));
    const indexUrl = new URL('./offline-index.json', scriptUrl).href;
    if (!app.has(indexUrl) || [...app].some(url => !all.has(url)))
      throw new Error('Incomplete offline index');
    return { app, all };
  }
  function canStore(response, origin) {
    const directives = (response.headers.get('cache-control') || '').split(',');
    const privateResponse = directives.some(value => /^(?:private|no-store)(?:\s*=|\s*$)/i.test(value.trim()));
    return response.status === 200 && !privateResponse && !response.redirected
      && response.type !== 'opaque' && response.type !== 'opaqueredirect'
      && (!response.url || new URL(response.url).origin === origin);
  }
  self.MATOfflinePolicy = Object.freeze({ publicationUrl, validateIndex, canStore });
})();
