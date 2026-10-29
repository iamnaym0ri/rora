async page => {
  const base = 'http://127.0.0.1:4193';
  const calls = [], external = [];
  let mode = 'unavailable';
  const receipt = { ok: true, reference: 'TD-0123456789', status: 'received', receivedAt: '2026-10-29T18:00:00Z', dueAt: '2026-10-31T18:00:00Z' };
  await page.context().unroute('**/*');
  await page.context().route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.hostname !== '127.0.0.1') { external.push(url.origin); return route.abort(); }
    if (url.pathname === '/rora/main/csrf') return route.fulfill({ json: { token: 'fixture-csrf-only' } });
    if (url.pathname.startsWith('/rora/main/legal/takedown-requests')) {
      calls.push({ path: url.pathname, body: req.postDataJSON(), csrfPresent: Boolean(req.headers()['x-csrf-token']) });
      if (mode === 'unavailable') return route.fulfill({ status: 503, json: { ok: false, code: 'takedown_unavailable' } });
      if (mode === 'missing' && url.pathname.endsWith('/lookup')) return route.fulfill({ status: 404, json: { ok: false, code: 'takedown_request_not_found' } });
      return route.fulfill({ status: url.pathname.endsWith('/lookup') ? 200 : 201, json: receipt });
    }
    if (url.pathname === '/rora/main/messages/send') return route.fulfill({ status: 422, json: { ok: false, code: 'content_refused', surface: 'main_dm', error: "This message can't be sent", guidelinesPath: '/community-guidelines' } });
    if (url.pathname === '/verses/aesthetic/posts/create') {
      const body = req.postData();
      const match = /name="meta"\r\n\r\n([^\r]+)/.exec(body);
      if (!match) throw Error('Reader multipart metadata absent');
      const meta = JSON.parse(match[1]);
      calls.push({ readerHeaderMatchesSavedKey: req.headers()['idempotency-key'] === meta.idempotencyKey, readerCaptionPreserved: meta.caption === '[sweep-test] benign Reader fixture' });
      return route.fulfill({ json: { postId: 999 } });
    }
    return route.continue();
  });
  await page.evaluate(() => sessionStorage.removeItem('rora:takedown:pending:v1'));
  await page.goto(`${base}/takedown-request`);
  await page.getByLabel('Content locations (one per line)').fill('https://app.rorasocial.com/s/sweep-test-benign-1');
  await page.locator('textarea[name=description]').fill('[sweep-test] benign fixture notice: a generated colour square.');
  await page.getByLabel('Safe contact email').fill('sweep-test@example.test');
  await page.getByLabel('Electronic signature').fill('Sweep Test Person');
  await page.getByRole('checkbox').check();
  await page.screenshot({ path: 'C:/rw/main-b4/output/playwright/platform-sweep-safety/form-390.png', fullPage: true });
  await page.getByRole('button', { name: 'Submit removal request' }).click();
  await page.getByText('We could not confirm your request.', { exact: false }).waitFor();
  if (calls.length !== 1 || !calls[0].csrfPresent) throw Error('Initial submission/CSRF mismatch');
  const original = JSON.stringify(calls[0].body);
  await page.reload();
  await page.getByRole('button', { name: 'Check and retry request' }).waitFor();
  if (await page.locator('textarea[name=description]').inputValue() !== JSON.parse(original).description) throw Error('Pending request lost on reload');
  if (!await page.locator('textarea[name=description]').isDisabled()) throw Error('Ambiguous request editable');
  mode = 'missing';
  await page.getByRole('button', { name: 'Check and retry request' }).click();
  await page.getByRole('heading', { name: 'Request received' }).waitFor();
  if (calls.length !== 3 || !calls[1].path.endsWith('/lookup') || JSON.stringify(calls[2].body) !== original) throw Error('Recovery did not use lookup then exact original');
  if (await page.evaluate(() => sessionStorage.getItem('rora:takedown:pending:v1')) !== null) throw Error('Personal notice retained after receipt');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  if (overflow) throw Error('Horizontal overflow');
  await page.screenshot({ path: 'C:/rw/main-b4/output/playwright/platform-sweep-safety/receipt-390.png', fullPage: true });

  // Actual shared axios interceptor + Reader request, with transport intercepted.
  const shared = await page.evaluate(async () => {
    const { default: http } = await import('/src/axios.jsx');
    const { createReaderWork } = await import('/src/blocks/features/reader/readerCreateRequest.js');
    await createReaderWork(http, { idempotencyKey: '2c9c1d2e-3f40-4a5b-8c6d-7e8f90a1b2c3', caption: '[sweep-test] benign Reader fixture', reader: { kind: 'work' } });
    try { await http.post('/rora/main/messages/send', { threadId: 1, text: '[sweep-test] zqxv-canary-refuse' }); }
    catch (error) { return { code: error.response.data.code, message: error.message }; }
  });
  if (shared.code !== 'content_refused' || shared.message !== "This message can't be sent") throw Error('Refusal not propagated');
  const notice = page.locator('[role="status"]').filter({ hasText: "This message can't be sent" });
  await notice.getByRole('link', { name: 'Community guidelines' }).click();
  await page.getByRole('heading', { name: 'Community guidelines', exact: true }).waitFor();
  const reader = calls.find(call => call.readerHeaderMatchesSavedKey !== undefined);
  if (!reader.readerHeaderMatchesSavedKey || !reader.readerCaptionPreserved) throw Error('Reader request identity mismatch');

  const gates = [];
  for (const state of ['birthday', 'consent', 'deletion']) {
    const context = await page.context().browser().newContext({ viewport: { width: 320, height: 760 } });
    try {
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.hostname !== '127.0.0.1') return route.abort();
        if (url.pathname === '/rora/main/me') return route.fulfill({ json: { user: { id: 900030, username: 'local_fixture', birthdayRequired: state === 'birthday' } } });
        if (url.pathname === '/rora/main/legal/consent-status') return route.fulfill({ json: { acceptedAll: state !== 'consent', pendingDeletion: state === 'deletion' ? { status: 'pending', requestedAt: '2026-10-29T00:00:00Z', purgeAfter: '2026-11-28T00:00:00Z' } : null } });
        if (url.pathname.startsWith('/rora/')) return route.fulfill({ json: {} });
        return route.continue();
      });
      const gated = await context.newPage();
      await gated.goto(`${base}/takedown-request`);
      await gated.getByLabel('Content locations (one per line)').waitFor();
      const overflow = await gated.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      if (overflow || await gated.locator('.main-shell-root, .main-settings-shell').count()) throw Error('Public form gate/overflow failure');
      gates.push({ state, formAvailable: true, protectedBackground: false, overflow });
    } finally { await context.close(); }
  }
  if (external.length) throw Error('External request attempted');
  return { proof: 'isolated browser fixture, no production writes', anonymous: true, csrfPresent: true, ambiguousReloadPreserved: true, lookupBeforeExactReplay: true, pendingClearedOnReceipt: true, reader, refusal: shared, gates, externalRequests: external.length };
}
