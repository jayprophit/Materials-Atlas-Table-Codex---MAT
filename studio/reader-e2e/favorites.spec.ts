import {test,expect,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';
const A='docs/00-front-matter/03-How-to-Use-MAT-Codex.md';
const H='records/0001-Hydrogen-H/0001-Hydrogen-H.md';
const B='records/0003-Lithium-Li/0003-Lithium-Li.md';
const hash=(id:string)=>'#read/'+encodeURIComponent(id);
async function start(page:Page,id:string){
 await page.addInitScript(()=>localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()})));
 await page.goto('/book/'+hash(id),{waitUntil:'domcontentloaded'});await chapter(page,id);
}
async function chapter(page:Page,id:string){
 await expect(page.locator('#source-link')).toHaveAttribute('href','../'+id);
 await expect(page.locator('#page')).toHaveAttribute('aria-busy','false');
}
async function navigate(page:Page,id:string){await page.evaluate(h=>location.hash=h,hash(id));await chapter(page,id);}
test('actual reader can favorite a published record, retain on reload/export and remove from My Reading',async({page})=>{
 await start(page,H);
 const button=page.locator('#favorite-btn');
 await expect(button).toBeVisible();await expect(button).toHaveAttribute('aria-disabled','false');
 await button.focus();await page.keyboard.press('Space');
 await expect(button).toHaveAttribute('aria-pressed','true');await expect(button).toBeFocused();
 await page.locator('#my-reading > summary').click();
 const entry=page.locator('.favorite-entry');await expect(entry).toHaveCount(1);
 await expect(entry.locator('a')).toHaveAttribute('href',hash(H));
 await page.reload({waitUntil:'domcontentloaded'});await chapter(page,H);
 await expect(button).toHaveAttribute('aria-pressed','true');
 await page.locator('#my-reading > summary').click();
 const dl=page.waitForEvent('download');await page.locator('#export-btn').click();
 const backup=JSON.parse(await readFile((await (await dl).path())!,'utf8'));
 expect(backup.favorites.map((f:any)=>f.recordNumber)).toEqual(['0001']);
 await entry.getByRole('button',{name:'Remove favorite'}).click();
 await expect(button).toHaveAttribute('aria-pressed','false');
 await expect(entry).toHaveCount(0);
 await navigate(page,A);await expect(button).toBeHidden();
});
test('legacy aliases are one favorite; atomic toggles avoid duplicates and stale route lookup cannot repaint new record',async({page})=>{
 await start(page,H);
 await page.evaluate(async()=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  const now=new Date().toISOString();
  await mod.importReaderData(JSON.stringify({version:1,favorites:[{recordNumber:1,addedAt:now},{recordNumber:'MAT:0001',addedAt:now},{recordNumber:'9999',addedAt:now}]}));
 });
 await page.reload({waitUntil:'domcontentloaded'});await chapter(page,H);
 const button=page.locator('#favorite-btn');await expect(button).toHaveAttribute('aria-pressed','true');
 await page.locator('#my-reading > summary').click();
 await expect(page.locator('.favorite-entry').filter({hasText:'MAT:0001'})).toHaveCount(1);
 await button.click();await expect(button).toHaveAttribute('aria-pressed','false');
 const keys=await page.evaluate(async()=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  const outcomes=await Promise.all([mod.toggleRecordFavorite(3),mod.toggleRecordFavorite('MAT:0003')]);
  return {outcomes,keys:(await mod.getFavorites()).map((f:any)=>f.recordNumber)};
 });
 expect(keys).toEqual({outcomes:[true,false],keys:['9999']});
 await button.click();await expect(button).toHaveAttribute('aria-pressed','true');
 await navigate(page,B);await expect(button).toHaveAttribute('aria-pressed','false');
 await page.evaluate(async()=>{
  const {storage}=await import(new URL('./modules/storage.mjs',location.href).href);
  const original=storage.getAll;
  storage.getAll=async(name:string)=>{
   if(name==='favorites'){
    storage.getAll=original;
    const snapshot=await original(name);
    return new Promise(resolve=>{(window as any).releaseFavorite=()=>resolve(snapshot)});
   }
   return original(name);
  };
 });
 await navigate(page,H);await page.waitForFunction(()=>typeof (window as any).releaseFavorite==='function');
 await navigate(page,B);await expect(button).toHaveAttribute('aria-disabled','false');
 await page.evaluate(()=> (window as any).releaseFavorite());
 await expect(button).toHaveAttribute('aria-pressed','false');
});
