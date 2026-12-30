import {test,expect} from '@playwright/test';
test('Escape cancels pending search; filter changes do not duplicate history and results dismiss on navigation',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()})));
 await page.goto('/book/#cover',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#count')).toContainText('119 records');
 const search=page.locator('#search'),results=page.locator('#results');
 await page.evaluate(()=>{
  const input=document.querySelector('#search') as HTMLInputElement;
  input.value='Synthetic cancelled query';
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
 });
 await page.waitForTimeout(350);
 await expect(results).toBeHidden();
 expect(await page.evaluate(async()=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);return mod.getSearchHistory();
 })).toHaveLength(0);
 // Escape intentionally also closes the existing navigation sidebar.
 await expect(page.locator('#toc-toggle')).toHaveAttribute('aria-expanded','false');
 await page.locator('#toc-toggle').click();
 await page.locator('#my-reading > summary').click();
 await search.fill('Hydrogen');
 await expect(results).toBeVisible();
 await expect(page.locator('.search-hist-entry')).toHaveCount(1);
 await expect(page.locator('.search-hist-entry')).toContainText('Hydrogen');
 await page.locator('#adv-toggle').click();
 await page.locator('#opt-title').check();
 await page.locator('#opt-count').selectOption('15');
 expect(await page.evaluate(async()=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);return (await mod.getSearchHistory()).map((x:any)=>x.query);
 })).toEqual(['Hydrogen']);
 const result=results.locator('a.res-item').first();
 await expect(result).toBeVisible();await result.click();
 await expect(results).toBeHidden();
 await expect(page.locator('#content')).toBeVisible();
});


test('repeat searches and concurrent tabs retain exactly twenty distinct recent queries',async({page,context})=>{
 const start=async(p:import('@playwright/test').Page)=>{
  await p.addInitScript(()=>localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()})));
  await p.goto('/book/#cover',{waitUntil:'domcontentloaded'});
  await expect(p.locator('#count')).toContainText('119 records');
 };
 await start(page);
 const other=await context.newPage();await start(other);
 // Attribute one identical legacy import to disposable fixture state only.
 await page.evaluate(async()=>{
  const {storage}=await import(new URL('./modules/storage.mjs',location.href).href);
  await storage.putMany([{storeName:'searchHistory',records:[
   {id:'old',query:'Hydrogen ',timestamp:'2020-01-01T00:00:00Z'},
   {id:'new',query:'Hydrogen',timestamp:'2020-01-02T00:00:00Z'}
  ]}]);
 });
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#my-reading > summary').click();
 await expect(page.locator('.search-hist-entry')).toHaveCount(1);
 const burst=(p:import('@playwright/test').Page)=>p.evaluate(async()=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  await Promise.all(Array.from({length:12},()=>mod.addSearchHistory(' Hydrogen ')));
 });
 await Promise.all([burst(page),burst(other)]);
 const persisted=await page.evaluate(async()=>{
  const {storage}=await import(new URL('./modules/storage.mjs',location.href).href);
  return await storage.getAll('searchHistory');
 });
 expect(persisted).toHaveLength(1);
 expect(persisted[0]).toMatchObject({id:'new',query:'Hydrogen'});
 const distinct=(p:import('@playwright/test').Page,prefix:string)=>p.evaluate(async prefix=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  await Promise.all(Array.from({length:25},(_,i)=>mod.addSearchHistory(prefix+' '+i)));
 },prefix);
 await Promise.all([distinct(page,'Synthetic A'),distinct(other,'Synthetic B')]);
 await other.close();
 // The timestamp is a real millisecond clock; wait past an equal-time tie.
 await page.waitForTimeout(25);
 const final=await page.evaluate(async()=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  const {storage}=await import(new URL('./modules/storage.mjs',location.href).href);
  await mod.addSearchHistory('Final synthetic query');
  const rows=await storage.getAll('searchHistory');
  return {length:rows.length,unique:new Set(rows.map((r:any)=>r.query)).size,
          latest:(await mod.getSearchHistory())[0].query};
 });
 expect(final).toEqual({length:20,unique:20,latest:'Final synthetic query'});
});
