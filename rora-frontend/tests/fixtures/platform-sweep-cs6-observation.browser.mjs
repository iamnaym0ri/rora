async page => {
  page.setDefaultTimeout(10000);
  const origin = 'http://127.0.0.1:4256', assertions = [], timings = [], errors = [];
  let external = 0, realApi = 0;
  const apiPaths = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; apiPaths.push(url.pathname); return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const check = (value, label) => { if (!value) throw Error(label); assertions.push(label); };
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const calls = () => page.evaluate(() => window.fixtureCalls);
  const mediaWrites = async () => (await calls()).filter(c => /\/uploads\/|send-staged/.test(c.url));
  const ready = () => page.getByRole('textbox', { name: 'Message', exact: true }).waitFor();
  const open = async width => {
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.setViewportSize({ width, height: 915 });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-observation.html?threadId=991`); await ready();
  };
  const attach = async () => {
    const bytes = await page.evaluate(() => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 8;
      canvas.getContext('2d').fillStyle = '#145faa'; canvas.getContext('2d').fillRect(0, 0, 8, 8);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await page.locator('body').ariaSnapshot();
    await page.locator('.main-chat-attach-input').setInputFiles({ name: 'shape.png', mimeType: 'image/png', buffer: Buffer.from(bytes, 'base64') });
    await page.getByRole('button', { name: 'Send message', exact: true }).waitFor();
  };
  for (const width of [1280, 412]) for (const outcome of ['stored', 'refused']) {
    await open(width); await page.evaluate(mode => { window.fixtureMode = mode; }, outcome);
    const text = `[sweep-test] local ${width} ${outcome}`;
    await page.getByRole('textbox', { name: 'Message', exact: true }).fill(text);
    await attach();
    await page.getByRole('listitem', { name: 'Attachment 1: shape.png', exact: true }).waitFor();
    check((await mediaWrites()).length === 0, `${width}/${outcome}: selection has no staging or scan request`);
    check(await page.evaluate(() => window.fixtureActions().length) === 0, 'selection has no immutable send operation');
    check(await page.locator('.main-chat-row').count() === 0, 'selection creates no published or pending row');
    const sentAt = await page.evaluate(() => performance.now());
    await click(page.getByRole('button', { name: 'Send message', exact: true }));
    await page.waitForFunction(() => Boolean(window.fixtureFinishStage));
    const optimistic = page.locator('.main-chat-row.is-pending');
    await optimistic.waitFor();
    const pendingId = await optimistic.getAttribute('data-message-id');
    check(await optimistic.getByText(text, { exact: true }).count() === 1, 'sender sees local pending text before upload response');
    check(await page.evaluate(() => window.fixtureState.rows.length) === 0, 'no submitted row before staging response');
    const journal = await page.evaluate(() => window.fixtureActions());
    check(journal.length === 1, 'one durable operation before upload finishes');
    const operation = journal[0].value.id;
    let requests = await mediaWrites();
    check(requests.length === 2 && requests[0].url.endsWith('/status') && !requests[1].url.endsWith('/status'), 'status read precedes first upload');
    check(requests.every(r => r.url.includes(operation)), 'upload and read use original operation ID');
    check(requests.every(r => !r.url.endsWith('send-staged')), 'no content submission until attachment storage response');
    await page.getByRole('textbox', { name: 'Message', exact: true }).fill('[sweep-test] separate later draft');
    timings.push({ width, outcome, sendToObservedPendingMs: await page.evaluate(() => performance.now()) - sentAt,
      interpretation: 'Local fixture wall time including automation; not scanner latency or recipient delivery.' });
    await page.evaluate(() => window.fixtureFinishStage());
    if (outcome === 'refused') {
      const failed = page.locator('.main-chat-row.is-failed'); await failed.waitFor();
      check(await failed.getAttribute('data-message-id') === pendingId, 'strict refusal replaces the original optimistic row in place');
      check((await failed.textContent()).includes('This file is too large to check.'), 'typed refusal copy is shown in place');
      check(await failed.getByRole('button', { name: 'Retry', exact: true }).count() === 0, 'no retry for definite file refusal');
      check((await mediaWrites()).length === 2, 'refusal causes neither commit nor automatic upload resend');
      check(await page.evaluate(() => window.fixtureState.rows.length) === 0, 'refusal creates no submitted server row');
      check(await page.evaluate(() => window.fixtureActions()[0].value.id) === operation, 'refusal keeps original operation and text');
      if (width === 412) await page.screenshot({ path: 'output/playwright/sweepcs6-refused.png' });
    } else {
      await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
      check(await optimistic.getAttribute('data-message-id') === pendingId, 'stored stage still shows original pending row until content receipt');
      check(await page.evaluate(() => window.fixtureState.rows.length) === 0, 'stored stage is not a content publication receipt');
      requests = await mediaWrites();
      check(requests.length === 3 && requests[2].url.endsWith('/send-staged') && requests[2].id === operation, 'one content submission uses original operation');
      check(requests[2].body.text === text, 'later typing cannot change submitted snapshot');
      await page.evaluate(() => window.fixtureFinishSend());
      await page.locator('[data-message-id="9901"]').waitFor();
      await page.waitForFunction(() => window.fixtureActions().length === 0);
      check(await page.locator('.main-chat-row').count() === 1, 'server receipt replaces optimistic copy without duplicate');
      check(await page.locator('.is-pending,.is-failed').count() === 0, 'confirmed checking receipt is not pending or locally failed');
      check(await page.getByRole('status').filter({ hasText: 'Checking media' }).count() === 1, 'server checking state has explicit sender status');
      check(await page.locator('[data-message-id="9901"] .main-chat-attachment-link:is(a,button),[data-message-id="9901"] video').count() === 0, 'checking projection has no media-opening control');
      if (width === 412) await page.screenshot({ path: 'output/playwright/sweepcs6-checking.png' });
      for (const [state, label] of [['awaiting_review', 'Awaiting review'], ['refused', 'Not delivered']]) {
        await page.evaluate(value => window.fixtureVerdict(value), state); await page.reload(); await ready();
        await page.getByRole('status').filter({ hasText: label }).waitFor();
        check((await mediaWrites()).length === 0, `${state}: reload reads existing receipt without another send`);
        check(await page.locator('[data-message-id="9901"]').count() === 1, `${state}: same server row carries decision`);
        check(await page.locator('[data-message-id="9901"] .main-chat-attachment-link:is(a,button),[data-message-id="9901"] video').count() === 0, `${state}: media remains unopened`);
      }
    }
    check(await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue() === '[sweep-test] separate later draft', 'late response and reload preserve newer draft');
    check(!(await calls()).some(c => /\/calls\/(create|join|token)/.test(c.url)), 'no call admission attempted');
  }
  check(errors.length === 0, 'no runtime errors'); check(external === 0, 'no external requests'); check(realApi === 0, `no real API requests: ${JSON.stringify(apiPaths)}`);
  const result = { proof: 'actual-component isolated fixture; HTTP/SDK doubles; no recipient/server/phone proof', checks: assertions.length, errors, external, realApi, timings, assertions };
  await page.evaluate(value => { window.fixtureResult = value; }, result);
  console.log(JSON.stringify(result));
}
