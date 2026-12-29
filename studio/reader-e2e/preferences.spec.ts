import {test,expect,type Page} from '@playwright/test';

const chapter='docs/00-front-matter/03-How-to-Use-MAT-Codex.md';
const hash='#read/'+encodeURIComponent(chapter);
async function chapterLoaded(page:Page){
 await expect(page.locator('#count')).toContainText('119 records');
 await expect(page.locator('#source-link')).toHaveAttribute('href','../'+chapter);
 await expect(page.locator('#page')).toHaveAttribute('aria-busy','false');
}
const font=(page:Page)=>page.evaluate(()=>document.body.style.getPropertyValue('--font-size'));

test('Reset Preferences resets real persisted controls, keeps user reading data and unrelated storage',async({page})=>{
 const seeded={
  'mat-theme':'dark','mat-fs':'21','mat-mode':'book','mat-sidebar-open':'true','mat-rate':'1.5','mat-lang':'fr',
  'mat-toc-open':'{"guide":true}','mat-suggestions-v2':JSON.stringify({[chapter]:['Original suggestion']}),
  'mat-studio-project-v1':'studio data untouched','unrelated-reader-test':'untouched',
 };
 await page.addInitScript(values=>{
  localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()}));
  if(!sessionStorage.getItem('reader-reset-seeded')){
   for(const [key,value] of Object.entries(values))localStorage.setItem(key,value);
   sessionStorage.setItem('reader-reset-seeded','yes');
  }
 },seeded);
 await page.goto('/book/'+hash,{waitUntil:'domcontentloaded'});
 await chapterLoaded(page);
 await expect(page.locator('body')).not.toHaveClass(/\blight\b/);
 await expect(page.locator('body')).toHaveClass(/mode-book/);
 expect(await font(page)).toBe('21px');
 await expect(page.locator('#rate')).toHaveValue('1.5');
 await expect(page.locator('#lang')).toHaveValue('fr');
 await page.evaluate(async id=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  await mod.addBookmark(id,null,null);
  await mod.addHighlight(id,'Saved excerpt',null,'#f0d887');
  await mod.setPref('test-display','old');
 },chapter);
 await page.locator('#my-reading > summary').click();
 const dialogs:string[]=[];
 page.on('dialog',async dialog=>{dialogs.push(dialog.message());await dialog.accept()});
 await page.locator('#clear-prefs-btn').click();
 await expect.poll(()=>dialogs).toContain('Reading preferences reset.');
 await expect(page.locator('body')).toHaveClass(/\blight\b/);
 await expect(page.locator('body')).toHaveClass(/mode-codex/);
 expect(await font(page)).toBe('17px');
 await expect(page.locator('#rate')).toHaveValue('1');
 await expect(page.locator('#lang')).toHaveValue('');
 const state=await page.evaluate(async id=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  return {
   keys:['mat-theme','mat-fs','mat-mode','mat-sidebar-open','mat-rate','mat-lang','mat-voice'].map(k=>localStorage.getItem(k)),
   suggestions:localStorage.getItem('mat-suggestions-v2'),studio:localStorage.getItem('mat-studio-project-v1'),
   other:localStorage.getItem('unrelated-reader-test'),toc:JSON.parse(localStorage.getItem('mat-toc-open')||'{}').guide,
   bookmarks:(await mod.getBookmarks()).some((b:any)=>b.chapterId===id),
   highlights:(await mod.getHighlights()).some((h:any)=>h.chapterId===id),
   preference:await mod.getPref('test-display','reset'),
  };
 },chapter);
 expect(state).toEqual({keys:[null,null,null,null,null,null,null],suggestions:seeded['mat-suggestions-v2'],
  studio:seeded['mat-studio-project-v1'],other:'untouched',toc:true,bookmarks:true,highlights:true,preference:'reset'});
 await page.reload({waitUntil:'domcontentloaded'});
 await chapterLoaded(page);
 await expect(page.locator('body')).toHaveClass(/\blight\b/);
 await expect(page.locator('body')).toHaveClass(/mode-codex/);
 expect(await font(page)).toBe('17px');
});

