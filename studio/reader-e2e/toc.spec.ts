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
