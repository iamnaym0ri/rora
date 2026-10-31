async page => {
  const origin = 'http://127.0.0.1:4239'; let checks = 0, external = 0, realApi = 0;
  const check = (ok, text) => { if (!ok) throw Error(text); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const ready = async () => page.waitForFunction(() => window.fixtureComposer && !window.fixtureComposer.review?.busy);
  const open = async (baseline = false, fresh = true) => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-hub.html?${fresh ? 'fresh=1' : ''}${baseline ? '&baseline=1' : ''}`); await ready();
  };
  const writeCount = () => page.evaluate(() => window.fixtureCalls.filter(call => call.url.endsWith('/send')).length);
  const send = async mode => {
    await page.evaluate(mode => { window.fixtureMode = mode; }, mode);
    await page.getByRole('textbox', { name: 'Message fixture' }).fill('zqxv-canary-hold');
    await click(page.getByRole('button', { name: 'Send message', exact: true }));
    await page.waitForFunction(() => window.fixtureComposer.delivery.key !== 'submitting'); await ready();
  };
  const refresh = async () => { await click(page.getByRole('button', { name: 'Check review status', exact: true })); await ready(); };
  const link = () => page.getByRole('link', { name: 'Community guidelines (opens separately)' });
  for (const mode of ['refused', 'unavailable', 'held', 'lost']) {
    await open(); await send(mode);
    check(await writeCount() === 1, `${mode}: one send`);
    check((await page.getByRole('region', { name: 'Your saved messages and review status' }).innerText()).includes('zqxv-canary-hold'), `${mode}: visible saved text`);
    check(await page.evaluate(() => window.fixtureCalls.filter(x => x.method === 'post').every(x => x.csrf && x.credentials)), `${mode}: CSRF and credentials preserved`);
    if (mode === 'refused') {
      check((await page.locator('body').innerText()).includes("This message can't be sent"), 'exact refusal');
      check(await link().getAttribute('href') === '/community-guidelines' && await link().getAttribute('target') === '_blank', 'safe separate guidelines');
      check((await link().getAttribute('rel')).includes('noopener'), 'safe link relationship');
    }
    if (mode === 'unavailable') {
      check((await page.locator('body').innerText()).includes("This can't be sent right now. Try again."), 'outage copy');
      check(await link().count() === 0, 'no invented policy refusal');
    }
    if (mode === 'held' || mode === 'lost') {
      if (mode === 'lost') { await click(page.getByRole('button', { name: 'Retry the same message safely' })); await ready(); }
      check(await writeCount() === 1, `${mode}: review recovered with no resend`);
      check(await page.getByRole('button', { name: 'Withdraw from review' }).count() === 1, `${mode}: review control`);
      check(await page.getByRole('button', { name: 'Retry the same message safely' }).count() === 0, `${mode}: no retry after held`);
      await page.getByRole('textbox', { name: 'Message fixture' }).fill('next fixture draft');
      await open(false, false);
      check(await page.getByRole('textbox', { name: 'Message fixture' }).inputValue() === 'next fixture draft', `${mode}: newer draft survives restart`);
      check((await page.locator('body').innerText()).includes('zqxv-canary-hold'), `${mode}: pending survives restart`);
      check(await writeCount() === 0, `${mode}: restart reads only`);
      await page.evaluate(() => window.fixtureDecide('refused')); await refresh();
      check(await page.getByRole('button', { name: 'Edit saved message' }).count() === 0, 'newer draft cannot be overwritten');
      await page.getByRole('textbox', { name: 'Message fixture' }).fill('');
      await click(page.getByRole('button', { name: 'Edit saved message' }));
      check(await page.getByRole('textbox', { name: 'Message fixture' }).inputValue() === 'zqxv-canary-hold', 'explicit revision restores original');
      const previousId = await page.evaluate(() => window.fixtureItems[0].operation.id);
      await send('success');
      check(await page.evaluate(id => window.fixtureCalls.find(call => call.url.endsWith('/send')).body.actionKey !== id, previousId), 'revision uses a new operation');
    } else {
      await open(false, false);
      check((await page.locator('body').innerText()).includes('zqxv-canary-hold'), `${mode}: refusal survives restart`);
      check(await writeCount() === 0, `${mode}: no automatic send`);
      await click(page.getByRole('button', { name: 'Edit saved message' }));
      check(await page.getByRole('textbox', { name: 'Message fixture' }).inputValue() === 'zqxv-canary-hold', `${mode}: draft can be revised`);
    }
  }
  for (const mode of ['held', 'committed-race', 'withdraw-failure']) {
    await open(); await send('held'); await page.evaluate(mode => { window.fixtureMode = mode; }, mode);
    await click(page.getByRole('button', { name: 'Withdraw from review' })); await ready();
    check(await writeCount() === 1, `${mode}: no resend during withdrawal`);
    check(await page.evaluate(() => window.fixtureCalls.filter(call => call.url.endsWith('/withdraw')).length) === 1, `${mode}: one withdrawal`);
    if (mode === 'held') check(await page.getByRole('button', { name: 'Edit saved message' }).count() === 1, 'confirmed non-write can revise');
    if (mode === 'committed-race') check((await page.getByRole('region', { name: 'Your saved messages and review status' }).innerText()).includes('Your message was sent.'), 'committed race is sent');
    if (mode === 'withdraw-failure') check((await page.locator('body').innerText()).includes("Couldn't check this message"), 'uncertain withdrawal kept');
  }
  await open(); await send('held');
  await page.evaluate(() => { window.fixtureItems.push({ ...window.fixtureItems[0], heldId: crypto.randomUUID(), operation: { scope: 'channel_hub:9999', id: null }, operationId: null, text: 'older unkeyed fixture' }); });
  await refresh();
  check((await page.locator('body').innerText()).includes('older unkeyed fixture'), 'second page and old unkeyed review shown');
  check(await page.evaluate(() => window.fixtureCalls.some(call => call.params?.cursor === 'second-page')), 'cursor followed');
  await page.evaluate(() => { window.fixtureMode = 'read-failure'; }); await refresh();
  check((await page.locator('body').innerText()).includes('older unkeyed fixture'), 'failed read keeps prior records');
  await page.evaluate(() => { window.fixtureMode = 'held'; window.fixtureChannel(78); }); await ready();
  check(!(await page.locator('body').innerText()).includes('zqxv-canary-hold'), 'channel isolation');
  check(!(await page.locator('body').innerText()).includes('older unkeyed fixture'), 'review list channel isolation');
  await open(true); await send('refused');
  check(await link().count() === 0, 'exact-base refusal lacks guidelines');
  check(!(await page.locator('body').innerText()).includes("This message can't be sent"), 'exact-base loses refusal');
  await open(true); await send('held');
  check(await page.getByRole('button', { name: 'Retry the same message safely' }).count() === 1, 'exact-base mislabels held response as retryable failure');
  check(await page.getByRole('button', { name: 'Withdraw from review' }).count() === 0, 'exact-base has no review recovery');
  await open(); await send('held');
  await page.setViewportSize({ width: 390, height: 844 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= 390), 'fixture fits 390 CSS pixels');
  await page.screenshot({ path: '../docs/reports/platform-sweep-2026-10/android/evidence/round2-held-hub/held-hub.png', fullPage: true });
  check(external === 0 && realApi === 0, 'no external or real API request');
  return { checks, external, realApi };
}
