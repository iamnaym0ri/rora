async page => {
  const origin = 'http://127.0.0.1:4237'; let checks = 0, external = 0, realApi = 0;
  const check = (value, label) => { if (!value) throw Error(label); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const click = async target => { await page.locator('body').ariaSnapshot(); await target.click(); };
  const bio = () => page.getByRole('textbox', { name: 'Bio', exact: true });
  let generic;
  const save = () => page.getByRole('button', { name: generic ? 'Save' : 'Save settings', exact: true }).first();
  const open = async (mode, baseline = false) => {
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-settings-review.html?${generic ? 'generic&' : ''}${baseline ? 'baseline' : ''}`);
    await bio().waitFor();
    if (!baseline) await page.waitForFunction(() => window.fixtureCalls.some(call => call.url === '/rora/main/held-text'));
    await page.evaluate(mode => { window.fixtureMode = mode; }, mode);
  };
  const submit = async () => { await bio().fill('zqxv-canary-hold edge'); await click(save()); };
  const settled = () => page.getByRole('button', { name: 'Check settings status' }).waitFor();
  const negative = [];
  for (generic of [false, true]) {
    await open('held', true); await submit();
    await page.waitForFunction(() => window.fixtureState.held.length === 1);
    check(await save().isDisabled(), 'base wrongly clears dirty state after 202');
    check(await page.getByText('Your profile change is waiting for review', { exact: true }).count() === 0, 'base hides held outcome');
    check(await page.evaluate(() => window.fixtureStorage.entries(999, 'mutation:verse-settings').length) === 0, 'base has no retained operation');
    negative.push({ generic, silentlyAcceptedHeld: true, retainedOperation: false });
    await open('refused'); await submit();
    await page.getByText("This message can't be sent", { exact: true }).waitFor();
    await page.reload(); await bio().waitFor();
    check(await bio().inputValue() === 'zqxv-canary-hold edge', 'refused draft survives restart');
    check(await page.evaluate(() => window.fixtureStorage.entries(999, 'mutation:verse-settings').length) === 0, 'refused restart has no old operation to replay');
    await open('held'); await submit(); await settled();
    await page.evaluate(() => { window.fixtureDelayStatus = true; });
    await click(page.getByRole('button', { name: 'Check settings status' }));
    await page.waitForFunction(() => Boolean(window.fixtureFinishStatus));
    await page.evaluate(() => { window.fixtureSwitchVerse(); window.fixtureFinishStatus(); });
    await page.waitForFunction(() => window.fixtureCalls.some(call => call.url === '/verses/settings' && call.params?.verseId === '9998'));
    check(await bio().inputValue() === 'Original biography', 'late prior Verse status cannot restore old draft');
    check(await page.evaluate(() => window.fixtureStorage.entries(999, 'mutation:verse-settings:1:9999').length) === 1, 'switch preserves prior Verse operation');
    check(await page.evaluate(() => window.fixtureCalls.filter(call => call.method === 'patch').length) === 1, 'switch makes no new write');
    await open('held'); await submit(); await settled();
    await page.evaluate(() => { window.fixtureReadFailure = true; });
    await click(page.getByRole('button', { name: 'Check settings status' }));
    await page.getByText('Couldn’t check your profile changes waiting for review. Try again.').waitFor();
    check(await page.getByText('Your profile change is waiting for review', { exact: true }).count() === 1, 'list failure retains held copy');
    check(await bio().isDisabled(), 'list failure cannot unlock pending write');
    await page.evaluate(() => {
      window.fixtureReadFailure = false; window.fixtureDenied = true; window.fixtureDecide('released');
    });
    await click(page.getByRole('button', { name: 'Check settings status' }));
    await page.getByText('This settings change could not be confirmed. Your draft is kept. Check status before saving again.').waitFor();
    check(await bio().isDisabled(), 'canonical authority denial does not unlock');
    check(await page.evaluate(() => window.fixtureStorage.entries(999, 'mutation:verse-settings').length) === 1, 'denial preserves unresolved record');
    await open('held'); await submit(); await settled();
    await page.evaluate(() => {
      const first = structuredClone(window.fixtureState.held[0]), second = { ...first, heldId: crypto.randomUUID(), operation: { ...first.operation, id: crypto.randomUUID() }, text: 'Second own review' };
      window.fixturePages = { first: { ok: true, nextCursor: 'next', items: [first] }, next: { ok: true, nextCursor: null, items: [second] } };
    });
    await click(page.getByRole('button', { name: 'Check settings status' }));
    await page.getByText('Second own review', { exact: true }).waitFor();
    check(await page.locator('[data-held-id]').count() === 2, 'complete paged review list');
    await page.evaluate(() => { window.fixturePages.next.nextCursor = 'next'; });
    await click(page.getByRole('button', { name: 'Check settings status' }));
    await page.getByText('Couldn’t check your profile changes waiting for review. Try again.').waitFor();
    check(await page.locator('[data-held-id]').count() === 2, 'looping page cannot erase existing holds');
  }
  generic = false; await open('held'); await submit(); await settled();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'output/playwright/sweep-settings-review.png' });
  check(external === 0 && realApi === 0, 'no external or real API calls');
  return { checks, negative, external, realApi };
}
