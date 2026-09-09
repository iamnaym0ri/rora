import { expect, test } from '@playwright/test';
import { mockAuthenticatedApi, mockUnauthenticatedApi } from './helpers';

for (const width of [375, 834, 1440]) {
  test(`restricted eligibility keeps review, public policies and logout available at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await mockAuthenticatedApi(page);
    await page.route('**/rora/main/me', route => route.fulfill({ json: { user: { id: 1001, name: 'Synthetic', birthdayRequired: true, eligibilityReviewRequired: true } } }));
    let loggedOut = false;
    await page.route('**/rora/main/logout', route => { loggedOut = true; return route.fulfill({ json: {} }); });
    await page.goto('/main/feed');
    await expect(page.getByRole('heading', { name: 'Let’s review your birthday' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save and continue' })).toHaveCount(0);
    await expect(page.locator('.main-shell-root')).toHaveCount(0);
    await page.getByRole('link', { name: 'Contact us about your birthday' }).click();
    await expect(page.getByRole('heading', { name: 'Privacy, account and birthday requests' })).toBeVisible();
    await expect(page.locator('.main-shell-root')).toHaveCount(0);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Let’s review your birthday' })).toBeVisible();
    await page.getByRole('link', { name: 'Privacy Policy', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Privacy Policy', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: 'Log out', exact: true }).click();
    await expect.poll(() => loggedOut).toBe(true);
  });
  test(`queued eligibility closure has reconsideration and no ordinary restore at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await mockAuthenticatedApi(page);
    await page.route('**/rora/main/legal/consent-status', route => route.fulfill({ json: { acceptedAll: true, pendingDeletion: { status: 'pending', forced: true, eligibilityClosure: true, purge_after: '2099-01-01T00:00:00Z' } } }));
    await page.goto('/main/feed');
    await expect(page.getByRole('heading', { name: 'Your account is restricted for closure' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Restore my account' })).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('The recovery deadline is');
    await page.getByRole('link', { name: 'request reconsideration' }).click();
    await expect(page.getByRole('heading', { name: 'Privacy, account and birthday requests' })).toBeVisible();
    await expect(page.locator('.main-shell-root')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
test('birthday notice is visible before collection and survives privacy navigation', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await mockUnauthenticatedApi(page);
  await page.goto('/register');
  await expect(page.getByText('Used privately for eligibility and signup retry checks.')).toBeVisible();
  await page.getByRole('link', { name: 'Privacy details' }).click();
  await expect(page.getByRole('heading', { name: 'Privacy Policy', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
