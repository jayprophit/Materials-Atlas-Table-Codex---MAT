import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const chapter='docs/00-front-matter/03-How-to-Use-MAT-Codex.md';
const chapterHash='#read/'+encodeURIComponent(chapter);
test('saved chapter excerpt, history and search survive actual export, import and removal',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()})));
  await page.goto('/book/'+chapterHash,{waitUntil:'domcontentloaded'});
  await expect(page.locator('#page')).toHaveAttribute('aria-busy','false');
  await expect(page.locator('#source-link')).toHaveAttribute('href','../'+chapter);
  const para=page.locator('#page p').filter({hasText:/./}).first();
  await expect(para).toBeVisible();
  // Real DOM Selection, then actual reader button activation. No scientific
  // content is injected or altered by the annotation.
  const quote=await para.evaluate(el=>{
    const range=document.createRange();range.selectNodeContents(el);
    const selection=window.getSelection()!;selection.removeAllRanges();selection.addRange(range);
    return selection.toString().trim();
  });
  expect(quote.length).toBeGreaterThan(2);
  await page.locator('#highlight-btn').click();
  await expect(page.locator('#book-status')).toContainText('Highlight saved');
  await page.locator('#my-reading > summary').click();
  const saved=page.locator('.highlight-entry');
  await expect(saved).toHaveCount(1);
  await expect(saved.locator('.highlight-text')).toHaveText(quote);
  await expect(saved.locator('a')).toHaveAttribute('href',new RegExp('^'+chapterHash.replace(/[.*+?^$()|[\]\\]/g,'\\$&')));

  // A selection outside the chapter is not attributed to that chapter.
  await page.locator('#count').evaluate(el=>{
    const range=document.createRange();range.selectNodeContents(el);
    const sel=window.getSelection()!;sel.removeAllRanges();sel.addRange(range);
  });
  await page.locator('#highlight-btn').click();
  await expect(page.locator('#book-status')).toContainText('Select text inside the open chapter');
  await expect(saved).toHaveCount(1);

  const query='Reader backup integrity search';
  await page.locator('#search').fill(query);
  await expect.poll(()=>page.evaluate(async q=>{
    const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
    return (await mod.getSearchHistory()).some((x:any)=>x.query===q);
  },query)).toBe(true);
  const download=page.waitForEvent('download');
  await page.locator('#export-btn').click();
  const file=await download;
  expect(file.suggestedFilename()).toMatch(/^mat-reader-backup-/);
  const backup=JSON.parse(await readFile((await file.path())!,'utf8'));
  expect(backup.version).toBe(1);
  expect(backup.highlights).toHaveLength(1);
  expect(backup.highlights[0].text).toBe(quote);
  expect(backup.highlights[0].chapterId).toBe(chapter);
  expect(backup.history.some((x:any)=>x.chapterId===chapter)).toBe(true);
  expect(backup.searchHistory.some((x:any)=>x.query===query)).toBe(true);
  expect(backup.translations).toBeUndefined();

  // Clear only synthetic test stores and restore via the actual file input.
  await page.evaluate(async ()=>{
    const {storage}=await import(new URL('./modules/storage.mjs',location.href).href);
    for(const name of ['highlights','history','searchHistory'])await storage.clear(name);
  });
  const injected={...backup.highlights[0],id:'quoted" probe="literal',text:'Literal <tag data-probe="x"> text'};
  backup.highlights.push(injected);
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#import-file').setInputFiles({name:'reader-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
  await expect(saved).toHaveCount(2);
  const literal=saved.filter({hasText:'Literal <tag data-probe="x"> text'});
  await expect(literal.locator('.highlight-text')).toHaveText(injected.text);
  await expect(literal.locator('[data-probe]')).toHaveCount(0);
  const restored=await page.evaluate(async ()=>{
    const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);
    return {highlights:await mod.getHighlights(),history:await mod.getHistory(),search:await mod.getSearchHistory()};
  });
  expect(restored.history.some((x:any)=>x.chapterId===chapter)).toBe(true);
  expect(restored.search.some((x:any)=>x.query===query)).toBe(true);
  expect(restored.highlights.some((x:any)=>x.text===quote)).toBe(true);
  await literal.getByRole('button',{name:'Remove saved highlight'}).click();
  await expect(saved).toHaveCount(1);
  await saved.getByRole('button',{name:'Remove saved highlight'}).click();
  await expect(page.locator('#highlights-list')).toContainText('No saved highlights yet');
});

test('single reader writes and removals report transaction commit, not a successful request before abort',async({page})=>{
  await page.goto('/book/#cover',{waitUntil:'domcontentloaded'});
  await expect(page.locator('#count')).toContainText('119 records');
  const result=await page.evaluate(async()=>{
    const {storage}=await import(new URL('./modules/storage.mjs',location.href).href);
    const record={id:'test-transaction',chapterId:'README.md',text:'Synthetic',range:null,color:'#f0d887',createdAt:new Date().toISOString()};
    const originalPut=IDBObjectStore.prototype.put, originalDelete=IDBObjectStore.prototype.delete;
    let putRejected=false,deleteRejected=false;
    try {
      IDBObjectStore.prototype.put=function(value:any,key?:IDBValidKey){
        const req=key===undefined?originalPut.call(this,value):originalPut.call(this,value,key);
        if(value.id===record.id)req.addEventListener('success',()=>this.transaction.abort(),{once:true});
        return req;
      };
      try {await storage.put('highlights',record);}catch{putRejected=true;}
    } finally {IDBObjectStore.prototype.put=originalPut;}
    const absent=(await storage.get('highlights',record.id))===undefined;
    await storage.put('highlights',record);
    try {
      IDBObjectStore.prototype.delete=function(key:IDBValidKey|IDBKeyRange){
        const req=originalDelete.call(this,key);
        if(key===record.id)req.addEventListener('success',()=>this.transaction.abort(),{once:true});
        return req;
      };
      try {await storage.del('highlights',record.id);}catch{deleteRejected=true;}
    } finally {IDBObjectStore.prototype.delete=originalDelete;}
    const retained=(await storage.get('highlights',record.id))?.text===record.text;
    return {putRejected,absent,deleteRejected,retained};
  });
  expect(result).toEqual({putRejected:true,absent:true,deleteRejected:true,retained:true});
});
