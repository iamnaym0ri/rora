async page => {
  const origin = 'http://127.0.0.1:4236';
  let checks = 0, external = 0, realApi = 0;
  const check = (ok, message) => { if (!ok) throw Error(message); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const held = () => page.getByRole('region', { name: 'Your comments waiting for review' });
  const ready = () => page.waitForFunction(() => window.fixtureModel?.loaded && !window.fixtureModel.heldText.loading);
  const open = async kind => {
    if (page.url().startsWith(origin)) await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-comments.html?kind=${kind}`); await ready();
  };
  await page.setViewportSize({ width: 412, height: 915 });
  for (const kind of ['reader', 'showcase_wall']) {
    await open(kind);
    await page.evaluate(() => { window.fixtureMode = 'lost'; });
    await click(page.locator('[data-comment-id="9997"]').getByRole('button', { name: 'Edit', exact: true }));
    await page.getByRole('textbox').fill('zqxv-canary-hold exact edit');
    await click(page.getByRole('button', { name: 'Update comment', exact: true }));
    await held().getByText('Your edit is waiting for review', { exact: true }).waitFor();
    const calls = await page.evaluate(() => window.fixtureCalls);
    const patch = calls.filter(call => call.method === 'patch');
    const get = calls.filter(call => call.url === '/rora/main/held-text/operation');
    check(patch.length === 1 && Boolean(patch[0].operationId), `${kind}: one keyed edit`);
    check(get.length === 1 && get[0].params.operationId === patch[0].operationId, `${kind}: exact lost-ACK operation lookup`);
    check(get[0].params.scope === `route:${kind === 'reader' ? 'reader' : 'showcase'}_comment PATCH /:id/${kind === 'reader' ? 'reader' : 'showcase'}/works/:workId/discussion/:commentId`, `${kind}: canonical namespace`);
    check(await page.evaluate(() => !Object.keys(window.fixtureModel.localMutations).length), `${kind}: accepted hold releases only matching edit intent`);
    check(await page.locator('[data-comment-id="9997"]').getByText('Existing fixture comment', { exact: true }).count() === 1, `${kind}: original remains visible`);
    await page.evaluate(() => { window.fixtureHeld[0].deliveryUnconfirmed = true; });
    await click(held().getByRole('button')); await ready();
    check(await held().getByText('Delivery could not be confirmed. Check the conversation before sending again.', { exact: true }).count() === 1, `${kind}: uncertain release copy`);
    check(!await held().getByText(/current comment is unchanged/).count(), `${kind}: no unwritten claim`);
    check(await page.evaluate(() => window.fixtureModel.heldText.items[0].operation.id === window.fixtureHeld[0].operation.id), `${kind}: operation retained in view`);
    await page.reload(); await ready();
    check(await page.evaluate(() => window.fixtureCalls.every(call => call.method === 'get')), `${kind}: reload never replays`);
  }
  await open('reader');
  await page.evaluate(() => {
    const base = { surface: 'reader_comment', target: { type: 'reader_work', id: '9998' }, context: { verseId: '9999', workId: '9998' }, kind: 'create', text: 'zqxv-canary-hold paged', state: 'held', createdAt: '2026-10-30T12:00:00Z' };
    const rows = Array.from({ length: 61 }, (_, index) => ({ ...base, heldId: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}` }));
    window.fixturePages = { first: { ok: true, items: rows.slice(0, 60), nextCursor: 'older' }, older: { ok: true, items: rows.slice(60), nextCursor: null } };
    window.fixtureCalls = []; void window.fixtureModel.heldText.refresh();
  });
  await page.waitForFunction(() => window.fixtureModel.heldText.items.length === 61);
  check(await held().locator('[data-held-id]').count() === 61, 'pages beyond50 and ties render completely');
  check(await page.evaluate(() => window.fixtureCalls.filter(call => call.url === '/rora/main/held-text').length) === 2, 'two pages only');
  check(await page.evaluate(() => window.fixtureCalls.every(call => call.params?.verseId === '9999' && call.params?.workId === '9998')), 'context on every page');
  await page.evaluate(() => { window.fixturePages.older = { ok: true, items: [], nextCursor: 'older' }; });
  await click(held().getByRole('button')); await ready();
  check(await held().getByRole('status').count() === 1, 'loop shown as unavailable');
  check(await held().locator('[data-held-id]').count() === 61, 'partial chain cannot erase old view');
  check(await page.evaluate(() => window.fixtureCalls.every(call => call.method === 'get')), 'pagination failure never posts');
  for (const mode of ['lost-unresolved', 'lost-normal']) {
    await open('reader');
    await page.evaluate(mode => { window.fixtureMode = mode; }, mode);
    await click(page.locator('[data-comment-id="9997"]').getByRole('button', { name: 'Edit', exact: true }));
    await page.getByRole('textbox').fill('zqxv-canary-hold terminal');
    await click(page.getByRole('button', { name: 'Update comment', exact: true }));
    await page.waitForFunction(() => window.fixtureModel.localMutations['9997']?.failed);
    check(await page.evaluate(() => window.fixtureModel.localMutations['9997'].text) === 'zqxv-canary-hold terminal', `${mode}: original text kept`);
    check(await page.evaluate(() => window.fixtureCalls.filter(call => call.method === 'patch').length) === 1, `${mode}: no replay after lost answer`);
    await page.evaluate(() => { window.fixtureRows[0] = { ...window.fixtureRows[0], text: 'A later ordinary edit', body: 'A later ordinary edit', editedAt: '2026-10-30T14:00:00Z' }; });
    await click(page.getByRole('button', { name: 'Check status', exact: true }));
    await page.waitForFunction(() => window.fixtureModel.rows[0].text === 'A later ordinary edit');
    check(await page.evaluate(() => window.fixtureCalls.filter(call => call.method === 'patch').length) === 1, `${mode}: Check remains read-only`);
    check(await page.evaluate(() => window.fixtureModel.rows[0].text) === 'A later ordinary edit', `${mode}: newer edit never overwritten`);
    check(await page.evaluate(() => Boolean(window.fixtureModel.localMutations['9997'].operationScope)), `${mode}: exact operation kept`);
    await page.reload(); await ready();
    check(await page.evaluate(() => window.fixtureModel.localMutations['9997'].text) === 'zqxv-canary-hold terminal', `${mode}: durable evidence survives reload`);
    check(await page.evaluate(() => window.fixtureCalls.every(call => call.method === 'get')), `${mode}: reload never replays`);
  }
  for (const kind of ['reader', 'showcase_wall']) {
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-comments.html?kind=${kind}&presentation=native`);
    await page.getByRole('textbox', { name: 'Add to the discussion' }).waitFor();
    await page.evaluate(() => { window.fixtureMode = 'lost'; });
    await click(page.getByRole('button', { name: 'Edit', exact: true }));
    await page.getByRole('textbox', { name: 'Edit comment' }).fill('zqxv-canary-hold native');
    await click(page.getByRole('button', { name: 'Update comment', exact: true }));
    await held().getByText('Your edit is waiting for review', { exact: true }).waitFor();
    check(await held().getByText('zqxv-canary-hold native', { exact: true }).count() === 1, `${kind}: actual native discussion renders recovered hold`);
    check(await page.getByText('Existing fixture comment', { exact: true }).count() === 1, `${kind}: native original retained`);
    check(await page.evaluate(() => window.fixtureCalls.filter(call => call.method === 'patch').length) === 1, `${kind}: native one write`);
  }
  await page.screenshot({ path: 'output/playwright/sweep-held-v5.png' });
  check(external === 0 && realApi === 0, 'no external or real API calls');
  return { checks, external, realApi };
}
