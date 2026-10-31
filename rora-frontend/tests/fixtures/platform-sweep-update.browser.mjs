// Playwright CLI driver. Synthetic account 999 only; every real API is blocked.
async page => {
  const origin = 'http://127.0.0.1:4225';
  let checks = 0, external = 0, unexpectedNetwork = 0;
  const check = (ok, label) => { if (!ok) throw Error(label); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { unexpectedNetwork++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const snapshot = () => page.locator('body').ariaSnapshot();
  const click = async locator => { await snapshot(); await locator.click(); };
  const open = async scenario => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-update.html?scenario=${scenario}`);
    await page.waitForFunction(() => window.fixtureReady);
  };
  const dialog = () => page.getByRole('dialog', { name: 'Update required', exact: true });
  await page.setViewportSize({ width: 412, height: 915 });
  await open('warm'); await page.getByRole('heading', { name: 'Fixture account 999' }).waitFor();
  check(await dialog().count() === 0, 'supported client has no screen');
  await snapshot(); await page.getByLabel('Draft').fill('Preserve this unsent draft');
  const before = await page.evaluate(() => ({ ...window.fixtureState(), storage: JSON.stringify(localStorage), cookies: document.cookie }));
  const result = await page.evaluate(async () => { window.fixtureServerGate = true; return window.fixtureRequest('post', '/rora/main/messages/fixture'); });
  check(result === 426, 'mutation receives exact refusal'); await dialog().waitFor();
  check(await page.evaluate(() => window.fixtureCalls.filter(c => c.url === '/rora/main/messages/fixture').length) === 1, 'mutation not resent');
  check(await page.evaluate(() => window.fixtureErrors.at(-1).update), 'interceptor marks requirement');
  const sent = await page.evaluate(() => window.fixtureCalls.find(c => c.url === '/rora/main/messages/fixture'));
  check(sent.headers['X-Rora-Client'].includes('platform=android; app=1.0.0+2'), 'existing installed header preserved');
  check(sent.headers['Idempotency-Key'] === 'unchanged-fixture-operation' && JSON.parse(sent.data).operationId === 'unchanged-fixture-operation', 'operation identity retained');
  check(await page.getByLabel('Draft').inputValue() === 'Preserve this unsent draft', 'draft remains mounted');
  const networkCount = await page.evaluate(() => window.fixtureCalls.length);
  check(await page.evaluate(() => window.fixtureRequest('post', '/verses/1/fixture')) === 426, 'subsequent mutation refused locally');
  await page.evaluate(() => window.fixtureAuth.refreshUser());
  await page.evaluate(() => window.fixtureAuth.refreshLegalStatus());
  check(await page.evaluate(() => window.fixtureCalls.length) === networkCount, 'auth/legal/mutation requests do not reach transport after gate');
  const after = await page.evaluate(() => ({ ...window.fixtureState(), storage: JSON.stringify(localStorage), cookies: document.cookie }));
  check(before.account === after.account && before.generation === after.generation && after.account === '999', 'session generation and identity retained');
  check(before.storage === after.storage && before.cookies === after.cookies, 'browser storage/cookies unchanged');
  check(await page.evaluate(() => window.fixtureAuth.user.id === 999 && window.fixtureAuth.legalStatus.acceptedAll), 'warm auth and legal acceptance retained');
  check(after.service.failures.length === 0, 'no connection retry notice');
  await page.keyboard.press('Escape'); check(await dialog().isVisible(), 'Escape cannot dismiss');
  await page.evaluate(() => window.fixtureLate());
  await page.evaluate(() => document.querySelector('button:last-child')?.focus());
  await page.keyboard.press('Tab');
  check(await page.evaluate(() => document.querySelector('.rora-update-screen').contains(document.activeElement)), 'late portal cannot take keyboard focus');
  check(await page.evaluate(() => document.querySelector('.rora-update-screen').matches(':modal')), 'native browser modal is above other portals');
  await click(page.getByRole('button', { name: 'Open Google Play' }));
  check(await page.evaluate(() => window.fixtureOpens.length === 1 && window.fixtureOpens[0].startsWith('https://play.google.com/store/apps/details?id=')), 'validated store handoff');
  await page.evaluate(() => { window.fixtureOpenFail = true; });
  await click(page.getByRole('button', { name: 'Open Google Play' }));
  await page.getByRole('status').filter({ hasText: 'Could not open the app store' }).waitFor(); checks++;
  await page.evaluate(() => { window.fixturePolicy = 'allowed'; });
  await click(page.getByRole('button', { name: 'Check again' }));
  check(await dialog().isVisible(), 'allowed probe cannot lift authoritative refusal');
  check(await page.evaluate(() => window.fixtureCalls.filter(c => c.url === '/rora/main/messages/fixture').length) === 1, 'check again never resends failed operation');
  await page.evaluate(() => { window.fixturePolicy = 'offline'; });
  await click(page.getByRole('button', { name: 'Check again' }));
  await page.getByText('Could not check for an update. Try again.', { exact: true }).waitFor();
  check(await dialog().isVisible(), 'offline check keeps requirement');
  await page.screenshot({ path: '../output/playwright/update-android-412.png' });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow');
  check((await page.getByRole('button', { name: 'Check again' }).boundingBox()).height >= 48, '48px check target');
  await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
  await page.setViewportSize({ width: 320, height: 480 });
  check(await page.evaluate(() => { const el = document.querySelector('.rora-update-screen'); return el.scrollHeight > el.clientHeight && el.scrollWidth <= el.clientWidth; }), 'large text scrolls vertically without clipping horizontally');
  await page.screenshot({ path: '../output/playwright/update-large-text.png' });
  await page.getByRole('button', { name: 'Check again' }).scrollIntoViewIfNeeded();
  check(await page.getByRole('button', { name: 'Check again' }).isVisible(), 'large-text action can be reached by scrolling');

  await page.setViewportSize({ width: 412, height: 915 });
  for (const state of ['required', 'missing', 'unsafe', 'offline']) {
    await open('warm'); await page.getByRole('heading', { name: 'Fixture account 999' }).waitFor();
    await page.evaluate(value => { window.fixturePolicy = value; document.dispatchEvent(new Event('visibilitychange')); }, state);
    if (state === 'offline') { await page.waitForFunction(() => !window.fixtureState().policy.checking); check(await dialog().count() === 0, 'offline alone does not invent an update'); continue; }
    await dialog().waitFor(); check(await dialog().isVisible(), `${state} resume probe gates`);
    if (state !== 'required') {
      check(await page.getByRole('button', { name: 'Open Google Play' }).count() === 0, 'unknown/unsafe store URL not offered');
      await page.screenshot({ path: '../output/playwright/update-missing-store.png' });
      await page.evaluate(() => { window.fixturePolicy = 'required'; });
      await click(page.getByRole('button', { name: 'Check again' })); await page.getByRole('button', { name: 'Open Google Play' }).waitFor(); checks++;
    }
  }
  await open('cold'); await dialog().waitFor();
  check(await page.evaluate(() => window.fixtureCalls.filter(c => c.url === '/rora/main/me').length) === 1, 'cold session refuses once');
  check(await page.evaluate(() => window.fixtureState().account === null), 'cold refusal does not manufacture account');
  check(new URL(page.url()).pathname.endsWith('platform-sweep-update.html'), 'no login redirect');
  check(await page.evaluate(() => window.fixtureState().service.failures.length === 0), 'cold refusal has no outage notice');
  await page.screenshot({ path: '../output/playwright/update-cold.png' });
  check(external === 0 && unexpectedNetwork === 0, 'zero external/real API traffic');
  return { checks, external, unexpectedNetwork, surface: 'actual AppUpdateGate/AuthProvider/Axios; synthetic account 999; Chromium only' };
}