test('focus reading has accessible exit, preserves previous mode and remains escapable after reload',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()})));
 await page.goto('/book/'+hash,{waitUntil:'domcontentloaded'});
 await chapterLoaded(page);
 await page.locator('[data-mode=book]').click();
 await page.locator('[data-mode=focus]').click();
 const exit=page.locator('#focus-exit-btn');
 await expect(exit).toBeVisible();
 await expect(exit).toBeFocused();
 await expect(page.locator('body')).toHaveClass(/mode-focus/);
 await expect(page.locator('#toc-toggle')).not.toBeVisible();
 await page.keyboard.press('Escape');
 await expect(page.locator('body')).toHaveClass(/mode-book/);
 await expect(page.locator('[data-mode=book]')).toBeFocused();
 await page.locator('[data-mode=focus]').click();
 await page.reload({waitUntil:'domcontentloaded'});
 await chapterLoaded(page);
 await expect(page.locator('body')).toHaveClass(/mode-focus/);
 await expect(exit).toBeVisible();
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 await exit.click();
 await expect(page.locator('body')).toHaveClass(/mode-codex/);
 await expect(page.locator('#toc-toggle')).toBeVisible();
 await expect(exit).not.toBeVisible();
 expect(await page.evaluate(()=>localStorage.getItem('mat-mode'))).toBe('codex');
});

test('blocked browser storage does not disable reader controls, chapter completion or service worker',async({page})=>{
 const errors:string[]=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()}));
  const read=Storage.prototype.getItem,write=Storage.prototype.setItem;
  Storage.prototype.getItem=function(key:string){
   if(this===localStorage&&key!=='mat-tour-seen')throw new DOMException('Storage blocked','SecurityError');
   return read.call(this,key);
  };
  Storage.prototype.setItem=function(key:string,value:string){
   if(this===localStorage&&key!=='mat-tour-seen')throw new DOMException('Storage blocked','SecurityError');
   return write.call(this,key,value);
  };
 });
 await page.goto('/book/'+hash,{waitUntil:'domcontentloaded'});
 await chapterLoaded(page);
 await expect(page.locator('#book-status')).toContainText('Opened');
 await page.locator('#theme-btn').click();
 await expect(page.locator('body')).not.toHaveClass(/\blight\b/);
 await page.locator('#font-inc').click();
 expect(await font(page)).toBe('18px');
 const toggle=page.locator('#toc-toggle');
 await expect(toggle).toHaveAttribute('aria-expanded','true');
 await toggle.click();
 await expect(toggle).toHaveAttribute('aria-expanded','false');
 await toggle.click();
 await expect(toggle).toHaveAttribute('aria-expanded','true');
 await page.locator('.suggestions > summary').click();
 await expect(page.locator('#sugg-list')).toContainText('Browser suggestions are unavailable');
 await expect(page.locator('#sugg-save')).toBeDisabled();
 await page.evaluate(async()=>{
  await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('service worker unavailable')),30000))]);
 });
 expect(errors).toEqual([]);
});

test('malformed suggestion data and invalid display values do not interrupt chapter reading or overwrite originals',async({page})=>{
 const raw='{"damaged chapter":42}';
 await page.addInitScript(raw=>{
  localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()}));
  localStorage.setItem('mat-suggestions-v2',raw);
  localStorage.setItem('mat-mode','invalid mode');
  localStorage.setItem('mat-fs','NaN');
 },raw);
 await page.goto('/book/'+hash,{waitUntil:'domcontentloaded'});
 await chapterLoaded(page);
 await expect(page.locator('#book-status')).toContainText('Opened');
 await expect(page.locator('body')).toHaveClass(/mode-codex/);
 expect(await font(page)).toBe('17px');
 await page.locator('.suggestions > summary').click();
 await expect(page.locator('#sugg-list')).toContainText('The original has not been changed');
 await expect(page.locator('#sugg-save')).toBeDisabled();
 await expect(page.locator('#sugg-copy')).toBeEnabled();
 expect(await page.evaluate(()=>localStorage.getItem('mat-suggestions-v2'))).toBe(raw);
 expect(await page.evaluate(()=>localStorage.getItem('mat-fs'))).toBe('NaN');
 await expect.poll(()=>page.evaluate(async id=>{
  const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
  return (await mod.getHistory()).some((entry:any)=>entry.chapterId===id);
 },chapter)).toBe(true);
});
