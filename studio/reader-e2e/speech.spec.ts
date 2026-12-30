import {test,expect,type Page} from '@playwright/test';
const A='docs/00-front-matter/03-How-to-Use-MAT-Codex.md';
const B='records/0003-Lithium-Li/0003-Lithium-Li.md';
const hash=(id:string)=>'#read/'+encodeURIComponent(id);
async function start(page:Page){
 await page.addInitScript(()=>{
  localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()}));
  const w=window as any;
  w.spoken=[];w.cancellations=0;
  Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class {text:string;constructor(text:string){this.text=text;}}});
  Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
   getVoices:()=>[{voiceURI:'local-en',name:'Local English',lang:'en-GB',default:true}],
   speak:(u:any)=>{w.spoken.push(u);u.onstart?.();},
   cancel:()=>{w.cancellations++;},
  }});
 });
 await page.goto('/book/'+hash(A));
 await expect(page.locator('#source-link')).toHaveAttribute('href','../'+A);
 await expect(page.locator('#page')).toHaveAttribute('aria-busy','false');
 await expect(page.locator('#speak-btn')).toBeEnabled();
 await page.locator('#studio > summary').click();
 await page.evaluate(()=>{document.querySelector('#page')!.innerHTML='<p>First synthetic phrase. Second synthetic phrase. Third synthetic phrase.</p>';});
}
async function event(page:Page,index:number,name:'onend'|'onerror'|'onstart'){
 await page.evaluate(({index,name})=>(window as any).spoken[index][name]?.(),{index,name});
}
async function count(page:Page,n:number){expect(await page.evaluate(()=> (window as any).spoken.length)).toBe(n);}
test('stopped and superseded read-aloud callbacks cannot restart the old chapter queue',async({page})=>{
 await start(page);
 await page.locator('#speak-btn').click();await count(page,1);
 await page.locator('#stop-btn').click();await event(page,0,'onend');await event(page,0,'onerror');
 await count(page,1);await expect(page.locator('#speech-status')).toHaveText('Stopped.');
 await page.locator('#speak-btn').click();await count(page,2);
 await page.locator('#speak-btn').click();await count(page,3);
 await event(page,1,'onend');await event(page,1,'onerror');await count(page,3);
 await expect(page.locator('#speech-status')).toContainText('Reading aloud');
 // A current utterance can still advance normally.
 await event(page,2,'onend');await count(page,4);
 await page.evaluate(h=>location.hash=h,hash(B));
 await expect(page.locator('#source-link')).toHaveAttribute('href','../'+B);
 await expect(page.locator('#page')).toHaveAttribute('aria-busy','false');
 await event(page,3,'onend');await event(page,3,'onerror');await count(page,4);
 await expect(page.locator('#speech-status')).toHaveText('');
 await page.evaluate(()=>location.hash='#cover');
 await expect(page.locator('#speak-btn')).toBeDisabled();
});
test('selection speech and chapter speech replace each other and share cancellation',async({page})=>{
 await start(page);
 await page.locator('#voice').selectOption('local-en');
 await page.locator('#speak-btn').click();await count(page,1);
 await page.evaluate(()=>{
  const r=document.createRange();r.selectNodeContents(document.querySelector('#page p')!);
  const sel=getSelection()!;sel.removeAllRanges();sel.addRange(r);
  document.dispatchEvent(new Event('selectionchange'));
 });
 await expect(page.locator('#read-sel-btn')).toBeVisible();
 // Keyboard activation preserves the selection in the actual reader.
 await page.locator('#read-sel-btn').focus();await page.keyboard.press('Enter');
 await count(page,2);
 expect(await page.evaluate(()=> (window as any).spoken[1].voice.voiceURI)).toBe('local-en');
 await expect(page.locator('#read-sel-status')).toHaveText('Reading selection…');
 await event(page,0,'onend');await count(page,2);
 await page.locator('#speak-btn').click();await count(page,3);
 await event(page,1,'onstart');await event(page,1,'onerror');await event(page,1,'onend');
 await expect(page.locator('#read-sel-status')).toHaveText('');
 await expect(page.locator('#speech-status')).toContainText('Reading aloud');
 await page.locator('#stop-btn').click();await event(page,2,'onend');await count(page,3);
});
