import {test,expect} from '@playwright/test';
const A='docs/00-front-matter/03-How-to-Use-MAT-Codex.md';
const hash='#read/'+encodeURIComponent(A);
test('confirmed reader data deletion drains pending search/position writes and clears private suggestions without display preferences',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()})));
 await page.goto('/book/'+hash,{waitUntil:'domcontentloaded'});
 await expect(page.locator('#source-link')).toHaveAttribute('href','../'+A);
 await expect(page.locator('#page')).toHaveAttribute('aria-busy','false');
 await expect(page.locator('#add-note-btn')).toBeEnabled();
 await page.locator('#my-reading > summary').click();
 await page.evaluate(async id=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  await mod.addNote(id,'Synthetic note',null,null);
  await mod.savePosition(id,30);
  localStorage.setItem('mat-suggestions-v2',JSON.stringify({[id]:['Private synthetic suggestion']}));
  localStorage.setItem('mat-theme','dark');
 },A);
 const dialogs:string[]=[];
 page.on('dialog',async d=>{dialogs.push(d.message());await d.accept();});
 // Queue both debounced producers and invoke the real delete control in the
 // same browser task so neither timer can win this regression.
 await page.evaluate(()=>{
  const scroller=document.scrollingElement!;
  scroller.scrollTop=Math.max(100,(scroller.scrollHeight-scroller.clientHeight)*.5);
  window.dispatchEvent(new Event('scroll'));
  const input=document.querySelector('#search') as HTMLInputElement;
  input.value='Synthetic pending private search';
  input.dispatchEvent(new Event('input'));
  (document.querySelector('#delete-all-btn') as HTMLButtonElement).click();
 });
 await expect.poll(()=>dialogs.length).toBe(3);
 expect(dialogs[2]).toContain('Saved reading data and suggestions deleted');
 await expect(page.locator('#cover')).toBeVisible();
 await page.waitForTimeout(1000);
 const snapshot=await page.evaluate(async()=>{
  const {storage}=await import(new URL('./modules/storage.mjs',location.href).href);
  const all=await storage.getAllMany(storage.STORES.map((s:any)=>s.name));
  return {counts:Object.values(all).map((rows:any)=>rows.length),suggestions:localStorage.getItem('mat-suggestions-v2'),theme:localStorage.getItem('mat-theme')};
 });
 expect(snapshot.counts.every(n=>n===0)).toBe(true);
 expect(snapshot.suggestions).toBeNull();expect(snapshot.theme).toBe('dark');
 await expect(page.locator('#search')).toHaveValue('');
 await expect(page.locator('#notes-list')).toContainText('No notes yet');
});
