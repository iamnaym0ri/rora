async page => {
  const origin = 'http://127.0.0.1:4256', checks = [], errors = [];
  let external = 0, realApi = 0;
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname.endsWith('/cs6-missing.png')) return route.fulfill({ status: 404, body: '' });
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const check = (value, name) => { if (!value) throw Error(name); checks.push(name); };
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const open = async (width, surface) => {
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.setViewportSize({ width, height: 915 });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-lookinto.html?cs6=1`);
    await click(page.getByRole('button', { name: 'Look Into', exact: true }));
    await click(page.getByRole('button', { name: surface === 'dm' ? /^F Fixture DM Fixture peer/ : /^Fixture Hub # general/ }));
    if (width === 412) await click(page.getByRole('option', { name: surface === 'dm' ? 'Fixture peer' : '# general', exact: true }));
    const ids = await page.evaluate(() => window.fixtureCs6.ids);
    await page.locator(`[data-message-id="${ids[0]}"]`).waitFor();
    return index => page.locator(`[data-message-id="${ids[index]}"]`);
  };
  for (const width of [1280, 412]) for (const surface of ['dm', 'channel']) {
    const row = await open(width, surface), prefix = `${width}/${surface}`;
    const body = await page.locator('body').innerText();
    check(!/Checking media|Awaiting review|Not delivered|PRIVATE_REASON_NEVER_RENDER/.test(body), `${prefix}: no scan labels or private reasons`);
    for (const index of [0, 1, 2]) {
      check(!(await row(index).getAttribute('class') || '').includes('is-pending'), `${prefix}/${index}: committed row not pending`);
      check(await row(index).locator('.main-chat-text').count() === 1, `${prefix}/${index}: ordinary text`);
      check(await row(index).locator('.main-chat-media').count() === 1, `${prefix}/${index}: ordinary media`);
      check(await row(index).locator('summary').count() === 1, `${prefix}/${index}: ordinary actions`);
      check(await row(index).getByRole('status').count() === 0, `${prefix}/${index}: no delivery marker`);
    }
    await row(0).locator('[data-media-state="loading"]').waitFor();
    check(await row(0).locator('img[src*="media-unavailable"]').count() === 0, `${prefix}: held 404 retains loading frame`);
    const frame = await row(0).locator('[data-media-state="loading"]').boundingBox();
    check(frame.width >= 100 && frame.height >= 100, `${prefix}: loading frame is visible`);
    for (const index of [3, 4, 5]) {
      check((await row(index).getByRole('status').innerText()).includes('This message was removed.'), `${prefix}/${index}: ordinary removal`);
      check(await row(index).locator('.main-chat-text,.main-chat-media,.main-chat-reply-preview,summary,textarea').count() === 0, `${prefix}/${index}: no content, preview, edit or copy/save/reply actions`);
      check(await row(index).locator('a[href="/community-guidelines"]').count() === (index === 3 ? 1 : 0), `${prefix}/${index}: only public L2 reason links guidelines`);
      check(await row(index).getByRole('button').count() === 0, `${prefix}/${index}: no resend or mutation control`);
    }
    check(await row(6).locator('.main-chat-text').count() === 1, `${prefix}: ordinary peer row unchanged`);
    if (surface === 'dm') check((await row(7).locator('.main-chat-reply-preview').innerText()).includes('This message was removed.'), `${prefix}: reply cannot quote removed body`);
    const box = page.getByRole('textbox', { name: 'Message', exact: true });
    await box.fill('[sweep-test] newer composer kept');
    if (width === 412) await click(row(1).locator('.main-chat-text'));
    else await row(1).hover();
    await click(row(1).locator('summary'));
    await click(row(1).getByRole('menuitem', { name: 'Reply', exact: true }));
    await click(row(1).locator('.main-chat-attachment-link.is-image'));
    await page.getByRole('dialog').waitFor();
    await page.evaluate(() => window.fixtureCs6.refuse());
    await row(1).getByRole('status').getByText('This message was removed.', { exact: true }).waitFor();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    check(await row(1).locator('.main-chat-media,summary').count() === 0, `${prefix}: later removal revokes rendered actions/media`);
    check(await box.inputValue() === '[sweep-test] newer composer kept', `${prefix}: newer draft preserved`);
    check(!(await page.locator('body').innerText()).includes('[sweep-test] awaitingReview text'), `${prefix}: active reply preview no longer leaks removed text`);
    check(!(await page.evaluate(() => window.fixtureCalls)).some(call => call.method !== 'get' && !call.url.endsWith('/read') && !call.url.endsWith('/usage/heartbeat')), `${prefix}: no content mutation (read/usage hooks mocked)`);
    check(await page.evaluate(() => window.fixtureStore.entries(999, 'action:').length) === 0, `${prefix}: no send operation created`);
    if (width === 412) await page.screenshot({ path: `output/playwright/cs6-lookinto-${surface}.png` });
  }
  check(errors.length === 0, `no runtime errors: ${errors.join(';')}`);
  check(external === 0 && realApi === 0, 'no external or real API requests');
  await page.evaluate(result => { window.fixtureResult = result; }, { assertions: checks.length, checks, errors, external, realApi });
}
