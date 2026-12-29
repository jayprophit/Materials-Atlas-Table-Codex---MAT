import {test,expect,type Page} from '@playwright/test';

const A='docs/00-front-matter/03-How-to-Use-MAT-Codex.md';
const B='records/0003-Lithium-Li/0003-Lithium-Li.md';
const H='records/0001-Hydrogen-H/0001-Hydrogen-H.md';
const hash=(id:string)=>'#read/'+encodeURIComponent(id);
async function start(page:Page,route:string){
 await page.addInitScript(()=>localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()})));
 await page.goto('/book/'+route,{waitUntil:'domcontentloaded'});
 await expect(page.locator('#count')).toContainText('119 records');
}
async function chapter(page:Page,id:string){
 await expect(page.locator('#source-link')).toHaveAttribute('href','../'+id);
 await expect(page.locator('#page')).toHaveAttribute('aria-busy','false');
 await expect(page.locator('#bookmark-btn')).toBeEnabled();
}
async function navigate(page:Page,id:string){await page.evaluate(h=>location.hash=h,hash(id));}

test('actual chapter bookmark toggles, survives reload, recognizes legacy title and preserves section bookmarks',async({page})=>{
 await start(page,hash(A));await chapter(page,A);
 const button=page.locator('#bookmark-btn');
 await expect(button).toHaveAttribute('aria-pressed','false');
 await button.focus();
 await page.keyboard.press('Space');
 await expect(button).toHaveAttribute('aria-pressed','true');
 await expect(button).toBeFocused();
 await expect(button).toContainText('Bookmarked');
 await page.locator('#my-reading > summary').click();
 await expect(page.locator('.bookmark-entry')).toHaveCount(1);
 const current=await page.evaluate(async()=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  return (await mod.getBookmarks())[0];
 });
 expect(current.chapterId).toBe(A);expect(current.heading).toBeNull();
 await page.reload({waitUntil:'domcontentloaded'});
 await chapter(page,A);
 await expect(button).toHaveAttribute('aria-pressed','true');
 await button.click();
 await expect(button).toHaveAttribute('aria-pressed','false');

 // Reproduce legacy title-heading marks and imported section marks.
 const title=await page.locator('#studio-chapter').textContent();
 await page.evaluate(async ({id,title})=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  await mod.addBookmark(id,title,null);
  await mod.addBookmark(id,'Different section',null);
 },{id:A,title});
 await page.reload({waitUntil:'domcontentloaded'});
 await chapter(page,A);
 await expect(button).toHaveAttribute('aria-pressed','true');
 await button.click();
 await expect(button).toHaveAttribute('aria-pressed','false');
 const sectionRows=await page.evaluate(async id=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  return (await mod.getBookmarks()).filter((b:any)=>b.chapterId===id).map((b:any)=>b.heading);
 },A);
 expect(sectionRows).toEqual(['Different section']);
 await button.click();
 await expect(button).toHaveAttribute('aria-pressed','true');
 await page.locator('#my-reading > summary').click();
 const savedChapter=page.locator('.bookmark-entry').filter({hasText:title!});
 await savedChapter.getByRole('button',{name:'Remove saved bookmark'}).click();
 await expect(button).toHaveAttribute('aria-pressed','false');
 await expect(page.locator('.bookmark-entry')).toHaveCount(1);
 await expect(page.locator('.bookmark-entry')).toContainText('Different section');
});

test('chapter route changes discard stale bookmark lookup; concurrent atomic toggles cannot duplicate chapter marks',async({page})=>{
 await start(page,hash(B));await chapter(page,B);
 await page.evaluate(async ({id,title})=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  const {storage}=await import(new URL('./modules/storage.mjs',location.href).href);
  await mod.addBookmark(id,null,null);
  const original=storage.getAll;
  storage.getAll=async(name:string)=>{
   if(name==='bookmarks'){
    storage.getAll=original;
    const snapshot=await original(name);
    return new Promise(resolve=>{(window as any).releaseBookmarkLookup=()=>resolve(snapshot)});
   }
   return original(name);
  };
 },{id:A,title:'Guide'});
 await navigate(page,A);
 await expect(page.locator('#source-link')).toHaveAttribute('href','../'+A);
 await page.waitForFunction(()=>typeof (window as any).releaseBookmarkLookup==='function');
 await navigate(page,B);await chapter(page,B);
 const button=page.locator('#bookmark-btn');
 await expect(button).toHaveAttribute('aria-pressed','false');
 await page.evaluate(async()=>{(window as any).releaseBookmarkLookup();await new Promise(resolve=>setTimeout(resolve,0));});
 // A's stale true result must never repaint B's false button.
 await expect(button).toHaveAttribute('aria-pressed','false');
 await button.click();await expect(button).toHaveAttribute('aria-pressed','true');
 const toggles=await page.evaluate(async id=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  // New chapter key with no existing mark, concurrent transactions should
  // alternate true then false, not create duplicates.
  const outcomes=await Promise.all([mod.toggleChapterBookmark(id,'Synthetic title',null),mod.toggleChapterBookmark(id,'Synthetic title',null)]);
  return {outcomes,remaining:(await mod.getBookmarks()).filter((b:any)=>b.chapterId===id).length};
 },H);
 expect(toggles).toEqual({outcomes:[true,false],remaining:0});
 const states=await page.evaluate(async ({a,b})=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  const list=await mod.getBookmarks();
  return {a:list.filter((x:any)=>x.chapterId===a).length,b:list.filter((x:any)=>x.chapterId===b).length};
 },{a:A,b:B});
 expect(states).toEqual({a:1,b:1});
});

test('restored favorites link to canonical chapters and numeric keys remove exactly; unavailable records stay removable',async({page})=>{
 await start(page,'#cover');
 await page.evaluate(async ()=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  await mod.importReaderData(JSON.stringify({version:1,favorites:[
    {recordNumber:'0001',addedAt:new Date().toISOString()},
    {recordNumber:3,addedAt:new Date().toISOString()},
    {recordNumber:'9999',addedAt:new Date().toISOString()},
  ]}));
 });
 await page.reload({waitUntil:'domcontentloaded'});
 await expect(page.locator('#count')).toContainText('119 records');
 await page.locator('#my-reading > summary').click();
 const lithium=page.locator('.favorite-entry').filter({hasText:'MAT:0003'});
 await expect(lithium.locator('a')).toHaveAttribute('href',hash(B));
 await lithium.locator('a').click();
 await chapter(page,B);
 await lithium.getByRole('button',{name:'Remove favorite'}).click();
 await expect(lithium).toHaveCount(0);
 const hydrogen=page.locator('.favorite-entry').filter({hasText:'MAT:0001'});
 await expect(hydrogen.locator('a')).toHaveAttribute('href',hash(H));
 const unavailable=page.locator('.favorite-entry').filter({hasText:'MAT:9999'});
 await expect(unavailable).toContainText('unavailable');
 await expect(unavailable.locator('a')).toHaveCount(0);
 await unavailable.getByRole('button',{name:'Remove favorite'}).click();
 await expect(unavailable).toHaveCount(0);
 const keys=await page.evaluate(async()=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  return (await mod.getFavorites()).map((f:any)=>f.recordNumber);
 });
 expect(keys).toEqual(['0001']);
});
