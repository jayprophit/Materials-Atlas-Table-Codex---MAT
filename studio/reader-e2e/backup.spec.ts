import { test, expect } from '@playwright/test';

test('reader backup preflight and atomic IndexedDB rollback preserve existing data; saved text remains inert', async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('mat-tour-seen', JSON.stringify({version:1,ts:Date.now()}));
  });
  await page.goto('/book/#cover', {waitUntil:'domcontentloaded'});
  await expect(page.locator('#count')).toContainText('119 records');
  const probe = 'quoted" data-probe="literal';
  const query = "Reader's \"quoted\" search";
  const result = await page.evaluate(async ({probe,query}) => {
    const mod = await import(new URL('./modules/reading-memory.mjs', location.href).href);
    const {storage} = await import(new URL('./modules/storage.mjs', location.href).href);
    const now = new Date().toISOString();
    const old = {id:'existing',chapterId:'README.md',heading:'Original',record:null,createdAt:now};
    await storage.put('bookmarks',old);
    let malformedRejected=false, transactionRejected=false;
    try {
      await mod.importReaderData(JSON.stringify({version:1,bookmarks:[{...old,heading:'Overwrite'}],notes:[{id:'bad'}]}));
    } catch { malformedRejected=true; }
    const afterMalformed = await storage.get('bookmarks','existing');
    try {
      await storage.putMany([{storeName:'bookmarks',records:[{...old,heading:'Overwrite'},{...old,id:'new'}]},
        {storeName:'notes',records:[{chapterId:'README.md'}]}]);
    } catch { transactionRejected=true; }
    const afterTransaction = await storage.get('bookmarks','existing');
    const newEntry = await storage.get('bookmarks','new');
    const valid = await mod.importReaderData(JSON.stringify({version:1,bookmarks:[{...old,id:probe,heading:'Quoted ID'}]}));
    const restored = await storage.get('bookmarks',probe);
    await mod.addSearchHistory(query);
    return {malformedRejected,transactionRejected,afterMalformed:afterMalformed.heading,
      afterTransaction:afterTransaction.heading,newAbsent:newEntry===undefined,valid,restored:restored.heading};
  },{probe,query});
  expect(result).toEqual({malformedRejected:true,transactionRejected:true,afterMalformed:'Original',
    afterTransaction:'Original',newAbsent:true,valid:true,restored:'Quoted ID'});

  await page.reload({waitUntil:'domcontentloaded'});
  await expect(page.locator('#count')).toContainText('119 records');
  await page.locator('#my-reading > summary').click();
  const bookmark = page.locator('.bookmark-entry').filter({hasText:'Quoted ID'});
  await expect(bookmark.locator('button')).toHaveAttribute('data-bm',probe);
  await expect(bookmark.locator('[data-probe]')).toHaveCount(0);
  const search = page.locator('.search-hist-entry a').filter({hasText:query});
  await expect(search).toBeVisible();
  await expect(search).not.toHaveAttribute('onclick');
  await search.click();
  await expect(page.locator('#search')).toHaveValue(query);
});
