import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const STORAGE_KEY='mat-studio-project-v1';
const RECOVERY_PREFIX=STORAGE_KEY+'-recovery-';
const HYDROGEN='records/0001-Hydrogen-H/0001-Hydrogen-H.md';
const LITHIUM='records/0003-Lithium-Li/0003-Lithium-Li.md';
const working='A new local manuscript draft — preserve exactly.';
const project=(drafts:Record<string,{body:string;baseHash:string;updated:string}>,bookmarks:string[]=[])=>({
 version:1,drafts,theme:'parchment',fontSize:17,bookmarks,locale:'en'
});
const payload=(name:string,body:unknown)=>({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify(body))});

test('unreadable Studio project stays unchanged until explicit recovery preserves original and current draft',async({page})=>{
 const original='{"version":1,"drafts":{"records/partially-recovered.md":';
 await page.addInitScript(({key,raw})=>{
  if(!sessionStorage.getItem('mat-recovery-seeded')){
   localStorage.setItem(key,raw);sessionStorage.setItem('mat-recovery-seeded','true');
  }
 },{key:STORAGE_KEY,raw:original});
 await page.goto('/');
 await expect(page.locator('.notice[aria-label="Project recovery"]')).toContainText('original saved data is unchanged');
 expect(await page.evaluate(key=>localStorage.getItem(key),STORAGE_KEY)).toBe(original);
 await page.getByRole('button',{name:'01Write',exact:true}).click();
 const editor=page.locator('#manuscript');
 await expect(editor).toBeVisible();
 await editor.fill(working);
 await expect(editor).toHaveValue(working);
 expect(await page.evaluate(key=>localStorage.getItem(key),STORAGE_KEY)).toBe(original);
 const originalDownload=page.waitForEvent('download');
 await page.getByRole('button',{name:'Download original saved project'}).click();
 const file=await originalDownload;
 expect(file.suggestedFilename()).toBe('MAT-original-saved-project.json');
 expect(await readFile((await file.path())!,'utf8')).toBe(original);
 const workingDownload=page.waitForEvent('download');
 await page.getByRole('button',{name:'Download project',exact:true}).click();
 const savedWorking=JSON.parse(await readFile((await (await workingDownload).path())!,'utf8'));
 expect(savedWorking.drafts[HYDROGEN].body).toBe(working);

 page.once('dialog',dialog=>dialog.accept());
 await page.getByRole('button',{name:'Preserve original and resume local saving'}).click();
 await expect(page.locator('.notice[aria-label="Project recovery"]')).toHaveCount(0);
 await expect(page.locator('.notice[role=status]')).toContainText('Local saving resumed');
 const recovered=await page.evaluate(({key,prefix})=>({
  current:JSON.parse(localStorage.getItem(key)!),
  backups:Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>localStorage.getItem(k))
 }),{key:STORAGE_KEY,prefix:RECOVERY_PREFIX});
 expect(recovered.backups).toEqual([original]);
 expect(recovered.current.drafts[HYDROGEN].body).toBe(working);
 await page.reload();
 await page.getByRole('button',{name:'01Write',exact:true}).click();
 await expect(editor).toHaveValue(working);
});

test('file import checks latest unsaved manuscript and rejects conflicting canonical lineage',async({page})=>{
 await page.addInitScript(()=>{
  const original=File.prototype.text;
  File.prototype.text=function(){
   if(this.name!=='delayed-project.json')return original.call(this);
   return new Promise(resolve=>{
    (window as any).releaseProjectFile=async()=>resolve(await original.call(this));
   });
  };
 });
 await page.goto('/');
 await page.getByRole('button',{name:'01Write',exact:true}).click();
 const editor=page.locator('#manuscript'),input=page.locator('input[type=file]');
 await expect(editor).toBeVisible();
 await input.setInputFiles(payload('delayed-project.json',project({
  [HYDROGEN]:{body:'Older imported manuscript',baseHash:'old-base',updated:'old'}
 })));
 await page.waitForFunction(()=>typeof (window as any).releaseProjectFile==='function');
 await editor.fill(working);
 await expect(editor).toHaveValue(working);
 const latest=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).drafts,STORAGE_KEY);
 await page.evaluate(()=> (window as any).releaseProjectFile());
 await expect(page.locator('.notice[role=status]')).toContainText('Import conflicts with 1 existing drafts');
 await expect(editor).toHaveValue(working);
 expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).drafts,STORAGE_KEY)).toEqual(latest);

 await input.setInputFiles(payload('lineage-project.json',project({
  [HYDROGEN]:{body:working,baseHash:'incompatible-base',updated:'new'}
 })));
 await expect(input).toHaveValue('');
 await expect(page.locator('.notice[role=status]')).toContainText('Import conflicts with 1 existing drafts');
 expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).drafts,STORAGE_KEY)).toEqual(latest);

 await page.getByRole('button',{name:'Bookmark',exact:true}).click();
 await input.setInputFiles(payload('compatible-project.json',project({
  [LITHIUM]:{body:'Separate new draft',baseHash:'independent-base',updated:'new'}
 },[LITHIUM])));
 await expect(page.locator('.notice[role=status]')).toContainText('Project imported.');
 const merged=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),STORAGE_KEY);
 expect(merged.drafts[HYDROGEN]).toEqual(latest[HYDROGEN]);
 expect(merged.drafts[LITHIUM].body).toBe('Separate new draft');
 expect(merged.bookmarks).toEqual([HYDROGEN,LITHIUM]);
 await expect(editor).toHaveValue(working);
});

test('offline catalogue failure does not block downloading an unreadable saved project',async({page})=>{
 const original='unreadable saved data — keep unchanged';
 await page.addInitScript(({key,raw})=>localStorage.setItem(key,raw),{key:STORAGE_KEY,raw:original});
 await page.route('**/publication-elements.json',r=>r.fulfill({status:503,body:'offline'}));
 await page.goto('/');
 await expect(page.getByRole('heading',{name:'MAT Studio could not load'})).toBeVisible();
 await expect(page.locator('.notice[aria-label="Project recovery"]')).toContainText('original saved data is unchanged');
 expect(await page.evaluate(key=>localStorage.getItem(key),STORAGE_KEY)).toBe(original);
 const promise=page.waitForEvent('download');
 await page.getByRole('button',{name:'Download original saved project'}).click();
 expect(await readFile((await (await promise).path())!,'utf8')).toBe(original);
});
