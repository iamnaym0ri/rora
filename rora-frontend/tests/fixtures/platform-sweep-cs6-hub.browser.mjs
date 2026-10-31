async page => {
  const origin = 'http://127.0.0.1:4241', checks = [], errors = [], external = [], realApi = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    if (url.pathname === '/cs6-hub.png') return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="140"><rect width="240" height="140" fill="#adc9b8"/><circle cx="120" cy="70" r="40" fill="#355e4b"/></svg>' });
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const check = (value, label) => { if (!value) throw Error(label); checks.push(label); };
  const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const click = async target => { await target.scrollIntoViewIfNeeded(); await page.locator('body').ariaSnapshot(); await target.click(); };
  for (const width of [412, 1280]) {
    await page.setViewportSize({ width, height: 915 });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-hub.html`);
    const row = n => page.locator(`[data-message-id="${id(n)}"]`);
    await row(2).locator('img').waitFor();
    await page.waitForFunction(() => window.fixtureHub?.access.previewState['00000000-0000-4000-8000-000000000101']?.status === 'error');
    check(await page.evaluate(() => window.fixtureHub.contract) === 'cs6-send-2026-10-31.3', `${width}: pinned contract`);
    for (const n of [1, 2, 3, 7, 10]) {
      check((await row(n).innerText()).includes(`caption ${n}`), `${width}/${n}: ordinary content`);
      check(await row(n).locator('summary').count() === 1, `${width}/${n}: ordinary actions`);
      check(await row(n).getByRole('status').count() === 0, `${width}/${n}: no scanner marker`);
    }
    check((await row(1).locator('.sbw-msg-media-placeholder').innerText()) === '', `${width}: held404 neutral image frame`);
    const frame = await row(1).locator('.sbw-msg-media-placeholder').boundingBox();
    check(frame.width > 100 && frame.height > 50, `${width}: retained media geometry`);
    check(await row(1).getByLabel('Retry image preview').count() === 0, `${width}: held404 no unavailable/retry marker`);
    check((await row(8).innerText()).includes('Image preview unavailable'), `${width}: ordinary404 stays generic unavailable`);
    check((await row(9).innerText()).includes('Image preview unavailable'), `${width}: held403 is not disguised as loading`);
    for (const n of [4, 5, 6]) {
      check((await row(n).innerText()).includes('This message was removed.'), `${width}/${n}: removed wording`);
      check(await row(n).locator('img,summary,input,textarea,button').count() === 0, `${width}/${n}: removed content/actions absent`);
      check(!(await row(n).innerText()).includes(`caption ${n}`), `${width}/${n}: removed caption absent`);
      check(await row(n).locator('a[href="/community-guidelines"]').count() === (n === 4 ? 1 : 0), `${width}/${n}: public L2 link only`);
    }
    check(!/private_fixture_reason|adult_policy_violation|checking|awaiting review|delivering/i.test(await page.locator('body').innerText()), `${width}: no scanner/private reason copy`);
    const initialReads = await page.evaluate(() => window.fixtureCalls.length);
    await page.evaluate(() => window.fixtureHub.refresh());
    check(await page.evaluate(() => window.fixtureCalls.length) === initialReads, `${width}: refresh does not spin preview requests`);
    await row(2).hover(); await click(row(2).locator('summary')); await click(page.getByRole('menuitem', { name: 'Reply', exact: true }));
    const composer = page.getByRole('textbox', { name: 'Message Local fixture' });
    await composer.fill('[sweep-test] newer draft');
    check((await page.locator('.sbw-composer-reply-text').innerText()).includes('caption 2'), `${width}: active reply source`);
    check((await row(20).innerText()).includes('caption 2'), `${width}: existing quote source`);
    await page.evaluate(() => window.fixtureHub.refuse());
    await row(2).getByRole('status').waitFor();
    check((await page.locator('.sbw-composer-reply-text').innerText()) === 'This message was removed.', `${width}: active reply scrubbed`);
    check((await row(20).innerText()).includes('This message was removed.') && !(await row(20).innerText()).includes('caption 2'), `${width}: existing quote scrubbed`);
    check(await composer.inputValue() === '[sweep-test] newer draft', `${width}: newer composer preserved`);
    check(await page.evaluate(() => window.fixtureHub.composer.replyToMessageId) === id(2), `${width}: reply identity preserved`);
    check(await page.evaluate(() => window.fixtureRevoked.length > 0 && !window.fixtureHub.access.previewState['00000000-0000-4000-8000-000000000102']), `${width}: removed preview revoked`);
    await page.evaluate(() => window.fixtureHub.release());
    await row(1).locator('img').waitFor();
    check(await page.evaluate(() => window.fixtureCalls.filter(call => call.url.includes('/00000000-0000-4000-8000-000000000101/access')).length) === 2, `${width}: release retries unavailable image once`);
    check(await row(1).getByRole('status').count() === 0, `${width}: released row ordinary`);
    check(await page.evaluate(() => window.fixtureCalls.every(call => call.method === 'get')), `${width}: read-only fixture transport`);
    await row(2).scrollIntoViewIfNeeded(); await page.screenshot({ path: `../output/playwright/cs6-hub-${width}.png` });
  }
  check(!errors.length && !external.length && !realApi.length, 'zero runtime/external/real API requests');
  await page.evaluate(result => { window.fixtureResult = result; }, { assertions: checks.length, checks, errors, external, realApi });
}
