// Release 2.2.16 screenshots (built site, API stubbed), desktop and phone width: the closable sign-in banner (and that
// it stays closed after a reload), Create account without the 2.2.15 landing, and profile setup with and without the
// birthday selector (the server's answer stubbed), and the under-age refusal in place.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/home/iamnaym0ri/rora-release-2216/wt/rora-frontend/package.json')('@playwright/test');
const out = process.argv[2];
const base = 'http://localhost:4318';
const TOKEN = '0b7a3c8e-6f1d-4c2a-9e5b-1d2c3b4a5f60';
const browser = await chromium.launch();
const generic = { mode: 'open', available: true, providers: { google: { available: true }, discord: { available: true }, apple: { available: true } } };
async function open(viewport, { pending = { birthdayNeeded: true }, pendingStatus = 200 } = {}) {
  const page = await browser.newPage({ viewport });
  await page.route('**/rora/**', (route) => {
    if (route.request().url().includes('/auth/oauth/pending-signup')) return route.fulfill({ status: pendingStatus, contentType: 'application/json', body: JSON.stringify(pending) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(generic) });
  });
  return page;
}
const report = [];
for (const [name, viewport] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  let page = await open(viewport);
  await page.goto(`${base}/login?error=oauth_state_mismatch`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  const text = await page.locator('.auth-entry-alert').first().innerText().catch(() => '(none)');
  await page.screenshot({ path: `${out}/login-banner-${name}.png` });
  await page.locator('.auth-entry-alert-dismiss').first().click();
  await page.waitForTimeout(200);
  const afterClose = await page.locator('.auth-entry-alert').count();
  await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(400);
  const afterReload = await page.locator('.auth-entry-alert').count();
  report.push({ name, login: { text: text.replace(/\s+/g, ' '), afterClose, afterReload, url: new URL(page.url()).pathname + new URL(page.url()).search } });
  await page.close();

  page = await open(viewport);
  await page.goto(`${base}/register?via=google&reason=oauth_not_linked`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/register-${name}.png` });
  report.push({ name, register: { url: new URL(page.url()).pathname + new URL(page.url()).search, alerts: await page.locator('.auth-entry-alert').count(), providerButtons: await page.locator('.auth-entry-oauth-btn').count() } });
  await page.close();

  for (const [label, opts] of [['no-birthday', { pending: { birthdayNeeded: false } }], ['birthday', { pending: { birthdayNeeded: true } }],
    ['under-age', { pendingStatus: 403, pending: { code: 'eligibility_review_required', message: 'We cannot continue this registration. Contact rora-contact@rorasocial.com if the birthday was entered incorrectly.' } }]]) {
    page = await open(viewport, opts);
    await page.goto(`${base}/register/complete?token=${TOKEN}&via=google`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/profile-setup-${label}-${name}.png` });
    report.push({ name, profileSetup: label, heading: await page.locator('h1').first().innerText(), birthdaySelector: await page.locator('[id^="oauth-birthday"]').count() > 0,
      username: await page.locator('#oauth-complete-username').count() > 0, editBirthday: await page.getByText('Edit birthday').count() > 0,
      fieldError: (await page.locator('.auth-entry-field-error, [role="alert"]').allInnerTexts()).join(' | ').slice(0, 160), url: new URL(page.url()).pathname + new URL(page.url()).search });
    await page.close();
  }
}
await browser.close();
console.log(JSON.stringify(report, null, 1));
