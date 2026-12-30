import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
test('cascading contents, responsive keyboard and themes',async({page})=>{
 await page.goto('/book/#cover',{waitUntil:"domcontentloaded"});await expect(page.locator('#count')).toContainText('119 records');
 await expect(page.getByRole('dialog')).toBeVisible();
 await expect(page.getByRole('button',{name:'Begin Tour →'})).toBeFocused();
 await page.keyboard.press('Shift+Tab');await expect(page.getByRole('button',{name:'Skip tour',exact:true})).toBeFocused();
 await page.getByRole('button',{name:'Skip tour',exact:true}).click();
 const menu=page.locator('#toc-toggle');await expect(menu).toHaveAttribute('aria-expanded','true');
 await menu.click();await expect(page.locator('#sidebar')).toHaveAttribute('inert','');
 await page.reload({waitUntil:"domcontentloaded"});await expect(menu).toHaveAttribute('aria-expanded','false');
 await menu.click();await expect(menu).toHaveAttribute('aria-expanded','true');
 const guide=page.locator('#toc summary').filter({hasText:'Guide, Reference & Book Information'});await expect(guide).toHaveCount(1);await guide.click();
 await expect(page.locator('#toc')).toContainText('Front matter');
 const sidebarScan=await new AxeBuilder({page}).include('#sidebar').withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();expect(sidebarScan.violations).toEqual([]);
 await page.locator('#theme-btn').click();await expect(page.locator('body')).not.toHaveClass(/light/);
 await page.setViewportSize({width:390,height:844});await menu.focus();
 if(await menu.getAttribute('aria-expanded')==='true')await page.keyboard.press('Escape');
 await page.keyboard.press('Enter');await expect(menu).toHaveAttribute('aria-expanded','true');
 await page.keyboard.press('Escape');await expect(menu).toBeFocused();await expect(menu).toHaveAttribute('aria-expanded','false');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
 expect(scan.violations).toEqual([]);
});
test('reviewed Neon optics and derived nuclear data are readable',async({page})=>{
 await page.goto('/book/#read/records%2F0010-Neon-Ne%2F0010-Neon-Ne-Optical-Reference.md',{waitUntil:"domcontentloaded"});
 await expect(page.locator('#page')).toContainText('632.81646');await expect(page.locator('#page')).toContainText('632.9908');
 await expect(page.locator('#source-link')).toHaveAttribute('href',/Optical-Reference/);
 await page.goto('/book/#read/records%2F0118-Oganesson-Og%2F0118-Oganesson-Og-Nuclear-Evaluation.md',{waitUntil:"domcontentloaded"});
 await expect(page.locator('#page')).toContainText('Derived decay metrics');
 await page.goto('/book/#read/docs%2F00-front-matter%2F03-How-to-Use-MAT.md',{waitUntil:"domcontentloaded"});
 await expect(page.locator('#page')).toContainText('How to Use MAT Codex');
});
for(const [label,width,height] of [['desktop',1280,900],['narrow',390,844]] as const)test(`periodic, Russell and overlay views fit ${label} screens`,async({page})=>{
 await page.setViewportSize({width,height});
 await page.addInitScript(()=>localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()})));
 await page.goto('/book/#cover',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#count')).toContainText('119 records');
 await page.locator('#periodic-cover').click();
 const dialog=page.locator('#periodic-dialog');await expect(dialog).toBeVisible();
 for(const [name,selector] of [['Standard (IUPAC)','#periodic-grid'],['Russell Octave','#russell-table'],['Combined Overlay','#overlay-table']] as const){
  await dialog.getByRole('tab',{name}).click();
  await expect(dialog.locator(selector)).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
 await page.keyboard.press('Escape');await expect(dialog).toBeHidden();
});
test('visual viewer supports keyboard close, zoom, fit, download and new-tab actions',async({page})=>{
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()})));
 await page.goto('/book/#cover',{waitUntil:'domcontentloaded'});
 await expect(page.locator('#count')).toContainText('119 records');
 await page.locator('#periodic-cover').click();
 const periodic=page.locator('#periodic-dialog');await expect(periodic).toBeVisible();
 const trigger=periodic.locator('.visual-open').first();await trigger.scrollIntoViewIfNeeded();await trigger.click();
 const dialog=page.locator('#visual-dialog');await expect(dialog).toBeVisible();
 await expect(dialog).toHaveAttribute('aria-labelledby','visual-title');
 await expect(page.locator('#visual-title')).toHaveText('Walter Russell reference');
 const image=page.locator('#visual-image');
 await expect(image).toHaveAttribute('alt',/.+/);
 await expect.poll(()=>image.evaluate(el=>el instanceof HTMLImageElement&&el.complete&&el.naturalWidth>0)).toBe(true);
 await expect(page.locator('#visual-download')).toHaveAttribute('href',/\.(svg|png|jpe?g|webp)$/);
 await expect(page.locator('#visual-new')).toHaveAttribute('target','_blank');
 const initial=await image.getAttribute('data-zoom');
 await page.locator('[data-visual-action="zoom-in"]').click();
 await expect(image).not.toHaveAttribute('data-zoom',initial!);
 await page.locator('[data-visual-action="fit"]').click();
 await expect(image).toHaveAttribute('data-zoom',/^\d+%$/);
 await page.keyboard.press('Escape');await expect(dialog).toBeHidden();
 if(await periodic.isVisible()){await trigger.click()}else{await page.locator('#periodic-cover').click();await periodic.locator('.visual-open').first().click()}
 await expect(dialog).toBeVisible();
 await page.locator('#visual-close').click();await expect(dialog).toBeHidden();
 if(await periodic.isVisible())await page.keyboard.press('Escape');
 await expect(periodic).toBeHidden();
 expect(errors).toEqual([]);
});
