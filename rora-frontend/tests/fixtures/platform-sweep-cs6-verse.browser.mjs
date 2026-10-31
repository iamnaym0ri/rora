async page => {
  const origin = 'http://127.0.0.1:4231', checks = [], errors = [], external = [], realApi = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    if (url.pathname === '/cs6-missing.png') return route.fulfill({ status: 404, body: '' });
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const check = (value, name) => { if (!value) throw Error(name); checks.push(name); };
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  for (const ui of ['phone', 'desktop']) for (const kind of ['dm', 'room']) {
    await page.evaluate(() => { sessionStorage.clear(); window.fixtureStore?.clear(); });
    await page.setViewportSize({ width: ui === 'phone' ? 412 : 1280, height: 915 });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-verse.html?cs6=1&ui=${ui}&kind=${kind}`);
    const row = id => page.locator(`[data-msg-id="${id}"]`), prefix = `${ui}/${kind}`;
    await row(900).waitFor();
    const composer = page.locator(ui === 'phone' ? '[data-role="phone-chat-composer"] textarea' : '.v-chat-compose input:not([type=file])');
    const activeReply = page.locator(ui === 'phone' ? '[data-role="phone-chat-replybar"]' : '.v-chat-replybar');
    const quote = row(908).locator(ui === 'phone' ? '.av-phone-chat-msg__quote' : '.v-chat-replyPreview');
    check(await page.evaluate(() => window.fixtureCs6.contract) === 'cs6-send-2026-10-31.3', `${prefix}: published fixture version`);
    const body = await page.locator('body').innerText();
    check(!/Checking media|Awaiting review|Not delivered|PRIVATE_REASON_NEVER_RENDER/.test(body), `${prefix}: no scan or private reason copy`);
    for (const [id, label] of [[900, 'checking'], [901, 'awaitingReview'], [902, 'released'], [906, 'normal']]) {
      check((await row(id).innerText()).includes(`[sweep-test] ${label} caption`), `${prefix}/${id}: ordinary content`);
      check(await row(id).locator('img').count() === 1 && await row(id).locator('summary').count() === 1, `${prefix}/${id}: ordinary media/actions`);
      check(!(await row(id).getAttribute('class')).includes('is-pending'), `${prefix}/${id}: committed not pending`);
      check(await row(id).getByRole('status').count() === 0, `${prefix}/${id}: no marker`);
    }
    await row(900).scrollIntoViewIfNeeded();
    await row(900).locator('[data-media-state="loading"]').waitFor();
    check(await row(900).locator('img[src*="media-unavailable"]').count() === 0, `${prefix}: held404 no unavailable image`);
    const frame = await row(900).locator('img').boundingBox();
    check(frame.width > 50 && frame.height > 50, `${prefix}: retained loading geometry`);
    for (const id of [903, 904, 905]) {
      check((await row(id).getByRole('status').innerText()).includes('This message was removed.'), `${prefix}/${id}: generic removal`);
      check(await row(id).locator('img,summary,input,textarea').count() === 0, `${prefix}/${id}: removed media/actions/editor absent`);
      check(!(await row(id).innerText()).includes('caption'), `${prefix}/${id}: removed caption hidden`);
      check(await row(id).locator('a[href="/community-guidelines"]').count() === (id === 903 ? 1 : 0), `${prefix}/${id}: public L2 link only`);
    }
    await row(901).hover(); await click(row(901).locator('summary'));
    await click(page.getByRole('menuitem', { name: 'Reply', exact: true }));
    await composer.fill('[sweep-test] newer composer retained');
    check((await activeReply.innerText()).includes('awaitingReview caption'), `${prefix}: original active reply`);
    check((await quote.innerText()).includes('awaitingReview caption'), `${prefix}: original quoted reply`);
    const drafts = await page.evaluate(() => window.fixtureStore.entries(999, 'draft:verse-').map(x => x.value));
    check(drafts.some(x => JSON.stringify(x).includes('901')), `${prefix}: reply identity durably retained`);
    if (ui === 'phone') {
      await click(row(901).getByRole('button', { name: 'Open image full screen' }));
      await page.getByRole('dialog', { name: 'Image viewer' }).waitFor();
    }
    await page.evaluate(() => { window.fixtureCs6.refuse(); window.fixtureCs6.refresh(); });
    await row(901).getByRole('status').waitFor();
    if (ui === 'phone') {
      await page.getByRole('dialog', { name: 'Image viewer' }).waitFor({ state: 'detached' });
      check(await page.locator('[data-role="phone-chat-lightbox"] img').count() === 0, `${prefix}: removed viewer closed`);
    }
    check((await activeReply.innerText()).includes('This message was removed.') && !(await activeReply.innerText()).includes('awaitingReview caption'), `${prefix}: active reply display scrubbed`);
    check((await quote.innerText()).includes('This message was removed.') && !(await quote.innerText()).includes('awaitingReview caption'), `${prefix}: existing reply display scrubbed`);
    check(await composer.inputValue() === '[sweep-test] newer composer retained', `${prefix}: newer composer retained`);
    check(await page.evaluate(() => window.fixtureStore.entries(999, 'draft:verse-').some(x => JSON.stringify(x.value).includes('901'))), `${prefix}: original reply identity retained after removal`);
    await page.evaluate(() => { window.fixtureCs6.release(); window.fixtureCs6.refresh(); });
    await page.waitForFunction(() => document.querySelector('[data-msg-id="900"] img')?.getAttribute('src')?.startsWith('data:image/png'));
    check(await row(900).getByRole('status').count() === 0 && await row(900).locator('summary').count() === 1, `${prefix}: released row stays ordinary`);
    await row(903).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `../output/playwright/cs6-verse-${ui}-${kind}.png` });
    check(await page.evaluate(() => window.fixtureCalls.filter(x => /\/(dm\/message|chat\/send)$/.test(x.url) || x.method === 'patch' || x.method === 'delete').length) === 0, `${prefix}: no content mutation or retry`);
  }
  check(errors.length === 0 && external.length === 0 && realApi.length === 0, 'zero runtime/external/real API requests');
  await page.evaluate(result => { window.fixtureResult = result; }, { assertions: checks.length, checks, errors, external, realApi });
}
