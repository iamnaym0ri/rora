async page => {
  const origin = 'http://127.0.0.1:41611', checks = [], errors = [], external = [], realApi = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const check = (value, name) => { if (!value) throw Error(name); checks.push(name); };
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const calls = () => page.evaluate(() => window.fixtureCalls);
  const mutations = rows => rows.filter(row => row.method !== 'get' && !row.url.endsWith('/read') && !row.url.endsWith('/heartbeat'));
  const failed = () => page.locator('[data-room-failed]');
  const row = () => page.locator('[data-msg-id="33333333-3333-4333-8333-333333333333"]');
  const reset = async ui => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-room-remove.html?kind=room&ui=${ui}&nativeRecovery=1`);
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.setViewportSize({ width: ui === 'phone' ? 412 : 1280, height: 915 }); await page.reload();
    await failed().getByRole('button', { name: 'Remove', exact: true }).waitFor();
  };
  for (const ui of ['phone', 'desktop']) {
    await reset(ui);
    const composer = page.locator(ui === 'phone' ? '[data-role="phone-chat-composer"] textarea' : '.v-chat-compose input:not([type=file])');
    await composer.fill('[sweep-test] independent room draft');
    check(await failed().getByRole('button').count() === 1, `${ui}: Remove only`);
    check(await row().locator('img,video,summary,a,input,textarea').count() === 0, `${ui}: failed media and ordinary actions hidden`);
    check(!/Checking media|Awaiting review|Delivering|Not delivered/.test(await row().innerText()), `${ui}: no scan state`);
    for (const size of [16, 32]) {
      await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, size);
      const bounds = await failed().getByRole('button').boundingBox();
      check(bounds.width >= 48 && bounds.height >= 48 && bounds.x >= 0 && bounds.x + bounds.width <= (ui === 'phone' ? 412 : 1280), `${ui}/${size}:48px control fits`);
    }
    await page.screenshot({ path: `output/playwright/room-failure-${ui}.png` });
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; window.fixtureDelayRemove = true; });
    await click(failed().getByRole('button', { name: 'Remove', exact: true }));
    await page.waitForFunction(() => Boolean(window.fixtureFinishRemove));
    check(await failed().getByRole('button').isDisabled(), `${ui}: duplicate Remove fenced`);
    await page.evaluate(() => window.fixtureFinishRemove()); await failed().waitFor({ state: 'detached' });
    const writes = mutations(await calls());
    check(writes.length === 1 && writes[0].method === 'delete' && writes[0].url.endsWith('/33333333-3333-4333-8333-333333333333'), `${ui}: only native UUID DELETE`);
    check(writes[0].body.verseType === 'aesthetic' && writes[0].body.verseId === 9999 && writes[0].body.room_id === 992
      && (ui !== 'desktop' || writes[0].body.channel_id === 990), `${ui}: original room coordinates`);
    check(await composer.inputValue() === '[sweep-test] independent room draft', `${ui}: current composer preserved`);
    check(await page.evaluate(() => window.fixtureStore.entries(999, 'action:').length) === 0, `${ui}: no operation minted`);

    for (const mode of ['denied', 'missing', 'changed', 'peer', 'routing', 'account', 'lost', '404', 'malformed']) {
      await reset(ui); await composer.fill('[sweep-test] kept draft');
      await page.evaluate(mode => { window.fixtureRoomMode = mode; }, mode);
      await click(failed().getByRole('button', { name: 'Remove', exact: true }));
      if (mode === 'account') await page.waitForFunction(() => window.fixtureRoomMode === 'account' && window.fixtureCalls.length > 1);
      else await failed().getByText('Removal is not confirmed. Check the conversation before trying again.', { exact: true }).waitFor();
      const writes = mutations(await calls());
      check(writes.length === (['lost', '404', 'malformed'].includes(mode) ? 1 : 0), `${ui}/${mode}: only authorized delete attempt`);
      check(!writes.some(row => row.method === 'post'), `${ui}/${mode}: no send or automatic replay`);
      if (mode !== 'account') check(await composer.inputValue() === '[sweep-test] kept draft', `${ui}/${mode}: draft retained`);
    }
    await reset(ui); await page.evaluate(() => { window.fixtureDelayRemove = true; });
    await click(failed().getByRole('button', { name: 'Remove', exact: true })); await page.waitForFunction(() => Boolean(window.fixtureFinishRemove));
    await page.evaluate(() => window.fixtureSetOpen(false)); await page.getByRole('button', { name: 'Fixture reopen' }).waitFor();
    await page.evaluate(() => window.fixtureFinishRemove());
    check(await failed().count() === 0, `${ui}: late deletion does not reopen retired screen`);
    await click(page.getByRole('button', { name: 'Fixture reopen' }));
    await composer.waitFor(); check(await failed().count() === 0, `${ui}: reopening reads acknowledged removal`);

    if (ui === 'phone') {
      await reset(ui);
      await page.evaluate(() => { window.fixtureRows[0]._moderation.admission.state = 'released'; window.fixtureRoom.refresh(); });
      await row().locator('.av-phone-chat-msg__attach.is-image').waitFor();
      await click(row().locator('.av-phone-chat-msg__attach.is-image'));
      await page.getByRole('dialog').waitFor();
      await page.evaluate(() => { window.fixtureRows[0]._moderation.admission.state = 'failed'; window.fixtureRoom.refresh(); });
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
      await failed().waitFor(); check(await row().locator('img').count() === 0, 'phone: later failure closes viewer and suppresses bytes');
    }
  }
  check(errors.length === 0, 'zero runtime errors'); check(external.length === 0, 'zero external requests'); check(realApi.length === 0, 'zero real API requests');
  await page.evaluate(result => { window.fixtureResult = result; }, { checks, errors, external, realApi });
  return { assertions: checks.length, errors, external, realApi };
}
