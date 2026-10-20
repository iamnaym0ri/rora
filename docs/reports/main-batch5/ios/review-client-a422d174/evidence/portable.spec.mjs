import { test, expect } from '../client-a422d174/rora-frontend/node_modules/@playwright/test/index.mjs';

test.beforeEach(async ({ page }) => {
  // No production traffic. Retry/online use only a fulfilled fixture health read.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/health')) return route.fulfill({ json: { status: 'ok' } });
    if (url.origin === 'http://127.0.0.1:4194') return route.continue();
    return route.abort();
  });
  await page.goto('/tests/fixtures/service-notice.html');
  await expect(page.locator('#background')).toBeVisible();
});
const show = async (page, kind = 'uncertain') => {
  await page.getByRole('button', { name: `Fixture ${kind}`, exact: true }).click();
  await expect(page.locator('.rora-service-layer')).toHaveClass(/is-visible/);
};
const gone = async page => {
  await expect(page.locator('.rora-service-layer, .rora-service-resume')).toHaveCount(0);
  await expect(page.locator('[inert]')).toHaveCount(0);
  expect(await page.evaluate(() => [document.body.style.overflow, document.documentElement.style.overflow, document.body.style.touchAction])).toEqual(['', '', '']);
};

for (const [kind, title, icon] of [
  ['uncertain', 'Can’t reach Rora', '.lucide-wifi'],
  ['offline', 'You’re offline', '.lucide-wifi-off'],
  ['service', 'Rora is temporarily unavailable', '[data-service-icon="x-eyes"]'],
]) {
  test(`${kind}: black, white, pink only; labels, sizes, focus and complete close`, async ({ page }) => {
    await show(page, kind);
    const dialog = page.getByRole('dialog', { name: title, exact: true });
    await expect(dialog).toHaveCSS('background-color', 'rgb(0, 0, 0)');
    await expect(dialog).toHaveCSS('border-top-color', 'rgb(255, 255, 255)');
    await expect(dialog).toHaveCSS('border-top-width', '1px');
    await expect(dialog.locator('.rora-service-icon > svg')).toHaveCount(1);
    await expect(dialog.locator(icon)).toHaveCSS('color', 'rgb(216, 58, 123)');
    await expect(dialog.locator(icon)).toHaveCSS('width', '52px');
    await expect(dialog.locator('.lucide-triangle-alert, .rora-service-warning')).toHaveCount(0);
    expect(await dialog.getAttribute('aria-describedby')).toBeTruthy();
    const retry = dialog.getByRole('button', { name: 'Try again' });
    const close = dialog.getByRole('button', { name: 'Close', exact: true });
    await expect(retry).toBeFocused();
    // A native Tab move establishes keyboard modality in WebKit; the trap's
    // programmatic wrap alone need not match :focus-visible there.
    await page.keyboard.press(process.platform === 'darwin' && test.info().project.name === 'webkit' ? 'Alt+Tab' : 'Tab');
    await expect(close).toBeFocused();
    await expect(close).toHaveCSS('outline-color', 'rgb(216, 58, 123)');
    await page.keyboard.press(process.platform === 'darwin' && test.info().project.name === 'webkit' ? 'Alt+Tab' : 'Tab');
    await expect(retry).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(close).toBeFocused();
    for (const button of [retry, close]) {
      await expect(button).toHaveCSS('background-color', 'rgb(0, 0, 0)');
      await expect(button).toHaveCSS('color', 'rgb(255, 255, 255)');
      await expect(button).toHaveCSS('border-top-color', 'rgb(255, 255, 255)');
    }
    await close.click();
    await gone(page);
    await expect(page.getByRole('button', { name: `Fixture ${kind}`, exact: true })).toBeFocused();
    const state = await page.evaluate(() => window.noticeTest.state());
    expect(state.dismissed).toBe(true);
    expect(state.failures).toHaveLength(1); // Close does not settle the request.
  });
}
for (const method of ['Escape', 'outside']) {
  test(`${method}: dismisses with no resume box or trap`, async ({ page }) => {
    await show(page);
    if (method === 'Escape') await page.keyboard.press('Escape');
    else await page.locator('.rora-service-layer').click({ position: { x: 4, y: 4 } });
    await gone(page);
    await expect(page.getByRole('button', { name: 'Fixture uncertain', exact: true })).toBeFocused();
    await page.evaluate(() => window.noticeTest.show('uncertain', { recover: false }));
    await expect.poll(() => page.evaluate(() => window.noticeTest.state().dismissed)).toBe(true);
    await gone(page);
  });
}
test('successor sheet interrupts; dismissal persists after sheet closes and repeat failure', async ({ page }) => {
  await show(page);
  await page.evaluate(() => window.noticeTest.interrupt());
  await expect(page.locator('.rora-service-layer, .rora-service-resume')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Fixture field' })).toBeFocused();
  await page.getByRole('button', { name: 'Close fixture sheet' }).click();
  await gone(page);
  await page.evaluate(() => window.noticeTest.show('uncertain', { recover: false }));
  await gone(page);
  expect(await page.evaluate(() => window.noticeTest.state().dismissed)).toBe(true);
});
test('keyboard interruption dismisses until recovery or page change', async ({ page }) => {
  await show(page);
  await page.evaluate(() => { window.__roraKeyboardCover = 300; window.dispatchEvent(new Event('resize')); });
  await gone(page);
  await page.evaluate(() => { window.__roraKeyboardCover = 0; window.dispatchEvent(new Event('resize')); });
  await gone(page);
  await show(page); // fixture success then new failure starts a new incident
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await gone(page);
  await page.evaluate(() => window.noticeTest.navigate('/next'));
  await expect.poll(() => page.evaluate(() => window.noticeTest.state().failures.length)).toBe(0);
  await show(page);
});
test('online quietly checks a dismissed incident; Try again remains a safe health read', async ({ page }) => {
  let checks = 0;
  page.on('request', request => { if (new URL(request.url()).pathname.endsWith('/health')) { expect(request.method()).toBe('GET'); checks++; } });
  await show(page);
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await gone(page);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => checks).toBe(1);
  await expect.poll(() => page.evaluate(() => window.noticeTest.state().failures.length)).toBe(0);
  await gone(page);
  await show(page, 'service');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect.poll(() => checks).toBe(2);
  await gone(page);
});
