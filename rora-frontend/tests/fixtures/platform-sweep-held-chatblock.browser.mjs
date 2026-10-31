async page => {
  const origin = 'http://127.0.0.1:4233';
  let checks = 0, external = 0, realApi = 0;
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
  const composer = () => page.locator('.v-chat-compose input:not([type="file"])');
  const row = () => page.locator('.v-chat-list .v-chat-msg').filter({ has: page.getByText('Fixture sender', { exact: true }) }).first();
  const ready = async () => { await page.waitForFunction(() => window.fixtureCalls?.some(c => c.url === '/rora/main/held-text')); await row().waitFor(); };
  const open = async kind => {
    await page.evaluate(() => sessionStorage.clear());
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-chatblock.html?kind=${kind}`); if (kind === 'headless') await page.waitForFunction(() => window.fixtureRuntime?.messages.length === 1); else await ready();
  };
  const send = async text => { await composer().fill(text); await click(page.getByRole('button', { name: 'Send message', exact: true })); };
  const refresh = () => click(region().getByRole('button', { name: 'Check review status' }));
  const writes = () => page.evaluate(() => window.fixtureCalls.filter(c => c.method === 'patch' || /\/(dm\/message|chat\/send)$/.test(c.url)));
  const edit = async text => {
    await row().hover(); await click(row().locator('summary'));
    // The isolated shell can place this menu beneath its header. Exercise
    // the accessible keyboard path; this fixture does not certify touch.
    await page.locator('body').ariaSnapshot();
    await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'menuitem' && document.activeElement.textContent.includes('Reply'));
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
    if (!(await page.evaluate(() => document.activeElement?.textContent)).includes('Edit message')) throw Error('Edit menu keyboard focus');
    await page.keyboard.press('Enter');
    await row().locator('input').fill(text); await click(row().getByRole('button', { name: 'Save', exact: true }));
  };
  for (const kind of ['dm', 'room', 'channel']) {
    await open(kind);
    await send('[sweep-test] zqxv-canary-hold fixture'); await region().waitFor();
    check(await composer().inputValue() === '', `${kind}: held clears only submitted composer`);
    check(await page.locator('.v-chat-msg.is-justsent').count() === 0, `${kind}: no pending row`);
    check(await page.locator('.v-chat-msg').count() === 1, `${kind}: no delivered row`);
    const firstWrite = (await writes())[0];
    check((await writes()).length === 1 && firstWrite.credentials && firstWrite.csrfPresent, `${kind}: one write with cookie and CSRF`);
    check(await region().getByRole('link').getAttribute('href') === '/community-guidelines', `${kind}: fixed safe link`);
    check(!(await region().innerText()).includes('UNTRUSTED'), `${kind}: fixed copy`);
    await page.reload(); await ready(); await region().waitFor();
    check((await writes()).length === 0, `${kind}: reload reads only`);
    await page.evaluate(() => { window.fixtureReadFailure = 503; }); await refresh();
    await region().getByRole('status').waitFor();
    check(await region().locator('article').count() === 1, `${kind}: read outage keeps prior evidence`);
    await page.evaluate(() => { window.fixtureReadFailure = 0; window.fixtureDecide(true); }); await refresh();
    await page.waitForFunction(() => !document.querySelector('[data-held-id]'));
    check((await page.locator('.v-chat-msg').last().innerText()).includes('zqxv-canary-hold'), `${kind}: release comes from server rows`);

    await open(kind); await edit('[sweep-test] held edit'); await region().waitFor();
    check((await row().innerText()).includes('Existing fixture message'), `${kind}: held edit leaves original`);
    check(await row().locator('input').count() === 0, `${kind}: submitted edit closes`);
    check((await region().innerText()).includes('Your edit is waiting for review'), `${kind}: edit labeled`);
    await page.reload(); await ready(); await region().waitFor();
    check((await writes()).length === 0, `${kind}: held edit reload never replays`);
    await page.evaluate(() => window.fixtureDecide(false)); await refresh();
    await page.waitForFunction(() => !document.querySelector('[data-held-id]'));
    check((await row().innerText()).includes('Existing fixture message'), `${kind}: refusal preserves current row`);

    for (const mode of ['malformed', 'wrongKind', 'unknown', 'refused', 'unavailable', 'network']) {
      await open(kind); await page.evaluate(mode => { window.fixtureMode = mode; }, mode);
      await send(`[sweep-test] ${mode}`);
      await page.waitForFunction(() => !document.querySelector('.v-chat-msg.is-justsent'));
      check(await composer().inputValue() === `[sweep-test] ${mode}`, `${kind}/${mode}: draft retained`);
      check(await region().count() === 0, `${kind}/${mode}: no invented hold`);
      check((await writes()).length === 1, `${kind}/${mode}: no auto resend`);
    }
    for (const mode of ['refused', 'unavailable', 'network', 'malformed', 'unknown']) {
      await open(kind); await page.evaluate(mode => { window.fixtureMode = mode; }, mode);
      await edit(`[sweep-test] edit ${mode}`); await row().getByRole('alert').waitFor();
      check(await row().locator('input').inputValue() === `[sweep-test] edit ${mode}`, `${kind}/${mode}: edit draft retained`);
      check(await region().count() === 0 && (await writes()).length === 1, `${kind}/${mode}: no invented hold or replay`);
      check(await row().getByRole('link', { name: 'Community guidelines' }).getAttribute('href') === '/community-guidelines', `${kind}/${mode}: editor safe guidelines link`);
      if (mode === 'refused') check((await row().getByRole('alert').innerText()).startsWith("This message can't be sent"), `${kind}: fixed refusal copy`);
    }
    await open(kind); await page.evaluate(() => { window.fixtureMode = 'refused'; });
    await page.locator('input[type="file"]').setInputFiles({ name: 'fixture-shapes.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS8AAAAASUVORK5CYII=', 'base64') });
    await send('[sweep-test] media refusal');
    await page.waitForFunction(() => !document.querySelector('.v-chat-msg.is-justsent'));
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
    await row().locator('input').press('Escape');
    await page.evaluate(() => window.fixtureFinishSend()); await region().waitFor();
    check(await row().locator('input').count() === 0, `${kind}: delayed edit does not reopen cancelled editor`);
    check((await region().innerText()).includes('[sweep-test] edit earlier'), `${kind}: original edit held`);
    await open(kind); await page.evaluate(() => { window.fixtureMode = 'success'; });
    await send('[sweep-test] ordinary'); await page.getByText('[sweep-test] ordinary', { exact: true }).waitFor();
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
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.screenshot({ path: '../output/playwright/platform-sweep-held-chatblock.png', fullPage: true });
  await open('dm'); await page.evaluate(() => { window.fixtureDelaySend = true; });
  await edit('[sweep-test] old editor'); await page.waitForFunction(() => window.fixtureFinishSend);
  await page.evaluate(() => window.fixtureThread('993')); await row().waitFor();
  await composer().fill('[sweep-test] new thread during edit'); await page.evaluate(() => window.fixtureFinishSend());
  await page.evaluate(() => new Promise(requestAnimationFrame));
  check(await region().count() === 0 && await composer().inputValue() === '[sweep-test] new thread during edit', 'late edit cannot write to new conversation');
  await open('headless');
  const before = await page.evaluate(() => window.fixtureRuntime.messages.map(row => row.content));
  const heldEdit = await page.evaluate(() => window.fixtureRuntime.actions.editMessage('997', '[sweep-test] headless held'));
  check(heldEdit === false, 'headless held edit cannot claim saved');
  check(JSON.stringify(await page.evaluate(() => window.fixtureRuntime.messages.map(row => row.content))) === JSON.stringify(before), 'headless held edit does not project new text');
  await page.evaluate(() => { window.fixtureMode = 'success'; });
  check(await page.evaluate(() => window.fixtureRuntime.actions.editMessage('997', '[sweep-test] headless ordinary')) === true, 'headless ordinary edit unchanged');
  const calls = await page.evaluate(() => window.fixtureCalls.filter(c => c.method === 'patch'));
  check(calls.length === 2 && calls.every(c => c.credentials && c.csrfPresent), 'one headless write each with cookie and CSRF');
  check(external === 0 && realApi === 0, 'no external or real API requests');
  return { checks, external, realApi };
}
