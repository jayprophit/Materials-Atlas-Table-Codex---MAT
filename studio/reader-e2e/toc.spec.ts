import { test, expect } from '@playwright/test';

test('TOC record and group expansion survives navigation, bulk actions and reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem('mat-tour-seen', JSON.stringify({version: 1, ts: Date.now()}));
  });
  await page.goto('/book/#cover', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#count')).toContainText('119 records');
  const records = page.locator('#toc details.atlas-record');
  const first = records.nth(0), second = records.nth(1);
  await first.locator(':scope > summary').click();
  await expect(first).toHaveAttribute('open', '');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('mat-toc-open') || '{}')['rec-0000'])).toBe(true);
  await second.locator(':scope > summary').click();
  await expect(second).toHaveAttribute('open', '');
  await expect(first).not.toHaveAttribute('open', '');
  const subgroup = second.locator('details.atlas-sub').first();
  await subgroup.locator(':scope > summary').click();
  await expect(subgroup).toHaveAttribute('open', '');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#count')).toContainText('119 records');
  await expect(second).toHaveAttribute('open', '');
  await expect(subgroup).toHaveAttribute('open', '');
  await page.locator('.atlas-btn[data-action=expand]').click();
  await expect.poll(() => records.evaluateAll(all => all.every(el => (el as HTMLDetailsElement).open))).toBe(true);
  await expect.poll(() => page.locator('#toc details.atlas-sub').evaluateAll(all => all.every(el => (el as HTMLDetailsElement).open))).toBe(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#count')).toContainText('119 records');
  await expect.poll(() => records.evaluateAll(all => all.length > 1 && all.every(el => (el as HTMLDetailsElement).open))).toBe(true);
  await page.locator('.atlas-btn[data-action=collapse]').click();
  await expect.poll(() => records.evaluateAll(all => all.every(el => !(el as HTMLDetailsElement).open))).toBe(true);
  await page.locator('#guide-group > summary').click();
  await expect(page.locator('#guide-group')).toHaveAttribute('open', '');
  await page.locator('.atlas-btn[data-action=clear]').click();
  await expect(page.locator('#guide-group')).not.toHaveAttribute('open', '');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('mat-toc-open') || '{}'))).toEqual({});
  expect(errors).toEqual([]);
});

test('malformed persisted TOC preferences do not prevent reader startup', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('mat-tour-seen', JSON.stringify({version: 1, ts: Date.now()}));
    localStorage.setItem('mat-toc-open', '{invalid');
  });
  await page.goto('/book/#cover', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#count')).toContainText('119 records');
  await expect(page.locator('details.atlas-record').first()).not.toHaveAttribute('open', '');
});

test('native keyboard and pointer TOC changes persist across immediate reload even before queued toggle', async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('mat-tour-seen',JSON.stringify({version:1,ts:Date.now()}));
    // Deterministically model reload winning the race against the native
    // queued toggle event, without replacing summary's default behavior.
    (window as any).suppressedTocToggles=0;
    document.addEventListener('toggle',event=>{
      if(event.target instanceof HTMLDetailsElement && event.target.closest('#toc')) {
        (window as any).suppressedTocToggles++;
        event.stopImmediatePropagation();
      }
    },true);
  });
  await page.goto('/book/#cover',{waitUntil:'domcontentloaded'});
  await expect(page.locator('#count')).toContainText('119 records');
  const records=page.locator('#toc details.atlas-record');
  const first=records.nth(0), second=records.nth(1);
  const recordSummary=second.locator(':scope > summary');
  await recordSummary.focus();
  await page.keyboard.press('Enter');
  await expect(second).toHaveAttribute('open','');
  await expect(recordSummary).toBeFocused();
  const group=second.locator('details.atlas-sub').first();
  const groupSummary=group.locator(':scope > summary');
  await groupSummary.focus();
  await page.keyboard.press('Space');
  await expect(group).toHaveAttribute('open','');
  await expect(groupSummary).toBeFocused();
  // Prove that neither native event reached the storage listener. The
  // visible subgroup is open while its stored bit remains absent.
  await expect.poll(()=>page.evaluate(()=>(window as any).suppressedTocToggles)).toBeGreaterThanOrEqual(2);
  const groupKey='rec-0001-'+(await groupSummary.textContent());
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem('mat-toc-open')||'{}')[key],groupKey)).toBeUndefined();
  // Only the outgoing lifecycle snapshot can persist this keyboard
  // expansion before reload.
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(page.locator('#count')).toContainText('119 records');
  await expect(second).toHaveAttribute('open','');
  await expect(group).toHaveAttribute('open','');

  await groupSummary.focus();
  await page.keyboard.press('Enter');
  await expect(group).not.toHaveAttribute('open','');
  await expect(groupSummary).toBeFocused();
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(page.locator('#count')).toContainText('119 records');
  await expect(second).toHaveAttribute('open','');
  await expect(group).not.toHaveAttribute('open','');

  await first.locator(':scope > summary').click();
  await expect(first).toHaveAttribute('open','');
  await expect(second).not.toHaveAttribute('open','');
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(page.locator('#count')).toContainText('119 records');
  await expect(first).toHaveAttribute('open','');
  await expect(second).not.toHaveAttribute('open','');
});
