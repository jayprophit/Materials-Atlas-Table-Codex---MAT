import {test,expect,type Page} from '@playwright/test';
const A='docs/00-front-matter/03-How-to-Use-MAT-Codex.md';
const B='records/0003-Lithium-Li/0003-Lithium-Li.md';
const hash=(id:string)=>'#read/'+encodeURIComponent(id);
async function open(page:Page){
 await page.addInitScript(()=>localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()})));
 await page.goto('/book/'+hash(A));
 await expect(page.locator('#source-link')).toHaveAttribute('href','../'+A);
 await expect(page.locator('#page')).toHaveAttribute('aria-busy','false');
 await expect(page.locator('#translate-btn')).toBeEnabled();
 await page.locator('#studio > summary').click();
 await page.locator('#lang').selectOption('fr');
 // A small deterministic synthetic prose fixture, with no external service calls.
 await page.evaluate(()=>{document.querySelector('#page')!.innerHTML='<p>Test first sentence.</p><p>Test second sentence.</p>';});
}
async function mock(page:Page){
 await page.evaluate(()=>{
  const realFetch=window.fetch.bind(window);
  const w=window as any;
  w.translationRequests=[];
  window.fetch=(input:any,init?:RequestInit)=>{
   if(!String(input).startsWith('https://api.mymemory.translated.net/'))return realFetch(input,init);
   return new Promise(resolve=>{
    w.translationRequests.push({signal:init?.signal,resolve:()=>resolve(new Response(JSON.stringify({responseData:{translatedText:'Texte synthétique'}})))});
   });
  };
 });
}
test('clear cancels an in-flight translation and discards even a late provider response',async({page})=>{
 await open(page);await mock(page);
 await page.locator('#translate-btn').click();
 await page.waitForFunction(()=> (window as any).translationRequests.length===1);
 await page.locator('#clear-translation').click();
 await page.evaluate(()=> (window as any).translationRequests[0].resolve());
 await expect(page.locator('#translate-btn')).toBeEnabled();
 await page.waitForTimeout(500);
 expect(await page.evaluate(()=> (window as any).translationRequests.length)).toBe(1);
 expect(await page.evaluate(()=> (window as any).translationRequests[0].signal?.aborted)).toBe(true);
 await expect(page.locator('.mt-text')).toHaveCount(0);
 await expect(page.locator('#mt-note')).toBeHidden();
});
test('navigation and language changes invalidate old requests; retry displays only one language',async({page})=>{
 await open(page);await mock(page);
 await page.locator('#translate-btn').click();
 await page.waitForFunction(()=> (window as any).translationRequests.length===1);
 await page.evaluate(h=>location.hash=h,hash(B));
 await expect(page.locator('#source-link')).toHaveAttribute('href','../'+B);
 await expect(page.locator('#page')).toHaveAttribute('aria-busy','false');
 await page.evaluate(()=> (window as any).translationRequests[0].resolve());
 await expect(page.locator('#translate-btn')).toBeEnabled();
 await page.evaluate(()=>{document.querySelector('#page')!.innerHTML='<p>Another test sentence.</p>';});
 await page.locator('#translate-btn').click();
 await page.waitForFunction(()=> (window as any).translationRequests.length===2);
 await page.locator('#lang').selectOption('de');
 await page.evaluate(()=> (window as any).translationRequests[1].resolve());
 await expect(page.locator('#translate-btn')).toBeEnabled();
 await page.locator('#translate-btn').click();
 await page.waitForFunction(()=> (window as any).translationRequests.length===3);
 await page.evaluate(()=> (window as any).translationRequests[2].resolve());
 await expect(page.locator('.mt-text')).toHaveCount(1);
 await expect(page.locator('.mt-text')).toHaveAttribute('lang','de');
 await expect(page.locator('#mt-note')).toContainText('English source remains authoritative');
 await page.locator('#translate-btn').click();
 await page.waitForFunction(()=> (window as any).translationRequests.length===4);
 await page.evaluate(()=> (window as any).translationRequests[3].resolve());
 await expect(page.locator('#translate-btn')).toBeEnabled();
 await expect(page.locator('.mt-text')).toHaveCount(1);
});
