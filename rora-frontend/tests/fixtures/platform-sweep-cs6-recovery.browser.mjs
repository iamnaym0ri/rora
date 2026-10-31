async page => {
  const origin = 'http://127.0.0.1:4256', checks = [], errors = [];
  let external = 0, realApi = 0;
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const check = (value, name) => { if (!value) throw Error(name); checks.push(name); };
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const calls = () => page.evaluate(() => window.fixtureCalls);
  const bytes = async () => page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 8;
    canvas.getContext('2d').fillStyle = '#145faa'; canvas.getContext('2d').fillRect(0, 0, 8, 8);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const pick = async selector => {
    await page.locator('body').ariaSnapshot();
    await page.locator(selector).setInputFiles({ name: 'shape.png', mimeType: 'image/png', buffer: Buffer.from(await bytes(), 'base64') });
  };
  for (const width of [1280, 412]) for (const mode of ['older', 'released', 'missing', 'denied', 'retired']) {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs6-observation.html?threadId=991`);
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.setViewportSize({ width, height: 915 });
    await page.evaluate(() => {
      const old = { id: '9901', threadId: '991', senderId: 999, body: '[sweep-test] old failed attachment',
        createdAt: '2026-10-31T01:00:00.123456Z', attachments: [{ name: 'shape.png', type: 'image/png', url: `${location.origin}/tests/fixtures/cs1-shape.svg` }],
        _moderation: { admission: { state: 'failed' } } };
      const newer = { id: '9999', threadId: '991', senderId: 998, body: '[sweep-test] newer history anchor', createdAt: '2026-10-31T01:00:00.123457Z' };
      sessionStorage.setItem('cs6-server', JSON.stringify({ rows: [old, newer], stages: {}, receipts: { original: { payload: old } } }));
    });
    await page.reload();
    const box = page.getByRole('textbox', { name: 'Message', exact: true }); await box.waitFor();
    await box.fill('[sweep-test] unrelated new draft');
    await page.evaluate(mode => { window.fixtureRetryHistory = mode; }, mode);
    const old = page.locator('[data-message-id="9901"]');
    await click(old.getByRole('button', { name: 'Retry', exact: true }));
    if (mode === 'older') {
      await page.locator('[data-scan-retry-picker]').waitFor({ state: 'attached' });
      const reads = (await calls()).filter(c => c.params?.limit === 200);
      check(reads.length === 2, `${width}: bounded history retry uses two reads`);
      check(reads[1].params.before === '2026-10-31T01:00:00.123457Z|9999', 'nearest loaded anchor keeps microsecond precision');
      check(reads.every(c => !c.params.since), 'retry reads never change delivery cursor');
      check(!(await calls()).some(c => c.url.includes('/uploads/')), 'no upload before fresh failed row and file choice');
      await pick('[data-scan-retry-picker]');
      await page.waitForFunction(() => Boolean(window.fixtureFinishStage));
      await page.evaluate(() => window.fixtureFinishStage());
      await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
      check(!(await calls()).some(c => c.method === 'delete'), 'old copy kept until replacement receipt');
      await page.evaluate(() => window.fixtureFinishSend());
      await old.waitFor({ state: 'hidden' });
      const requests = await calls(), send = requests.filter(c => c.url.endsWith('send-staged'));
      check(send.length === 1 && Boolean(send[0].id), 'one new reliable operation for old message');
      check(requests.filter(c => c.method === 'delete').length === 1, 'failed copy removed once after acknowledgment');
      check(await box.inputValue() === '[sweep-test] unrelated new draft', 'retry preserves current composer');
      check(await page.evaluate(() => window.fixtureActions().length) === 0, 'replacement journal settles');
      if (width === 412) await page.screenshot({ path: 'output/playwright/cs6-old-history.png' });
    } else {
      await page.waitForFunction(() => window.fixtureCalls.some(c => c.params?.limit === 200));
      if (mode !== 'denied') await page.waitForFunction(() => window.fixtureCalls.filter(c => c.params?.limit === 200).length === 2);
      check(!await page.locator('[data-scan-retry-picker]').count(), `${width}/${mode}: no file selection after unverified state`);
      check(!(await calls()).some(c => /\/uploads\/|send-staged/.test(c.url) || c.method === 'delete'), `${width}/${mode}: no upload, send or cleanup`);
      check(await page.evaluate(() => window.fixtureActions().length) === 0, `${width}/${mode}: no replacement operation`);
      check(await box.inputValue() === '[sweep-test] unrelated new draft', `${width}/${mode}: composer retained`);
    }
  }
  for (const width of [1280, 412]) for (const definite of [true, false]) {
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.setViewportSize({ width, height: 915 });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-lookinto.html`);
    await click(page.getByRole('button', { name: 'Look Into', exact: true }));
    await click(page.getByRole('button', { name: /^F Fixture DM Fixture peer/ }));
    if (width === 412) await click(page.getByRole('option', { name: 'Fixture peer', exact: true }));
    const box = page.getByRole('textbox', { name: 'Message', exact: true }); await box.waitFor();
    await page.evaluate(definite => { window.fixtureFileCode = 'invalid_media_bytes'; window.fixtureFileDefinite = definite; }, definite);
    await box.fill('[sweep-test] original saved native text'); await pick('.main-chat-attach-input');
    await click(page.getByRole('button', { name: 'Send message', exact: true }));
    const entry = page.locator('[data-native-submission]');
    await entry.getByRole('status').getByText(definite ? 'This message was removed.' : "this file can't be used", { exact: true }).waitFor();
    const saved = await page.evaluate(() => window.fixtureStore.entries(999, 'action:message:native:')[0].value);
    check(saved.snapshot.fields.text === '[sweep-test] original saved native text', 'native exact journal text preserved');
    check(saved.stopped && saved.state === (definite ? 'failed' : 'unknown'), 'definite removal distinct from uncertain attempt');
    check(await entry.locator('img,video,a').count() === 0, 'refused native has no preview or reason link');
    check(await entry.getByRole('button', { name: /Retry/ }).count() === 0, 'refused native has no Retry');
    check(await entry.getByText('[sweep-test] original saved native text', { exact: true }).count() === (definite ? 0 : 1), 'definite removal hides original body; uncertain draft retains it');
    check((await calls()).filter(c => c.url.includes('/uploads/') && !c.url.endsWith('/status')).length === 1, 'one native upload attempt');
    check(!(await calls()).some(c => c.url.endsWith('/send')), 'refused native never submitted');
    if (definite) check(await entry.getByRole('button').count() === 0, 'generic removal has no alternate resend or report control');
    else {
      await click(entry.getByRole('button', { name: 'Check delivery', exact: true }));
      check((await calls()).filter(c => c.url.includes('/uploads/') && !c.url.endsWith('/status')).length === 1, 'uncertain outcome can be read without resending');
    }
    if (width === 412 && definite) await page.screenshot({ path: 'output/playwright/cs6-native-removal.png' });
    await page.reload();
    await click(page.getByRole('button', { name: 'Look Into', exact: true }));
    await click(page.getByRole('button', { name: /^F Fixture DM Fixture peer/ }));
    if (width === 412) await click(page.getByRole('option', { name: 'Fixture peer', exact: true }));
    await entry.getByRole('status').getByText(definite ? 'This message was removed.' : "this file can't be used", { exact: true }).waitFor();
    check(!(await calls()).some(c => c.url.includes('/uploads/') || c.url.endsWith('/send')), 'reload has no automatic native resend');
    check((await page.evaluate(() => window.fixtureStore.entries(999, 'action:message:native:')[0].value.id)) === saved.id, 'reload retains original native identity');
  }
  check(errors.length === 0, `no runtime errors: ${errors.join(';')}`);
  check(external === 0 && realApi === 0, 'no external or real API requests');
  await page.evaluate(result => { window.fixtureResult = result; }, { checks, assertions: checks.length, errors, external, realApi });
}
