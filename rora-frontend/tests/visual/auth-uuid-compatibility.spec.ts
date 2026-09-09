import { expect, test, type Page } from '@playwright/test';
import { mockAuthenticatedApi, mockUnauthenticatedApi } from './helpers';

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function disableUuidApi(page: Page, disableRandomValues = false) {
  await page.addInitScript(({ disableRandomValues }) => {
    Object.defineProperty(globalThis.crypto, 'randomUUID', { value: undefined, configurable: true });
    if (disableRandomValues) {
      Object.defineProperty(globalThis.crypto, 'getRandomValues', { value: undefined, configurable: true });
    }
  }, { disableRandomValues });
}

for (const disableRandomValues of [false, true]) {
  test(`auth routes render without ${disableRandomValues ? 'either crypto UUID source' : 'crypto.randomUUID'}`, async ({ page }) => {
    await disableUuidApi(page, disableRandomValues);
    await mockUnauthenticatedApi(page);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('/login');
    await expect(page.getByLabel('Email or Username')).toBeVisible();
    await page.goto('/register');
    await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
    await page.goto('/register/complete?token=synthetic-token&via=google');
    await expect(page.getByLabel('Birth month', { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });
}

for (const fallback of [false, true]) {
  test(`legal acceptance retains a valid ${fallback ? 'fallback' : 'native'} UUID across retries`, async ({ page }) => {
    if (fallback) await disableUuidApi(page);
    await mockAuthenticatedApi(page);
    await page.route('**/rora/main/legal/consent-status', route => route.fulfill({ json: { acceptedAll: false } }));
    const submissions: any[] = [];
    await page.route('**/rora/main/legal/accept', route => {
      submissions.push(route.request().postDataJSON());
      return route.fulfill({ status: 503, json: { message: 'Synthetic acceptance failure' } });
    });
    await page.goto('/main/feed');
    await page.getByRole('checkbox').check();
    for (let attempt = 1; attempt <= 2; attempt++) {
      await page.getByRole('button', { name: 'Accept and Continue' }).click();
      await expect.poll(() => submissions.length).toBe(attempt);
      await expect(page.getByText('Synthetic acceptance failure')).toBeVisible();
    }
    expect(submissions[0].shownLegal.idempotencyKey).toMatch(uuidV4);
    expect(submissions[1]).toEqual(submissions[0]);
    expect(submissions[0]).toMatchObject({ acceptedTerms: true, acceptedPrivacy: true });
    for (const kind of ['terms', 'privacy']) expect(submissions[0].shownLegal[kind].sha256).toMatch(/^[a-f0-9]{64}$/);
    await expect(page.getByRole('dialog', { name: 'Acceptance Required' })).toBeVisible();
    await expect(page.locator('.main-shell-root')).toHaveCount(0);
  });
}

test('missing secure randomness leaves acceptance gated without sending a malformed request', async ({ page }) => {
  await disableUuidApi(page, true);
  await mockAuthenticatedApi(page);
  await page.route('**/rora/main/legal/consent-status', route => route.fulfill({ json: { acceptedAll: false } }));
  let submissions = 0;
  await page.route('**/rora/main/legal/accept', route => {
    submissions++;
    return route.fulfill({ json: { acceptedAll: true } });
  });
  await page.goto('/main/feed');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Accept and Continue' }).click();
  await expect(page.getByText('Unable to record legal acceptance.')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Acceptance Required' })).toBeVisible();
  expect(submissions).toBe(0);
});

for (const oauth of [false, true]) {
  test(`${oauth ? 'OAuth' : 'email'} signup submits a fallback UUID and reuses it on retry`, async ({ page }) => {
    await disableUuidApi(page);
    await mockUnauthenticatedApi(page);
    const submissions: any[] = [];
    await page.route('**/rora/main/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith('/csrf')) return route.fulfill({ json: { token: 'synthetic-csrf' } });
      if (path.endsWith('/signup/mode')) return route.fulfill({ json: { mode: 'public' } });
      if (path.endsWith('/signup/eligibility')) return route.fulfill({ json: { eligible: true } });
      if (path.endsWith('/signup/start')) return route.fulfill({ json: { signupToken: 'synthetic-token' } });
      if (path.endsWith('/signup/verify-email')) return route.fulfill({ json: { verified: true } });
      if (path.endsWith('/complete-profile')) {
        submissions.push(route.request().postDataJSON());
        return route.fulfill({ status: 503, json: { message: 'Synthetic signup failure' } });
      }
      return route.fallback();
    });
    await page.goto(oauth ? '/register/complete?token=synthetic-token&via=google' : '/register');
    if (!oauth) {
      await page.getByLabel('Email', { exact: true }).fill('uuid-check@example.test');
      await page.getByLabel('Password', { exact: true }).fill('Synthetic!Password-92');
      await page.getByLabel('Confirm password', { exact: true }).fill('Synthetic!Password-92');
    }
    await page.getByLabel('Birth month', { exact: true }).selectOption('02');
    await page.getByLabel('Birth day', { exact: true }).selectOption('29');
    await page.getByLabel('Birth year', { exact: true }).selectOption('2000');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    if (!oauth) {
      await page.getByLabel('Verification Code', { exact: true }).fill('123456');
      await page.getByRole('button', { name: 'Verify', exact: true }).click();
    }
    await page.getByLabel('Username', { exact: true }).fill('uuid_check');
    await page.getByRole('checkbox').check();
    for (let attempt = 1; attempt <= 2; attempt++) {
      await page.getByRole('button', { name: 'Create account and join Rora' }).click();
      await expect.poll(() => submissions.length).toBe(attempt);
      await expect(page.getByText('Synthetic signup failure', { exact: true }).first()).toBeVisible();
    }
    expect(submissions[0].shownLegal.idempotencyKey).toMatch(uuidV4);
    expect(submissions[1].shownLegal).toEqual(submissions[0].shownLegal);
    for (const kind of ['terms', 'privacy']) expect(submissions[0].shownLegal[kind].sha256).toMatch(/^[a-f0-9]{64}$/);
  });
}
