async page => {
  const origin = 'http://127.0.0.1:4266'; let checks = 0, external = 0; const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const check = (value, label) => { if (!value) throw Error(label); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  await page.goto(`${origin}/tests/fixtures/platform-sweep-release223.html`);
  await page.setViewportSize({ width: 390, height: 844 });
  const snapshot = () => page.locator('body').ariaSnapshot();
  await snapshot(); await page.getByRole('textbox', { name: 'Caption', exact: true }).fill('[sweep-test] release223 shape');
  const bytes = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 16; const ctx = c.getContext('2d'); ctx.fillStyle = '#b78cff'; ctx.fillRect(0, 0, 16, 16); ctx.fillStyle = '#6bffc4'; ctx.fillRect(3, 3, 10, 10); return c.toDataURL('image/png').split(',')[1]; });
  await snapshot(); await page.locator('input[type=file]').setInputFiles({ name: 'shape.png', mimeType: 'image/png', buffer: Buffer.from(bytes, 'base64') });
  await page.waitForFunction(() => window.fixtureCalls.some(path => /uploads\/.*\/0$/.test(path)));
  const before = await page.evaluate(() => window.fixtureCalls.filter(path => /uploads\/.*\/0$/.test(path)).length);
  await snapshot(); await page.getByRole('button', { name: 'Post', exact: true }).click();
  await page.locator('.av-phone-feed').waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll('.av-phone-feed img')].some(img => img.src.startsWith('blob:') && img.naturalWidth === 16));
  check(await page.evaluate(() => window.fixtureCalls.filter(path => /uploads\/.*\/0$/.test(path)).length) === before, 'no upload at Send');
  check(!/under review|checking|scan|\bDone\b/i.test(await page.locator('.av-phone-feed').innerText()), 'normal author post, no review state');
  check(await page.locator('.av-phone-feed img[src^="blob:"]').count() === 1, 'author Feed includes new receipt despite empty ranked feed');
  await page.screenshot({ path: '../output/playwright/release223-author-feed.png' });
  await page.evaluate(() => window.fixtureScreen('profile'));
  await page.getByRole('button', { name: 'Open post: [sweep-test] release223 shape', exact: true }).waitFor();
  await snapshot(); await page.getByRole('button', { name: 'Open post: [sweep-test] release223 shape', exact: true }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('[data-role=profile-post-carousel] img')].some(img => img.src.startsWith('blob:') && img.naturalWidth === 16));
  check(!(await page.locator('body').innerText()).includes('Image unavailable'), 'own profile viewer retains independently owned bytes after composer unmount');
  await page.screenshot({ path: '../output/playwright/release223-author-profile.png' });
  await page.evaluate(() => window.fixtureScreen('other'));
  await page.waitForFunction(() => !document.querySelector('[data-role=profile-post-carousel]'));
  check(await page.locator('[data-role=profile-post-open]').count() === 0, 'other persona cannot see cached private post');
  await page.evaluate(() => window.fixtureScreen('room'));
  await page.locator('.av-phone-chat-detail__composer').waitFor();
  const geometry = [];
  for (const sample of [{ name: 'closed', top: 0, inset: 0 }, { name: 'Android', top: 0, inset: 330 }, { name: 'iOS-pan', top: 44, inset: 286 }]) {
    await page.evaluate(({ top, inset }) => { const root = document.querySelector('.rora-verse-runtime'); root.style.setProperty('--mobile-visible-top', `${top}px`); root.style.setProperty('--mobile-keyboard-inset', `${inset}px`); }, sample);
    const box = await page.locator('.av-phone-chat-detail__composer').boundingBox();
    check(Math.abs(box.y + box.height - (844 - sample.inset)) < 2, `${sample.name}: composer above keyboard`);
    check(box.y >= sample.top, `${sample.name}: composer in visible area`);
    geometry.push({ ...sample, box });
  }
  await page.screenshot({ path: '../output/playwright/release223-room-inset.png' });
  await page.locator('.av-phone-chat-detail').evaluate(node => { node.style.bottom = '0px'; });
  const uncorrected = await page.locator('.av-phone-chat-detail__composer').boundingBox();
  check(uncorrected.y + uncorrected.height > 844 - 286, 'negative control: original bottom-zero layout is covered');
  await page.locator('.av-phone-chat-detail').evaluate(node => { node.style.removeProperty('bottom'); });
  check(errors.length === 0, 'no runtime errors'); check(external === 0, 'isolated network');
  return { checks, external, errors, geometry, proof: 'browser fixture; physical WebView pending release install' };
}
