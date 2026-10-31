async page => {
  const origin = 'http://127.0.0.1:41607', checks = [], errors = [];
  let external = 0, realApi = 0;
  page.setDefaultTimeout(10000);
  // File selection uses setInputFiles with benign bytes. Suppress the OS modal
  // that pauses the CLI runner; this fixture does not certify native pickers.
  await page.addInitScript(() => {
    const click = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () {
      if (this.dataset.nativeScanRetryPicker) return;
      return click.call(this);
    };
  });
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
  const old = () => page.locator('[data-message-id="33333333-3333-4333-8333-333333333333"]');
  const open = async width => {
    await click(page.getByRole('button', { name: 'Look Into', exact: true }));
    await click(page.getByRole('button', { name: /^F Fixture DM Fixture peer/ }));
    if (width === 412) await click(page.getByRole('option', { name: 'Fixture peer', exact: true }));
    await page.getByRole('textbox', { name: 'Message', exact: true }).waitFor();
  };
  const reset = async width => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-native-retry.html`);
    await page.waitForFunction(() => Boolean(window.fixtureState));
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.setViewportSize({ width, height: 915 }); await page.reload(); await open(width);
  };
  const switchToHub = async width => {
    if (width === 412) await click(page.getByRole('button', { name: 'Back to conversations', exact: true }));
    await click(page.getByRole('button', { name: /^Fixture Hub # general/ }));
    if (width === 412) await click(page.getByRole('option', { name: '# general', exact: true }));
    await page.getByRole('textbox', { name: 'Message', exact: true }).waitFor();
  };
  const returnToDm = async width => {
    if (width === 412) await click(page.getByRole('button', { name: 'Back to conversations', exact: true }));
    await open(width);
  };
  const pick = async (selector, name = 'shape.png') => {
    const data = await page.evaluate(() => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 8;
      const context = canvas.getContext('2d'); context.fillStyle = '#145faa'; context.fillRect(0, 0, 8, 8);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await page.locator('body').ariaSnapshot();
    await page.locator(selector).setInputFiles({ name, mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  };
  const operationWrites = rows => rows.filter(row => row.url.includes('/look-into/operations/') && row.url.endsWith('/send'));
  for (const width of [1280, 412]) {
    await reset(width);
    const box = page.getByRole('textbox', { name: 'Message', exact: true }); await box.fill('[sweep-test] separate composer');
    check(await old().getByText("Couldn't be sent", { exact: true }).count() === 1, `${width}: terminal failure is in place`);
    check(await old().locator('img,video,a').count() === 0, `${width}: failed media never fetched/rendered`);
    if (width === 412) await page.screenshot({ path: 'output/playwright/native-retry-failure.png' });
    await page.evaluate(() => { window.fixtureHoldStage = true; window.fixtureHoldSend = true; });
    await click(old().getByRole('button', { name: 'Retry', exact: true }));
    await pick('[data-native-scan-retry-picker]');
    await page.waitForFunction(() => Boolean(window.fixtureFinishStage));
    check(await old().getByRole('button', { name: 'Retry', exact: true }).isDisabled(), `${width}: double Retry blocked`);
    check(await page.evaluate(() => window.fixtureStore.entries(999, 'action:message:native:').length) === 1, `${width}: durable replacement before upload`);
    check(!(await calls()).some(row => row.method === 'delete'), `${width}: original remains before receipt`);
    await page.evaluate(() => window.fixtureFinishStage());
    await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
    check(!(await calls()).some(row => row.method === 'delete'), `${width}: original remains during send`);
    await page.evaluate(() => window.fixtureFinishSend()); await old().waitFor({ state: 'hidden' });
    check(operationWrites(await calls()).length === 1, `${width}: one NEW native operation`);
    check(await page.evaluate(() => window.fixtureDeleteHadReceipt), `${width}: replacement receipt before DELETE`);
    check(await page.evaluate(() => window.fixtureStore.entries(999, 'action:message:native:').length + window.fixtureStore.entries(999, 'native-media-retry:').length) === 0, `${width}: cleanup durable`);
    check(await box.inputValue() === '[sweep-test] separate composer', `${width}: current draft untouched`);
    check(!(await calls()).some(row => /\/rora\/main\/(actions|messages\/\d)/.test(row.url)), `${width}: no Main identity route`);
    if (width === 412) await page.screenshot({ path: 'output/playwright/native-retry-success.png' });

    for (const mode of ['denied', 'changed', 'missing', 'human', 'retired']) {
      await reset(width); await box.fill('[sweep-test] keep draft');
      await page.evaluate(mode => { window.fixtureRecoveryMode = mode; }, mode);
      await click(old().getByRole('button', { name: 'Retry', exact: true }));
      await page.waitForFunction(() => window.fixtureCalls.some(row => row.url === '/verses/dm/messages'));
      await old().getByRole('button', { name: 'Retry', exact: true }).waitFor();
      check(await page.locator('[data-native-scan-retry-picker]').count() === 0, `${width}/${mode}: no file request`);
      check(!(await calls()).some(row => row.url.includes('/uploads/') || row.url.endsWith('/send') || row.method === 'delete'), `${width}/${mode}: no mutation`);
      if (mode !== 'retired') check(await box.inputValue() === '[sweep-test] keep draft', `${width}/${mode}: draft retained`);
    }
    await reset(width);
    await click(old().getByRole('button', { name: 'Remove', exact: true })); await old().waitFor({ state: 'hidden' });
    check(!(await calls()).some(row => row.url.includes('/uploads/') || row.url.endsWith('/send')), `${width}: Remove never sends`);

    for (const mode of ['lostSend', 'lostDelete']) {
      await reset(width); await box.fill('[sweep-test] retained across reload');
      await page.evaluate(mode => { window.fixtureRecoveryMode = mode; }, mode);
      await click(old().getByRole('button', { name: 'Retry', exact: true })); await pick('[data-native-scan-retry-picker]');
      await page.waitForFunction(() => Object.keys(window.fixtureState.operations).length === 1);
      await page.waitForFunction(() => window.fixtureStore.entries(999, 'action:message:native:')[0]?.value.state !== 'sending');
      const id = await page.evaluate(() => window.fixtureStore.entries(999, 'action:message:native:')[0].value.id);
      await page.reload(); await open(width);
      check(operationWrites(await calls()).length === 0, `${width}/${mode}: reload never resends`);
      if (mode === 'lostSend') {
        // Even an explicit retry is status-first and cannot resend after a lost acknowledgment.
        await page.evaluate(() => { window.fixtureRecoveryMode = 'unknown'; });
        await click(page.locator('[data-native-submission]').getByRole('button', { name: 'Retry', exact: true }));
        await page.waitForFunction(() => window.fixtureCalls.some(row => row.url.endsWith('/status')));
        check(operationWrites(await calls()).length === 0, `${width}: unknown status does not resend`);
        await page.evaluate(() => { window.fixtureRecoveryMode = 'success'; });
        await click(page.locator('[data-native-submission]').getByRole('button', { name: 'Retry', exact: true }));
      } else await click(old().getByRole('button', { name: 'Finish removal', exact: true }));
      await old().waitFor({ state: 'hidden' });
      check(operationWrites(await calls()).length === 0, `${width}/${mode}: receipt recovery deletes only`);
      check(await page.evaluate(() => Object.keys(window.fixtureState.operations)[0]) === id, `${width}/${mode}: exact identity retained`);
      check(await box.inputValue() === '[sweep-test] retained across reload', `${width}/${mode}: reload preserves draft`);
    }
    await reset(width);
    await click(old().getByRole('button', { name: 'Retry', exact: true })); await pick('[data-native-scan-retry-picker]', 'different.png');
    await page.getByText('Select the original attachments to retry this message.', { exact: true }).waitFor();
    check(operationWrites(await calls()).length === 0, `${width}: wrong selection never sent`);
    await click(old().getByRole('button', { name: 'Retry', exact: true }));
    await page.locator('[data-native-scan-retry-picker]').waitFor({ state: 'attached' });
    await page.evaluate(() => { window.fixtureRecoveryMode = 'changed'; });
    await pick('[data-native-scan-retry-picker]');
    await page.getByText("This message couldn't be checked. Refresh the conversation before retrying.", { exact: true }).waitFor();
    check(operationWrites(await calls()).length === 0, `${width}: changed while picker open never sent`);

    await reset(width); await page.evaluate(() => { window.fixtureHoldSend = true; });
    await click(old().getByRole('button', { name: 'Retry', exact: true })); await pick('[data-native-scan-retry-picker]');
    await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
    await switchToHub(width);
    await page.evaluate(() => window.fixtureFinishSend());
    await page.waitForFunction(() => window.fixtureStore.entries(999, 'native-media-retry:').length === 1);
    check(!(await calls()).some(row => row.method === 'delete'), `${width}: late receipt saves cleanup without deleting after navigation`);
    await returnToDm(width);
    await click(old().getByRole('button', { name: 'Finish removal', exact: true })); await old().waitFor({ state: 'hidden' });
    check(operationWrites(await calls()).length === 1, `${width}: returning finishes cleanup without another send`);

    await reset(width); await box.fill('[sweep-test] original to retry with retained bytes');
    await pick('.main-chat-attach-input'); await click(page.getByRole('button', { name: 'Send message', exact: true }));
    await page.waitForFunction(() => Object.keys(window.fixtureState.operations).length === 1 && window.fixtureStore.entries(999, 'action:message:native:').length === 0);
    const sentId = await page.evaluate(() => {
      const row = window.fixtureState.rows.at(-1); row._moderation.admission.state = 'failed'; return row.id;
    });
    await switchToHub(width); await returnToDm(width);
    const sent = page.locator(`[data-message-id="${sentId}"]`); await sent.getByText("Couldn't be sent", { exact: true }).waitFor();
    await box.fill('[sweep-test] later untouched draft');
    await click(sent.getByRole('button', { name: 'Retry', exact: true })); await sent.waitFor({ state: 'hidden' });
    check(await page.locator('[data-native-scan-retry-picker]').count() === 0, `${width}: retained bytes require no reselection`);
    check(operationWrites(await calls()).length === 2, `${width}: terminal retry mints a distinct operation`);
    check(await page.evaluate(() => new Set(Object.keys(window.fixtureState.operations)).size) === 2, `${width}: original and replacement UUIDs distinct`);
    check(await box.inputValue() === '[sweep-test] later untouched draft', `${width}: retained-byte retry preserves composer`);
  }
  check(errors.length === 0, `no runtime errors: ${errors.join(';')}`);
  check(external === 0 && realApi === 0, 'no external or real API traffic');
  await page.evaluate(result => { window.fixtureResult = result; }, { checks, assertions: checks.length, errors, external, realApi });
}
