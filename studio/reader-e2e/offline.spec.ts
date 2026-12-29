import { test, expect } from '@playwright/test';

test('reader service worker caches only public edition assets and reads a saved document offline', async ({ page, context }) => {
  await page.goto('/book/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(async () => {
    await Promise.race([navigator.serviceWorker.ready, new Promise((_,reject) =>
      setTimeout(() => reject(new Error('service worker install timeout')), 60000))]);
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const prepared = await page.evaluate(async () => {
    const index = await (await fetch('./offline-index.json')).json();
    const cache = await caches.open(index.cacheName);
    const document = new URL('../README.md', location.href).href;
    const unrelated = new URL('../package.json?offline-probe=1', location.href).href;
    const knownResponse = await fetch(document);
    const knownText = await knownResponse.text();
    const unrelatedResponse = await fetch(unrelated);
    await unrelatedResponse.text();
    return {
      document, unrelated, knownOk: knownResponse.ok, knownTextLength: knownText.length,
      unrelatedOk: unrelatedResponse.ok, documentSaved: !!await cache.match(document),
      unrelatedSaved: !!await cache.match(unrelated),
    };
  });
  expect(prepared.knownOk).toBe(true);
  expect(prepared.knownTextLength).toBeGreaterThan(0);
  expect(prepared.documentSaved).toBe(true);
  expect(prepared.unrelatedOk).toBe(true);
  expect(prepared.unrelatedSaved).toBe(false);

  await context.setOffline(true);
  try {
    const observed = await page.evaluate(async ({ document, unrelated }) => {
      const saved = await fetch(document);
      let unrelatedBlocked = false;
      try { await fetch(unrelated); } catch { unrelatedBlocked = true; }
      return { savedOk: saved.ok, savedTextLength: (await saved.text()).length, unrelatedBlocked };
    }, prepared);
    expect(observed.savedOk).toBe(true);
    expect(observed.savedTextLength).toBe(prepared.knownTextLength);
    expect(observed.unrelatedBlocked).toBe(true);
  } finally {
    await context.setOffline(false);
  }
});
