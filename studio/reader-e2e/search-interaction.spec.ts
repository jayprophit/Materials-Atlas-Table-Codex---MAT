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
