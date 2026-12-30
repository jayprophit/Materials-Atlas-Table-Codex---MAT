import {test,expect,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';
const A='docs/00-front-matter/03-How-to-Use-MAT-Codex.md';
const B='records/0003-Lithium-Li/0003-Lithium-Li.md';
const hash=(id:string)=>'#read/'+encodeURIComponent(id);
async function chapter(page:Page,id:string){
 await expect(page.locator('#source-link')).toHaveAttribute('href','../'+id);
 await expect(page.locator('#page')).toHaveAttribute('aria-busy','false');
 await expect(page.locator('#add-note-btn')).toBeEnabled();
}
async function start(page:Page){
 await page.addInitScript(()=>localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()})));
 await page.goto('/book/'+hash(A),{waitUntil:'domcontentloaded'});
 await chapter(page,A);
}
test('actual reader creates private notes, renders full inert text, exports and removes after reload',async({page})=>{
 await start(page);
 const note='Synthetic <tag data-probe="literal">\nSecond note line.';
 await page.getByRole('button',{name:'Add note',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Add chapter note'});
 await expect(dialog).toBeVisible();
 const input=dialog.getByRole('textbox',{name:'Your private note'});
 await expect(input).toBeFocused();
 await input.fill('   ');
 await dialog.getByRole('button',{name:'Save note'}).click();
 await expect(page.locator('#note-status')).toContainText('Enter a note');
 await input.fill(note);
 await dialog.getByRole('button',{name:'Save note'}).click();
 await expect(dialog).toBeHidden();
 await expect(page.locator('#book-status')).toContainText('Note saved');
 await page.reload({waitUntil:'domcontentloaded'});await chapter(page,A);
 await page.locator('#my-reading > summary').click();
 const row=page.locator('.saved-note-entry');
 await expect(row).toHaveCount(1);
 await expect(row.locator('.note-text')).toHaveText(note);
 expect(await row.locator('.note-text').textContent()).toBe(note);
 await expect(row.locator('[data-probe]')).toHaveCount(0);
 await expect(row.locator('a')).toHaveAttribute('href',hash(A));
 const download=page.waitForEvent('download');await page.locator('#export-btn').click();
 const backup=JSON.parse(await readFile((await (await download).path())!,'utf8'));
 expect(backup.notes).toHaveLength(1);expect(backup.notes[0].chapterId).toBe(A);expect(backup.notes[0].text).toBe(note);
 await row.getByRole('button',{name:'Remove saved note'}).click();
 await expect(page.locator('#notes-list')).toContainText('No notes yet');
});
test('note storage failure retains draft, route change preserves chapter binding, cancel creates no note',async({page})=>{
 await start(page);
 await page.locator('#add-note-btn').click();
 await page.locator('#note-draft').fill('A chapter draft');
 await page.evaluate(async()=>{
  const {storage}=await import(new URL('./modules/storage.mjs',location.href).href);
  const original=storage.put;
  storage.put=async(name:string,value:any)=>{if(name==='notes'){storage.put=original;throw Error('synthetic failure');}return original(name,value);};
 });
 await page.locator('#save-note-btn').click();
 await expect(page.locator('#note-status')).toContainText('Could not save note');
 await expect(page.locator('#note-draft')).toHaveValue('A chapter draft');
 await page.evaluate(h=>location.hash=h,hash(B));await chapter(page,B);
 await expect(page.locator('#note-dialog')).toBeHidden();
 await page.locator('#add-note-btn').click();await expect(page.locator('#note-draft')).toHaveValue('');
 await page.locator('#note-draft').fill('B discarded draft');await page.keyboard.press('Escape');
 await expect(page.locator('#note-dialog')).toBeHidden();
 await page.evaluate(h=>location.hash=h,hash(A));await chapter(page,A);
 await page.locator('#add-note-btn').click();await expect(page.locator('#note-draft')).toHaveValue('A chapter draft');
 await page.locator('#save-note-btn').click();await expect(page.locator('#note-dialog')).toBeHidden();
 const rows=await page.evaluate(async()=>{const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);return mod.getNotes();});
 expect(rows).toHaveLength(1);expect(rows[0].chapterId).toBe(A);expect(rows[0].text).toBe('A chapter draft');
});

test('actual saved-note edit retains identity and timestamps, rejects stale or deleted note without losing draft',async({page})=>{
 await start(page);
 await page.locator('#add-note-btn').click();await page.locator('#note-draft').fill('Original synthetic note');
 await page.locator('#save-note-btn').click();await expect(page.locator('#note-dialog')).toBeHidden();
 await page.locator('#my-reading > summary').click();
 const row=page.locator('.saved-note-entry');await expect(row).toHaveCount(1);
 const original=await page.evaluate(async()=>{const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);return (await mod.getNotes())[0];});
 await row.getByRole('button',{name:'Edit saved note'}).click();
 const editor=page.getByRole('dialog',{name:'Edit saved note'});
 const draft=editor.getByRole('textbox',{name:'Your private note'});
 await expect(draft).toHaveValue(original.text);
 await draft.fill('Edited <tag data-probe="inert"> note');
 await editor.getByRole('button',{name:'Save changes'}).click();await expect(editor).toBeHidden();
 await expect(row).toContainText('Edited <tag data-probe="inert"> note');await expect(row.locator('[data-probe]')).toHaveCount(0);
 const updated=await page.evaluate(async()=>{const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);return (await mod.getNotes())[0];});
 expect(updated.id).toBe(original.id);expect(updated.chapterId).toBe(original.chapterId);
 expect(updated.createdAt).toBe(original.createdAt);expect(updated.text).toBe('Edited <tag data-probe="inert"> note');
 // A concurrent writer wins; the stale editor retains its local draft but may not overwrite.
 await row.getByRole('button',{name:'Edit saved note'}).click();await draft.fill('Stale draft');
 await page.evaluate(async id=>{const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);await mod.updateNote(id,'Another reader update');},original.id);
 await editor.getByRole('button',{name:'Save changes'}).click();await expect(page.locator('#edit-note-status')).toContainText('changed in another reader');
 await expect(draft).toHaveValue('Stale draft');
 await editor.getByRole('button',{name:'Cancel'}).click();await expect(row).toContainText('Another reader update');
 // Concurrent removal is final: the stale editor cannot resurrect the deleted note.
 await row.getByRole('button',{name:'Edit saved note'}).click();await draft.fill('Deleted note draft');
 await page.evaluate(async id=>{const mod=await import(new URL('./modules/reading-memory.mjs',location.href).href);await mod.deleteNote(id);},original.id);
 await editor.getByRole('button',{name:'Save changes'}).click();await expect(page.locator('#edit-note-status')).toContainText('removed in another reader');
 await expect(draft).toHaveValue('Deleted note draft');
 await editor.getByRole('button',{name:'Cancel'}).click();await expect(row).toHaveCount(0);
});
