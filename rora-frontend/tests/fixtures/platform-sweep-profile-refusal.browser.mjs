async page => {
  const origin = 'http://127.0.0.1:4238'; let checks = 0, external = 0, realApi = 0;
  const check = (ok, text) => { if (!ok) throw Error(text); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const open = async (surface, baseline = false) => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-profile-refusal.html?surface=${surface}${baseline ? '&baseline=1' : ''}`);
    if (surface === 'reader') {
      await page.waitForFunction(() => window.fixtureModel?.server?.runtime);
      await click(page.getByRole('button', { name: 'Open curator', exact: true }));
    } else {
      await page.waitForFunction(() => window.fixtureSnapshot?.state === 'ready_view');
      await click(page.getByRole('button', { name: 'Edit profile', exact: true }));
    }
    await page.getByRole('textbox', { name: /^Biography/ }).fill('zqxv-canary-profile');
  };
  const save = async (surface, mode) => {
    await page.evaluate(mode => { window.fixtureMode = mode; }, mode);
    await click(page.getByRole('button', { name: surface === 'reader' ? 'Save curator profile' : 'Save profile', exact: true }));
    await page.waitForFunction(surface => surface === 'reader' ? !window.fixtureModel.presentation.curatorEditor?.busy : window.fixtureSnapshot.state !== 'save_pending', surface);
  };
  for (const surface of ['reader', 'hub']) {
    for (const mode of ['refused', 'unavailable', 'generic', 'held', 'malformed']) {
      await open(surface); await save(surface, mode);
      check(await page.getByRole('textbox', { name: /^Biography/ }).inputValue() === 'zqxv-canary-profile', `${surface}/${mode}: draft retained`);
      check(await page.evaluate(() => window.fixtureCalls.filter(x => x.method === 'patch').length) === 1, `${surface}/${mode}: one write`);
      check(await page.evaluate(() => window.fixtureCalls.filter(x => x.method === 'patch').every(x => x.csrf && x.credentials)), `${surface}/${mode}: credentials and CSRF unchanged`);
      const text = await page.getByRole('dialog').innerText();
      check(!text.includes('untrusted'), `${surface}/${mode}: no raw response copy`);
      const links = page.getByRole('link', { name: 'Community guidelines (opens separately)' });
      check(await links.count() === (mode === 'refused' ? 1 : 0), `${surface}/${mode}: guidelines only for exact refusal`);
      if (mode === 'refused') {
        check(text.includes("This message can't be sent"), `${surface}: exact refusal copy`);
        check(await links.getAttribute('href') === '/community-guidelines', `${surface}: local guidelines`);
        check(await links.getAttribute('target') === '_blank' && (await links.getAttribute('rel')).includes('noopener'), `${surface}: guidelines preserves editor context`);
      }
      if (mode === 'unavailable') check(text.includes("This can't be sent right now. Try again."), `${surface}: screening outage copy`);
      if (['held', 'malformed'].includes(mode)) check(text.includes("couldn't be confirmed"), `${surface}/${mode}: no false save on unexpected acknowledgement`);
      if (surface === 'reader') check(text.includes('Favourite works saved.'), `${surface}/${mode}: separate favourite write acknowledged`);
      else check(await page.evaluate(() => window.fixtureSnapshot.view.content.bio) === 'Original biography', `${surface}/${mode}: canonical unchanged`);
    }
    await open(surface, true); await save(surface, 'refused');
    check(await page.getByRole('link', { name: 'Community guidelines (opens separately)' }).count() === 0, `${surface}: exact base lacks guidelines`);
    check(!(await page.getByRole('dialog').innerText()).includes("This message can't be sent"), `${surface}: exact base loses refusal`);
    await open(surface, true); await save(surface, 'held');
    check(await page.getByRole('textbox', { name: /^Biography/ }).count() === 0, `${surface}: exact base silently accepted held fulfilment`);
    await open(surface); await save(surface, 'success');
    check(await page.getByRole('textbox', { name: /^Biography/ }).count() === 0, `${surface}: canonical success still closes editor`);
  }
  await open('reader');
  await page.evaluate(() => { window.fixtureFavouritesFail = true; });
  await save('reader', 'success');
  check((await page.getByRole('alert').innerText()).includes("Profile saved. Favourite works couldn't be confirmed."), 'reader: opposite partial success truthful');
  check(await page.getByRole('textbox', { name: /^Biography/ }).inputValue() === 'zqxv-canary-profile', 'reader: partial success keeps edits');
  await open('reader');
  await page.evaluate(() => { window.fixtureDelay = true; window.fixtureModel.actions.saveCuratorProfile(); window.fixtureModel.actions.saveCuratorProfile(); });
  await page.waitForFunction(() => typeof window.fixtureFinish === 'function');
  check(await page.evaluate(() => window.fixtureCalls.filter(x => x.method === 'patch').length) === 1, 'reader: synchronous duplicate prevented');
  await page.evaluate(() => window.fixtureFinish());
  await page.waitForFunction(() => !window.fixtureModel.presentation.curatorEditor.busy);
  await open('reader');
  await page.evaluate(() => { window.fixtureDelay = true; window.fixtureMode = 'success'; window.fixtureModel.actions.saveCuratorProfile(); });
  await page.waitForFunction(() => typeof window.fixtureFinish === 'function');
  await page.evaluate(() => window.fixtureRetire());
  await page.evaluate(() => window.fixtureFinish());
  check(await page.getByLabel('Fixture notice').innerText() === '', 'reader: retired account cannot receive late success');
  await open('hub'); await save('hub', 'refused');
  await page.screenshot({ path: 'C:/rw/main-b4/output/playwright/platform-sweep-profile-refusal.png' });
  check(external === 0, 'no external requests'); check(realApi === 0, 'no real API requests');
  return { checks, external, realApi, baseline: 'cfdefc74963acf7d563be86ab6864371f70b26ae', status: 'pass' };
}
