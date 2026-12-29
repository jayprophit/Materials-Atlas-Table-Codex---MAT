import { test, expect, type Page } from '@playwright/test';

// This qualification exercises the real document scroll and IndexedDB.
// Network interception makes lazy chapter navigation deterministic.
test.use({serviceWorkers:'block'});
const A = 'records/0001-Hydrogen-H/0001-Hydrogen-H.md';
const B = 'records/0003-Lithium-Li/0003-Lithium-Li.md';
const hash = (id:string, anchor='') => '#read/' + encodeURIComponent(id) + (anchor ? '?section='+encodeURIComponent(anchor) : '');

async function start(page:Page, route='#cover') {
  await page.addInitScript(() => localStorage.setItem('mat-tour-seen', JSON.stringify({version:1,ts:Date.now()})));
  await page.goto('/book/'+route,{waitUntil:'domcontentloaded'});
  await expect(page.locator('#count')).toContainText('119 records');
}
async function chapter(page:Page,id:string) {
  await expect(page.locator('#source-link')).toHaveAttribute('href','../'+id);
  await expect(page.locator('#page')).toHaveAttribute('aria-busy','false');
  await expect.poll(()=>page.evaluate(()=>{
    const el=document.scrollingElement!;
    return el.scrollHeight-el.clientHeight;
  })).toBeGreaterThan(100);
}
async function navigate(page:Page,route:string) {
  await page.evaluate(h=>location.hash=h,route);
}
async function scroll(page:Page,percent:number) {
  await page.evaluate(p=>{
    const el=document.scrollingElement!;
    window.scrollTo({top:Math.round((el.scrollHeight-el.clientHeight)*p/100),behavior:'instant'});
  },percent);
  await expect.poll(async()=>Math.abs((await page.evaluate(()=>parseFloat((document.getElementById('progress') as HTMLElement).style.width)))-percent)).toBeLessThanOrEqual(2);
}
async function viewportPercent(page:Page) {
  return page.evaluate(()=>{
    const el=document.scrollingElement!;
    return Math.round(100*el.scrollTop/(el.scrollHeight-el.clientHeight));
  });
}
async function storedPosition(page:Page,id:string) {
  return page.evaluate(async chapterId=>{
    const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
    return (await mod.getPosition(chapterId))?.scrollPct ?? null;
  },id);
}

test('document scrolling saves the originating chapter, restores navigation and flushes on cover',async({page})=>{
  await start(page,hash(A));
  await chapter(page,A);
  await page.evaluate(async id=>{
    const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
    await mod.savePosition(id,25);
  },B);
  await scroll(page,65);
  // Navigate within the former debounce window: A must be saved and the
  // stored B position must not be overwritten by A's pending callback.
  await navigate(page,hash(B));
  await chapter(page,B);
  await expect.poll(async()=>Math.abs((await storedPosition(page,A) ?? -100)-65)).toBeLessThanOrEqual(2);
  await expect.poll(async()=>Math.abs((await viewportPercent(page))-25)).toBeLessThanOrEqual(2);
  expect(await storedPosition(page,B)).toBe(25);
  await scroll(page,55);
  await navigate(page,'#cover');
  await expect(page.locator('#cover')).toBeVisible();
  await expect.poll(async()=>Math.abs((await storedPosition(page,B) ?? -100)-55)).toBeLessThanOrEqual(2);
  expect(await storedPosition(page,'')).toBeNull();
  await expect(page.locator('#progress')).toHaveAttribute('style',/width:\s*0%/);
  await navigate(page,hash(A));
  await chapter(page,A);
  await expect.poll(async()=>Math.abs((await viewportPercent(page))-65)).toBeLessThanOrEqual(2);
});

test('explicit section while loading opens collapsed ancestor, takes keyboard focus and preserves active chapter',async({page})=>{
  await start(page);
  await page.evaluate(async id=>{
    const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
    await mod.savePosition(id,1);
  },B);
  let release!:()=>void, seen!:()=>void;
  const blocked=new Promise<void>(r=>release=r), requested=new Promise<void>(r=>seen=r);
  await page.route('**/'+B,async route=>{
    seen();
    await blocked;
    await route.continue();
  });
  await navigate(page,hash(B));
  await requested;
  await navigate(page,hash(B,'aluminium-lithium'));
  release();
  await chapter(page,B);
  const target=page.locator('#page #aluminium-lithium');
  await expect(target).toBeVisible();
  await expect(target).toBeFocused();
  await expect.poll(()=>target.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    return rect.top>=0 && rect.top<window.innerHeight;
  })).toBe(true);
  expect(await viewportPercent(page)).toBeGreaterThan(1);

  // The actual keyboard skip link must not replace the chapter route with
  // #reader, which used to send the SPA back to its cover.
  await page.locator('.skip-link').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#reader')).toBeFocused();
  await expect(page.locator('#page')).toBeVisible();
  expect(new URL(page.url()).hash).toBe(hash(B,'aluminium-lithium'));

  // The chapter jump selector also reveals deep headings rather than
  // attempting to scroll a collapsed, invisible target.
  await page.locator('#jump').selectOption('magnesium-lithium');
  await expect(page.locator('#page #magnesium-lithium')).toBeFocused();
  expect(new URL(page.url()).hash).toBe(hash(B,'magnesium-lithium'));
});

test('mobile document scroll wins over a stale asynchronous restore',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await start(page);
  await page.evaluate(async id=>{
    const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
    const {storage}=await import(new URL('./modules/storage.mjs',location.href).href);
    await mod.savePosition(id,80);
    const original=storage.get;
    storage.get=async(name:string,key:string)=>{
      if(name==='readingPositions' && key===id){
        storage.get=original;
        const value=await original(name,key);
        return new Promise(resolve=>{
          (window as any).releaseReadingPosition=()=>resolve(value);
        });
      }
      return original(name,key);
    };
  },B);
  await navigate(page,hash(B));
  await chapter(page,B);
  await page.waitForFunction(()=>typeof (window as any).releaseReadingPosition==='function');
  await scroll(page,35);
  await page.evaluate(()=> (window as any).releaseReadingPosition());
  await expect.poll(async()=>Math.abs((await storedPosition(page,B) ?? -100)-35)).toBeLessThanOrEqual(2);
  await expect.poll(async()=>Math.abs((await viewportPercent(page))-35)).toBeLessThanOrEqual(2);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
