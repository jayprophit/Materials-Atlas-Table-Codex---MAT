import {test,expect,type Page} from '@playwright/test';
const A='docs/00-front-matter/03-How-to-Use-MAT-Codex.md';
const B='records/0003-Lithium-Li/0003-Lithium-Li.md';
const C='records/0001-Hydrogen-H/0001-Hydrogen-H.md';
const hash=(id:string)=>'#read/'+encodeURIComponent(id);
async function start(page:Page){
 await page.addInitScript(()=>localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()})));
 await page.goto('/book/#cover',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#count')).toContainText('119 records');
}
async function open(page:Page,id:string){
 await page.evaluate(h=>location.hash=h,hash(id));
 await expect(page.locator('#source-link')).toHaveAttribute('href','../'+id);
 await expect(page.locator('#page')).toHaveAttribute('aria-busy','false');
}
test('concurrent real reader history writes are unique and cover links do not duplicate a chapter',async({page,context})=>{
 await start(page);
 const other=await context.newPage();await start(other);
 // Exercise a burst of same-origin actual storage transactions from two tabs.
 const burst=(p:Page)=>p.evaluate(async id=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  const {storage}=await import(new URL('./modules/storage.mjs',location.href).href);
  await storage.openDB();
  await Promise.all(Array.from({length:8},()=>mod.addToHistory(id,'Synthetic guide label',null)));
 },A);
 await Promise.all([burst(page),burst(other)]);
 const count=await page.evaluate(async id=>{
  const {storage}=await import(new URL('./modules/storage.mjs',location.href).href);
  return (await storage.getAll('history')).filter((h:any)=>h.chapterId===id).length;
 },A);
 expect(count).toBe(1);
 await open(page,B);await open(other,B);
 // Wait for the real navigation's non-blocking history writes.
 await expect.poll(()=>page.evaluate(async id=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  return (await mod.getHistory()).filter((h:any)=>h.chapterId===id).length;
 },B)).toBe(1);
 await other.close();
 await page.evaluate(()=>location.hash='#cover');
 await expect(page.locator('#continue-list .continue-item')).toHaveCount(1);
 await expect(page.locator('#recent-list .recent-item')).toHaveCount(1);
 const links=await page.locator('#continue-list a,#recent-list a').evaluateAll(xs=>xs.map(x=>x.getAttribute('href')));
 expect(new Set(links).size).toBe(2);
});
test('legacy duplicate history is deduplicated on display and atomic refresh retains 50 distinct chapters',async({page})=>{
 await start(page);
 await page.evaluate(async ({a,b})=>{
  const {storage}=await import(new URL('./modules/storage.mjs',location.href).href);
  await storage.putMany([{storeName:'history',records:[
   {id:'old',chapterId:a,title:'Old guide',record:null,openedAt:'2020-01-01T00:00:00Z'},
   {id:'new',chapterId:a,title:'New guide',record:null,openedAt:'2020-01-02T00:00:00Z'},
   {id:'other',chapterId:b,title:'Other chapter',record:null,openedAt:'2020-01-01T00:00:00Z'}
  ]}]);
 },{a:A,b:B});
 await page.reload({waitUntil:'domcontentloaded'});
 await expect(page.locator('#continue-list')).toContainText('New guide');
 await expect(page.locator('#recent-list .recent-item')).toHaveCount(1);
 await expect(page.locator('#recent-list')).toContainText('Other chapter');
 const result=await page.evaluate(async ({a,c})=>{
  const {storage}=await import(new URL('./modules/storage.mjs',location.href).href);
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  await mod.addToHistory(a,'Refreshed guide',null);
  const prior=await storage.getAll('history');
  await Promise.all(Array.from({length:55},(_,i)=>mod.addToHistory('synthetic-'+i,'Synthetic history '+i,null)));
  await mod.addToHistory(c,'Latest real chapter',null);
  const rows=await storage.getAll('history');
  return {oldRemoved:!prior.some((h:any)=>h.id==='old'),newPreserved:prior.some((h:any)=>h.id==='new'&&h.title==='Refreshed guide'),
   count:rows.length,distinct:new Set(rows.map((h:any)=>h.chapterId)).size,latestPresent:rows.some((h:any)=>h.chapterId===c)};
 },{a:A,c:C});
 expect(result).toEqual({oldRemoved:true,newPreserved:true,count:50,distinct:50,latestPresent:true});
});
