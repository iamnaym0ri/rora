async page => {
  const origin = 'http://127.0.0.1:4237';
  let checks = 0, external = 0, realApi = 0;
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
  const review = () => page.getByRole('status').filter({ has: page.getByRole('link', { name: 'Community guidelines' }) });
  const ready = async () => { await bio().waitFor(); await page.waitForFunction(() => window.fixtureCalls.some(call => call.url === '/rora/main/held-text')); };
  let generic;
  const save = () => page.getByRole('button', { name: generic ? 'Save' : 'Save settings', exact: true }).first();
  const open = async (mode, predefined = false) => {
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-settings-review.html?${generic ? 'generic&' : ''}${predefined ? 'predefined' : ''}`);
    await ready(); await page.evaluate(mode => { window.fixtureMode = mode; }, mode);
  };
  const submit = async () => { await bio().fill('zqxv-canary-hold settings'); await click(save()); };
  const pending = () => page.evaluate(() => window.fixtureStorage.entries(999, 'mutation:verse-settings').length);
  const posts = () => page.evaluate(() => window.fixtureCalls.filter(call => call.method === 'patch').length);
  for (generic of [false, true]) {
    for (const mode of ['held', 'lost', 'uncertain']) {
      await open(mode); await submit(); await review().waitFor();
      await page.waitForFunction(() => document.body.textContent.includes('waiting for review'));
      check(await bio().inputValue() === 'zqxv-canary-hold settings', `${generic}/${mode}: draft kept`);
      check(await bio().isDisabled() && await save().isDisabled(), `${generic}/${mode}: no overlapping write`);
      check(await page.evaluate(() => window.fixtureState.settings.profile.bio) === 'Original biography', 'held is not a canonical profile');
      check(await posts() === 1 && await pending() === 1, 'one attempt, durable pending');
      check(await page.evaluate(() => JSON.stringify(window.fixtureCalls.find(call => call.method === 'patch').body.patch)) === JSON.stringify({ profile: { bio: 'zqxv-canary-hold settings' } }), 'group editor sends only changed bio');
      check((await review().innerText()).includes('Biography'), 'field receipt rendered');
      check(!(await page.locator('body').innerText()).includes('untrusted-copy'), 'server copy ignored');
      if (mode === 'lost') check(await page.evaluate(() => window.fixtureCalls.some(call => call.url === '/rora/main/held-text/operation' && call.params.scope === 'route:verse_profile PATCH /settings')), 'lost hold uses exact read');
      await page.reload(); await ready();
      check(await bio().inputValue() === 'zqxv-canary-hold settings' && await bio().isDisabled(), 'restart keeps draft and lock');
      check(await posts() === 0, 'restart never resends');
    }
    for (const state of ['released', 'refused', 'release_failed', 'expired', 'cancelled', 'unresolved']) {
      await open('held'); await submit(); await review().waitFor();
      const oldId = await page.evaluate(() => window.fixtureCalls.find(call => call.method === 'patch').operationId);
      await page.evaluate(state => window.fixtureDecide(state), state);
      await click(page.getByRole('button', { name: 'Check settings status' }));
      await page.waitForFunction(() => window.fixtureCalls.some(call => call.url === '/rora/main/held-text/operation'));
      if (state === 'unresolved') {
        check(await pending() === 1 && await bio().isDisabled(), 'unresolved stays locked');
      } else {
        await page.waitForFunction(() => window.fixtureStorage.entries(999, 'mutation:verse-settings').length === 0);
        await page.waitForFunction(() => !document.querySelector('textarea').disabled && !document.querySelector('textarea').closest('fieldset')?.disabled);
        check(await bio().inputValue() === 'zqxv-canary-hold settings', `${state}: draft kept after decision`);
        check(await posts() === 1, `${state}: status did not replay`);
        await bio().fill('Deliberate revised draft'); await click(save());
        await page.waitForFunction(() => window.fixtureCalls.filter(call => call.method === 'patch').length === 2);
        check(await page.evaluate(oldId => window.fixtureCalls.filter(call => call.method === 'patch')[1].operationId !== oldId, oldId), 'deliberate revision uses new operation ID');
      }
    }
    for (const mode of ['refused', 'unavailable', 'success', 'lost-normal', 'malformed-normal', 'malformed']) {
      await open(mode); await submit();
      await page.waitForFunction(() => window.fixtureCalls.some(call => call.method === 'patch'));
      if (mode === 'success') {
        await page.waitForFunction(() => window.fixtureStorage.entries(999, 'mutation:verse-settings').length === 0);
        check(await bio().inputValue() === 'zqxv-canary-hold settings' && await save().isDisabled(), 'confirmed normal settings accepted');
      } else if (mode === 'refused' || mode === 'unavailable') {
        await page.waitForFunction(() => window.fixtureStorage.entries(999, 'mutation:verse-settings').length === 0);
        check(await bio().inputValue() === 'zqxv-canary-hold settings' && !await bio().isDisabled(), 'refused draft still editable');
        check(await page.getByRole('link', { name: 'Community guidelines' }).count() === 1, 'refusal guidelines link');
      } else {
        await page.waitForFunction(() => document.body.textContent.includes('could not be confirmed'));
        check(await pending() === 1 && await bio().isDisabled(), `${mode}: uncertain/invalid response locks`);
        check(await posts() === 1, `${mode}: no retry`);
        await page.reload(); await ready();
        check(await bio().inputValue() === 'zqxv-canary-hold settings' && await bio().isDisabled(), `${mode}: survives restart`);
        await click(page.getByRole('button', { name: 'Check settings status' }));
        check(await posts() === 0, `${mode}: explicit recovery is read-only`);
      }
    }
    await open('held', true); await submit(); await review().waitFor();
    check(await page.evaluate(() => window.fixtureState.held[0].target.id) === 'predefined:aesthetics', 'predefined namespace');
    await open('held');
    await page.evaluate(() => { window.fixtureStorage.put = () => false; });
    await submit(); await page.getByText('Your changes could not be saved on this device. Copy them before leaving.').waitFor();
    check(await posts() === 0, 'storage refusal prevents write');
    await open('held'); await page.evaluate(() => { window.fixtureDelaySave = true; }); await submit();
    await page.waitForFunction(() => Boolean(window.fixtureFinishSave));
    check(await bio().isDisabled(), 'in-flight editor locked');
    await page.evaluate(() => { window.fixtureRetire(); window.fixtureFinishSave(); });
    await page.waitForFunction(() => !document.querySelector('textarea'));
    check(await pending() === 0, 'retirement cannot restore private draft');
  }
  generic = false; await open('held'); await submit(); await review().waitFor();
  await click(page.getByRole('button', { name: 'Back to profile' }));
  check(await pending() === 1, 'close does not cancel or erase');
  await click(page.getByRole('button', { name: 'Open settings fixture' })); await ready();
  check(await bio().inputValue() === 'zqxv-canary-hold settings', 'reopen restores pending text');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'output/playwright/sweep-settings-review.png' });
  check(external === 0 && realApi === 0, 'zero external/real API');
  return { checks, external, realApi };
}
