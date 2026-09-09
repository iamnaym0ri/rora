import { expect, test } from '@playwright/test';
import { mockAuthenticatedApi } from './helpers';

test.beforeEach(async ({ page }) => {
  await mockAuthenticatedApi(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    // Catch even a single render that disappears before a locator assertion.
    (window as any).acceptanceScreenSeen = false;
    new MutationObserver(() => {
      if (document.querySelector('#legal-gate-title')?.textContent === 'Acceptance Required') {
        (window as any).acceptanceScreenSeen = true;
      }
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
});

for (const viewport of [{ width: 390, height: 844 }, { width: 834, height: 1194 }, { width: 1440, height: 900 }]) {
  test(`accepted user never sees acceptance during reload at ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    let releaseStatus: (() => void) | undefined;
    await page.route('**/rora/main/legal/consent-status', async route => {
      await new Promise<void>(resolve => { releaseStatus = resolve; });
      await route.fulfill({ json: { acceptedAll: true } });
    });
    await page.goto('/main/messages?from=refresh');
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) {
        releaseStatus = undefined;
        await page.reload();
      }
      await expect.poll(() => Boolean(releaseStatus)).toBe(true);
      await expect(page.getByRole('status', { name: 'Loading Rora' })).toBeVisible();
      await expect(page.locator('.main-shell-root')).toHaveCount(0);
      await expect(page.getByRole('checkbox')).toHaveCount(0);
      releaseStatus!();
      await expect(page.locator('.main-shell-root')).toBeVisible();
      await expect(page).toHaveURL(/\/main\/messages\?from=refresh$/);
      expect(await page.evaluate(() => (window as any).acceptanceScreenSeen)).toBe(false);
    }
  });
}

test('a failed status check offers retry without presenting agreement or opening protected routes', async ({ page }) => {
  let failed = true;
  await page.route('**/rora/main/legal/consent-status', route => route.fulfill({
    status: failed ? 503 : 200,
    json: failed ? { message: 'Please try again.' } : { acceptedAll: true },
  }));
  await page.goto('/main/feed');
  await expect(page.getByRole('heading', { name: 'Unable to check account status' })).toBeVisible();
  await expect(page.locator('.main-shell-root')).toHaveCount(0);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Accept and Continue' })).toHaveCount(0);
  failed = false;
  await page.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.locator('.main-shell-root')).toBeVisible();
  expect(await page.evaluate(() => (window as any).acceptanceScreenSeen)).toBe(false);
});

test('a newly required policy shows agreement once and stays dismissed after acceptance and reload', async ({ page }) => {
  let accepted = false;
  let acceptanceRequests = 0;
  await page.route('**/rora/main/legal/consent-status', route => route.fulfill({ json: { acceptedAll: accepted } }));
  await page.route('**/rora/main/legal/accept', route => {
    accepted = true;
    acceptanceRequests++;
    return route.fulfill({ json: { acceptedAll: true } });
  });
  await page.goto('/main/verses');
  await expect(page.getByRole('heading', { name: 'Acceptance Required' })).toBeVisible();
  await expect(page.locator('.main-shell-root')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Accept and Continue' })).toBeDisabled();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Accept and Continue' }).click();
  await expect(page.locator('.main-shell-root')).toBeVisible();
  await page.reload();
  await expect(page.locator('.main-shell-root')).toBeVisible();
  expect(await page.evaluate(() => (window as any).acceptanceScreenSeen)).toBe(false);
  expect(acceptanceRequests).toBe(1);
});
