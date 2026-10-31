async page => {
  const origin = 'http://127.0.0.1:4231';
  let checks = 0, external = 0, realApi = 0;
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const check = (yes, label) => { if (!yes) throw Error(label); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const region = () => page.getByRole('region', { name: 'Your messages waiting for review' });
  const composer = () => page.locator('[data-role="phone-chat-composer"] textarea');
  const row = () => page.locator('[data-msg-id="997"]');
  const ready = async () => { await page.waitForFunction(() => window.fixtureCalls?.some(c => c.url === '/rora/main/held-text')); await row().waitFor(); };
  const open = async kind => {
    await page.evaluate(() => { sessionStorage.clear(); window.fixtureStore?.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-verse.html?kind=${kind}`); await ready();
  };
  const send = async text => { await composer().fill(text); await click(page.getByRole('button', { name: 'Send message', exact: true })); };
  const refresh = () => click(region().getByRole('button', { name: 'Check review status' }));
  const writes = () => page.evaluate(() => window.fixtureCalls.filter(c => c.method === 'patch' || /\/(dm\/message|chat\/send)$/.test(c.url)));
  const edit = async text => {
    await row().hover(); await click(row().locator('summary')); await click(page.getByRole('menuitem', { name: 'Edit message', exact: true }));
    await row().locator('input').fill(text); await click(row().getByRole('button', { name: 'Save', exact: true }));
  };
  for (const kind of ['dm', 'room']) {
    await open(kind);
    await send('[sweep-test] zqxv-canary-hold fixture'); await region().waitFor();
    check(await composer().inputValue() === '', `${kind}: held clears only submitted composer`);
    check(await page.locator('[data-msg-id^="tmp-"]').count() === 0, `${kind}: no pending row`);
    check(await page.locator('[data-role="phone-chat-msg"]').count() === 1, `${kind}: no delivered row`);
    check((await writes()).length === 1, `${kind}: one write`);
    check(await region().getByRole('link').getAttribute('href') === '/community-guidelines', `${kind}: fixed safe link`);
    check(!(await region().innerText()).includes('UNTRUSTED'), `${kind}: fixed copy`);
    await page.reload(); await ready(); await region().waitFor();
    check((await writes()).length === 0, `${kind}: reload reads only`);
    await page.evaluate(() => { window.fixtureReadFailure = 503; }); await refresh();
    await region().getByRole('status').waitFor();
    check(await region().locator('article').count() === 1, `${kind}: read outage keeps prior evidence`);
    await page.evaluate(() => { window.fixtureReadFailure = 0; window.fixtureDecide(true); }); await refresh();
    await page.waitForFunction(() => !document.querySelector('[data-held-id]'));
    check((await page.locator('[data-msg-id="995"]').innerText()).includes('zqxv-canary-hold'), `${kind}: release comes from server rows`);

    await open(kind); await edit('[sweep-test] held edit'); await region().waitFor();
    check((await row().innerText()).includes('Existing fixture message'), `${kind}: held edit leaves original`);
    check(await row().locator('input').count() === 0, `${kind}: submitted edit closes`);
    check((await region().innerText()).includes('Your edit is waiting for review'), `${kind}: edit labeled`);
    await page.reload(); await ready(); await region().waitFor();
    check((await writes()).length === 0, `${kind}: held edit reload never replays`);
    await page.evaluate(() => window.fixtureDecide(false)); await refresh();
    await page.waitForFunction(() => !document.querySelector('[data-held-id]'));
    check((await row().innerText()).includes('Existing fixture message'), `${kind}: refusal preserves current row`);

    for (const mode of ['malformed', 'unknown', 'refused', 'unavailable', 'network']) {
      await open(kind); await page.evaluate(mode => { window.fixtureMode = mode; }, mode);
      await send(`[sweep-test] ${mode}`);
      await page.waitForFunction(() => !document.querySelector('[data-msg-id^="tmp-"]'));
      check(await composer().inputValue() === `[sweep-test] ${mode}`, `${kind}/${mode}: draft retained`);
      check(await region().count() === 0, `${kind}/${mode}: no invented hold`);
      check((await writes()).length === 1, `${kind}/${mode}: no auto resend`);
    }
    await open(kind); await page.evaluate(() => { window.fixtureMode = 'refused'; });
    await page.locator('input[type="file"]').setInputFiles({ name: 'fixture-shapes.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=', 'base64') });
    await send('[sweep-test] media refusal');
    await page.waitForFunction(() => !document.querySelector('[data-msg-id^="tmp-"]'));
    check(await page.getByText('fixture-shapes.png', { exact: true }).count() > 0, `${kind}: refused media stays in draft`);
    check(await composer().inputValue() === '[sweep-test] media refusal', `${kind}: refused media caption retained`);
    await open(kind); await send('[sweep-test] held before read'); await region().waitFor();
    await page.evaluate(() => { window.fixtureDelayRead = true; }); await refresh();
    await page.waitForFunction(() => window.fixtureFinishRead);
    await send('[sweep-test] held after read'); await page.waitForFunction(() => document.querySelectorAll('[data-held-id]').length === 2);
    await page.evaluate(() => window.fixtureFinishRead());
    await page.evaluate(() => new Promise(requestAnimationFrame));
    check(await region().locator('article').count() === 2, `${kind}: stale read cannot erase acknowledged hold`);
    await open(kind); await page.evaluate(() => { window.fixtureDelaySend = true; });
    await send('[sweep-test] earlier'); await page.waitForFunction(() => window.fixtureFinishSend);
    check(await composer().isDisabled(), `${kind}: submitted draft locked during flight`);
    await page.evaluate(() => window.fixtureFinishSend()); await region().waitFor();
    check(await composer().inputValue() === '', `${kind}: delayed send clears its submitted draft`);
    check((await region().innerText()).includes('[sweep-test] earlier'), `${kind}: original text held`);
    await open(kind); await page.evaluate(() => { window.fixtureDelaySend = true; });
    await edit('[sweep-test] edit earlier'); await page.waitForFunction(() => window.fixtureFinishSend);
    check(await row().locator('input').isDisabled(), `${kind}: submitted edit locked during flight`);
    await click(row().getByRole('button', { name: 'Cancel', exact: true }));
    await page.evaluate(() => window.fixtureFinishSend()); await region().waitFor();
    check(await row().locator('input').count() === 0, `${kind}: delayed edit does not reopen cancelled editor`);
    check((await region().innerText()).includes('[sweep-test] edit earlier'), `${kind}: original edit held`);
    await open(kind); await page.evaluate(() => { window.fixtureMode = 'success'; });
    await send('[sweep-test] ordinary'); await page.locator('[data-msg-id="995"]').waitFor();
    check(await region().count() === 0 && await composer().inputValue() === '', `${kind}: ordinary delivery unchanged`);
    await open(kind); await page.evaluate(() => { window.fixtureDelaySend = true; });
    await send('[sweep-test] retired account'); await page.waitForFunction(() => window.fixtureFinishSend);
    await page.evaluate(() => window.fixtureAccount()); await page.evaluate(() => window.fixtureFinishSend());
    await page.evaluate(() => new Promise(requestAnimationFrame));
    check(await region().count() === 0, `${kind}: late old-account response ignored`);
  }
  await open('dm'); await page.evaluate(() => { window.fixtureDelaySend = true; });
  await send('[sweep-test] old thread'); await page.waitForFunction(() => window.fixtureFinishSend);
  await page.evaluate(() => window.fixtureThread('993')); await page.waitForFunction(() => window.fixtureCalls.some(c => c.params?.threadId === '993'));
  await composer().fill('[sweep-test] new thread'); await page.evaluate(() => window.fixtureFinishSend());
  await page.evaluate(() => new Promise(requestAnimationFrame));
  check(await region().count() === 0 && await composer().inputValue() === '[sweep-test] new thread', 'late old-thread receipt isolated');
  await open('dm'); await send('[sweep-test] private review'); await region().waitFor();
  await page.evaluate(() => { window.fixtureReadFailure = 403; }); await refresh(); await region().getByRole('status').waitFor();
  check(await region().locator('article').count() === 0, 'denied read removes cached private text');
  await open('room'); await send('[sweep-test] zqxv-canary-hold'); await region().waitFor();
  await page.setViewportSize({ width: 393, height: 852 });
  await page.screenshot({ path: '../output/playwright/platform-sweep-held-verse.png', fullPage: true });
  check(external === 0 && realApi === 0, 'no external or real API requests');
  check(errors.length === 0, 'no page runtime errors');
  return { checks, external, realApi, errors };
}
