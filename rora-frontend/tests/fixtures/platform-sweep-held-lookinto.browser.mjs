async page => {
  const origin = 'http://127.0.0.1:4241', checks = [], external = [], realApi = [], errors = [];
  page.setDefaultTimeout(10000);
  const check = (value, label) => { if (!value) throw Error(label); checks.push(label); };
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|verses)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const box = () => page.getByRole('textbox', { name: 'Message', exact: true });
  const held = () => page.getByRole('region', { name: 'Your messages waiting for review' });
  const row = () => page.locator('[data-message-id="33333333-3333-4333-8333-333333333333"]');
  const writes = () => page.evaluate(() => window.fixtureCalls.filter(call => call.url.endsWith('/send') || call.method === 'patch'));
  const select = async channel => {
    await click(page.getByRole('button', { name: channel ? /^Fixture Hub # general/ : /^F Fixture DM Fixture peer/ }));
    if (page.viewportSize().width < 600) await click(page.getByRole('option', { name: channel ? '# general' : 'Fixture peer', exact: true }));
  };
  const go = async (channel = false, control = false) => {
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-lookinto.html${control ? '?control=1' : ''}`);
    await click(page.getByRole('button', { name: 'Look Into', exact: true }));
    await select(channel);
    await box().waitFor(); await row().waitFor();
  };
  const send = async text => { await box().fill(text); await click(page.getByRole('button', { name: 'Send message', exact: true })); };
  const settled = () => page.waitForFunction(() => !document.querySelector('.main-chat-row.is-pending'));
  const edit = async text => {
    await row().hover(); await click(row().locator('summary'));
    await click(page.getByRole('menuitem', { name: 'Edit message', exact: true }));
    await page.getByRole('textbox', { name: 'Edit message', exact: true }).fill(text);
    await click(page.getByRole('button', { name: 'Save edit', exact: true }));
  };
  const dismiss = async () => { const dialog = page.locator('.rora-service-dialog'); if (await dialog.isVisible()) await click(dialog.getByRole('button', { name: 'Close', exact: true })); };
  await page.setViewportSize({ width: 1280, height: 915 });
  await go(false, true); await send('zqxv-canary-hold control'); await settled();
  check(await held().count() === 0 && await box().inputValue() === '', 'exact base clears direct held send without review feedback');
  await go(true, true); await send('zqxv-canary-hold control'); await settled();
  check(await held().count() === 0 && await box().inputValue() === '', 'exact base clears Channel Hub held send without review feedback');
  await go(false, true); await page.evaluate(() => { window.fixtureMode = 'refused'; }); await send('zqxv-canary-refuse'); await settled();
  check(await page.getByRole('link', { name: 'Community guidelines' }).count() === 1, 'exact base global refusal notice already present and carried');

  for (const width of [1280, 412]) for (const channel of [false, true]) {
    await page.setViewportSize({ width, height: 915 }); await go(channel);
    await send('zqxv-canary-hold'); await held().getByText('Your message is waiting for review', { exact: true }).waitFor(); await settled();
    check(await box().inputValue() === '', `${width}/${channel} acknowledged text-only hold clears original composer`);
    check(await page.locator('[data-message-id]').count() === 1, `${width}/${channel} held text never becomes delivered row`);
    check((await writes()).length === 1, `${width}/${channel} one submission only`);
    check(await held().getByRole('link').getAttribute('href') === '/community-guidelines', `${width}/${channel} fixed local guidelines`);
    check(!await page.getByText('UNTRUSTED COPY', { exact: true }).count(), `${width}/${channel} ignores server copy`);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}/${channel} no horizontal overflow`);
    if (width === 412 && channel) await page.screenshot({ path: '../output/playwright/held-lookinto-mobile.png' });
    await page.reload();
    // No fixture navigation memory is assumed; revisit the same conversation.
    await click(page.getByRole('button', { name: 'Look Into', exact: true }));
    await select(channel);
    await held().getByText('zqxv-canary-hold', { exact: true }).waitFor();
    check((await writes()).length === 0, `${width}/${channel} restart reads hold without resend`);
    await page.evaluate(() => window.fixtureDecide(false)); await click(held().getByRole('button')); await held().waitFor({ state: 'hidden' });
    check(await page.locator('[data-message-id]').count() === 1, `${width}/${channel} list disappearance never invents delivered message`);
  }
  await page.setViewportSize({ width: 1280, height: 915 });
  for (const channel of [false, true]) {
    for (const mode of ['refused', 'unavailable', 'malformed', 'lost']) {
      await go(channel); await page.evaluate(mode => { window.fixtureMode = mode; }, mode);
      await send(`zqxv-canary-${mode === 'refused' ? 'refuse' : 'hold'}`); await settled();
      check((await box().inputValue()).startsWith('zqxv-canary-'), `${channel}/${mode} draft retained`);
      check(await page.locator('[data-message-id]').count() === 1, `${channel}/${mode} no optimistic residue`);
      check((await writes()).length === 1, `${channel}/${mode} no automatic retry`);
      if (mode === 'refused') check(await page.getByRole('link', { name: 'Community guidelines' }).getAttribute('href') === '/community-guidelines', `${channel} refusal fixed link`);
      if (mode === 'lost') {
        await dismiss(); await page.reload(); await click(page.getByRole('button', { name: 'Look Into', exact: true }));
        await select(channel);
        await held().getByText('zqxv-canary-hold', { exact: true }).waitFor();
        check(await box().inputValue() === 'zqxv-canary-hold' && (await writes()).length === 0, `${channel} lost ACK restored by read without guessing or clearing saved draft`);
      }
    }
    await go(channel); await edit('zqxv-canary-hold edit'); await held().getByText('Your edit is waiting for review', { exact: true }).waitFor();
    check((await row().textContent()).includes(channel ? 'Existing channel message' : 'Existing DM'), `${channel} held edit leaves canonical message unchanged`);
    check(await page.getByRole('textbox', { name: 'Edit message', exact: true }).count() === 0, `${channel} held edit closes only acknowledged draft`);
    await page.evaluate(() => window.fixtureDecide(true)); await click(held().getByRole('button')); await held().waitFor({ state: 'hidden' });
    await row().getByText('zqxv-canary-hold edit', { exact: true }).waitFor();
    check((await writes()).length === 1, `${channel} reviewed edit uses canonical read only`);
    await go(channel); await page.evaluate(() => { window.fixtureMode = 'refused'; }); await edit('zqxv-canary-refuse');
    await page.getByRole('link', { name: 'Community guidelines' }).waitFor();
    check(await page.getByRole('textbox', { name: 'Edit message', exact: true }).inputValue() === 'zqxv-canary-refuse', `${channel} refused edit retained`);
  }
  await go(); await page.evaluate(() => { window.fixtureDelaySend = true; }); await send('zqxv-canary-hold original');
  await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
  await select(true); await select(false); await box().fill('Separate later draft');
  await page.evaluate(() => window.fixtureFinishSend()); await held().getByText('zqxv-canary-hold original', { exact: true }).waitFor();
  check(await box().inputValue() === 'Separate later draft', 'late held ACK preserves newer composer');
  await page.evaluate(() => { window.fixtureDelayRead = true; }); await click(held().getByRole('button'));
  await page.waitForFunction(() => Boolean(window.fixtureFinishRead));
  await page.evaluate(() => { window.fixtureOldRead = window.fixtureFinishRead; window.fixtureDelayRead = false; });
  await select(true); await page.evaluate(() => window.fixtureOldRead());
  check(await held().count() === 0, 'late read from other conversation stays hidden');
  await go(); await send('zqxv-canary-hold'); await held().waitFor();
  await page.evaluate(() => { window.fixtureReadFailure = 403; }); await click(held().getByRole('button')); await held().getByRole('status').waitFor();
  check(await held().locator('article').count() === 0, 'denied own read clears server-owned held text');
  await go(); await page.evaluate(() => { window.fixtureDelaySend = true; }); await send('zqxv-canary-hold retired');
  await page.waitForFunction(() => Boolean(window.fixtureFinishSend)); await click(page.getByRole('button', { name: /^Fixture Hub # general/ }));
  await page.evaluate(() => window.fixtureFinishSend());
  check(await held().count() === 0 && await box().inputValue() === '', 'retired send cannot enter next conversation or clear its draft');
  await go(); await page.evaluate(() => { window.fixtureDelaySend = true; }); await send('zqxv-canary-hold previous account');
  await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
  await page.evaluate(() => { window.fixtureResetAccount(); window.fixtureFinishSend(); });
  check(await held().count() === 0, 'account boundary retires the old send acknowledgement');
  await go(); await page.evaluate(() => { window.fixtureMode = 'success'; }); await send('Benign ordinary message'); await row().waitFor();
  await page.getByText('Benign ordinary message', { exact: true }).waitFor();
  check(await box().inputValue() === '' && await held().count() === 0, 'ordinary direct send preserved');
  await go(); await send('zqxv-canary-hold screenshot'); await held().waitFor();
  await page.screenshot({ path: '../output/playwright/held-lookinto-desktop.png' });
  check(external.length === 0 && realApi.length === 0, 'zero external or real API requests');
  check(errors.length === 0, 'zero browser page errors');
  return { assertions: checks.length, checks, external, realApi, errors };
}
