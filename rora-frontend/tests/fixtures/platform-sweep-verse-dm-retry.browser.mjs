async page => {
  const origin = 'http://127.0.0.1:41608', checks = [], errors = [];
  let external = 0, realApi = 0;
  page.setDefaultTimeout(10000);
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
  const source = '33333333-3333-4333-8333-333333333333', thread = '11111111-1111-4111-8111-111111111111';
  const check = (value, name) => { if (!value) throw Error(name); checks.push(name); };
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const old = () => page.locator(`[data-msg-id="${source}"]`);
  const recovery = () => page.locator(`[data-native-recovery="${source}"]`);
  const composer = ui => page.locator(ui === 'phone' ? '[data-role="phone-chat-composer"] textarea' : '.v-chat-compose input:not([type=file])');
  const calls = () => page.evaluate(() => window.fixtureCalls);
  const writes = rows => rows.filter(row => row.url.includes('/look-into/operations/') && row.url.endsWith('/send'));
  const reset = async ui => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-verse-dm-retry.html?nativeRecovery=1&ui=${ui}&kind=dm`);
    await page.waitForFunction(() => Boolean(window.fixtureState));
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.setViewportSize({ width: ui === 'phone' ? 412 : 1280, height: 915 }); await page.reload();
    await old().waitFor(); await composer(ui).waitFor();
  };
  const pick = async (name = 'shape.png', colour = '#145faa', selector = '[data-native-scan-retry-picker]') => {
    const data = await page.evaluate(colour => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 8;
      const context = canvas.getContext('2d'); context.fillStyle = colour; context.fillRect(0, 0, 8, 8);
      return canvas.toDataURL('image/png').split(',')[1];
    }, colour);
    await page.locator('body').ariaSnapshot();
    await page.locator(selector).setInputFiles({ name, mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  };
  const journalSettled = () => page.waitForFunction(() => {
    const row = window.fixtureStore.entries(999, 'action:message:native:')[0]?.value;
    return row && !['pending', 'sending'].includes(row.state);
  });
  for (const ui of ['phone', 'desktop']) {
    await reset(ui); await composer(ui).fill('[sweep-test] independent draft');
    check(await old().getByText("Couldn't be sent", { exact: true }).count() === 1, `${ui}: failure in place`);
    check(await old().locator('img,video,a,summary').count() === 0, `${ui}: failed media/actions hidden`);
    for (const size of [16, 32]) {
      await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, size);
      for (const name of ['Retry', 'Remove']) {
        const control = old().getByRole('button', { name, exact: true }); await control.scrollIntoViewIfNeeded();
        const box = await control.boundingBox();
        check(box.height >= 48 && box.width >= 48 && box.x >= 0 && box.x + box.width <= (ui === 'phone' ? 412 : 1280), `${ui}/${size}: ${name} target`);
      }
      if (ui === 'phone') await page.screenshot({ path: `output/playwright/verse-dm-failure-${size}.png` });
    }
    await page.evaluate(() => { document.documentElement.style.fontSize = '16px'; window.fixtureHoldStage = true; window.fixtureHoldSend = true; });
    await click(old().getByRole('button', { name: 'Retry', exact: true })); await pick();
    await page.waitForFunction(() => Boolean(window.fixtureFinishStage));
    check(await old().getByRole('button', { name: 'Check delivery', exact: true }).isDisabled(), `${ui}: duplicate flight blocked`);
    check(await page.evaluate(() => window.fixtureStore.entries(999, 'action:message:native:').length) === 1, `${ui}: operation saved before upload`);
    check(!(await calls()).some(row => row.method === 'delete'), `${ui}: no early deletion`);
    await page.evaluate(() => window.fixtureFinishStage()); await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
    check(!(await calls()).some(row => row.method === 'delete'), `${ui}: no deletion before message receipt`);
    await page.evaluate(() => window.fixtureFinishSend()); await old().waitFor({ state: 'hidden' });
    check(writes(await calls()).length === 1, `${ui}: one replacement operation`);
    check(await page.evaluate(() => window.fixtureDeleteHadReceipt), `${ui}: receipt saved before DELETE`);
    check(await page.evaluate(() => window.fixtureStore.entries(999, 'action:message:native:').length + window.fixtureStore.entries(999, 'native-media-retry:').length) === 0, `${ui}: durable cleanup`);
    check(await composer(ui).inputValue() === '[sweep-test] independent draft', `${ui}: composer retained`);
    check(!(await calls()).some(row => /\/rora\/main\/(actions|messages\/\d)/.test(row.url)), `${ui}: no Main identity route`);
    const body = await page.locator('body').innerText();
    check(!/Checking|Awaiting review|Delivering|Sending/.test(body), `${ui}: accepted replacement has no scan marker`);
    if (ui === 'phone') await page.screenshot({ path: 'output/playwright/verse-dm-success.png' });

    for (const mode of ['denied', 'changed', 'missing', 'human', 'retired']) {
      await reset(ui); await composer(ui).fill('[sweep-test] keep draft');
      await page.evaluate(mode => { window.fixtureRecoveryMode = mode; }, mode);
      await click(old().getByRole('button', { name: 'Retry', exact: true }));
      await page.waitForFunction(() => window.fixtureCalls.some(row => row.params?.limit === 100));
      await page.waitForFunction(() => !document.querySelector('[data-native-failed] button:disabled'));
      check(await page.locator('[data-native-scan-retry-picker]').count() === 0, `${ui}/${mode}: no picker`);
      check(!(await calls()).some(row => row.url.includes('/uploads/') || row.url.endsWith('/send') || row.method === 'delete'), `${ui}/${mode}: no write`);
    }
    await reset(ui); await click(old().getByRole('button', { name: 'Remove', exact: true })); await old().waitFor({ state: 'hidden' });
    check(writes(await calls()).length === 0, `${ui}: Remove never sends`);
    await reset(ui); await click(old().getByRole('button', { name: 'Retry', exact: true })); await pick('other.png');
    await page.getByText('Select the original attachments to retry this message.', { exact: true }).waitFor();
    check(writes(await calls()).length === 0, `${ui}: wrong attachment refused`);

    for (const mode of ['lostSend', 'lostDelete', 'deletedLost']) {
      await reset(ui); await composer(ui).fill('[sweep-test] survives reload');
      await page.evaluate(mode => { window.fixtureRecoveryMode = mode; }, mode);
      await click(old().getByRole('button', { name: 'Retry', exact: true })); await pick(); await journalSettled();
      const id = await page.evaluate(() => window.fixtureStore.entries(999, 'action:message:native:')[0].value.id);
      await page.reload(); await recovery().waitFor();
      check(writes(await calls()).length === 0, `${ui}/${mode}: reload never sends`);
      if (mode === 'lostSend') {
        await page.evaluate(() => { window.fixtureRecoveryMode = 'unknown'; });
        await click(recovery().getByRole('button', { name: 'Retry saved message', exact: true }));
        await page.waitForFunction(() => window.fixtureCalls.some(row => row.url.includes('/operations/') && row.url.endsWith('/status')));
        await journalSettled();
        check(writes(await calls()).length === 0, `${ui}: uncertain status never resends`);
        await page.evaluate(() => { window.fixtureRecoveryMode = 'success'; });
        await click(recovery().getByRole('button', { name: 'Check delivery', exact: true }));
      } else await click(recovery().getByRole('button', { name: 'Finish removal', exact: true }));
      if (mode === 'deletedLost') {
        await page.getByText('The outcome is not confirmed. Your saved submission is kept.', { exact: true }).waitFor();
        check(await recovery().count() === 1, `${ui}: missing DELETE ack retains cleanup receipt`);
      } else await recovery().waitFor({ state: 'hidden' });
      check(writes(await calls()).length === 0, `${ui}/${mode}: cleanup only`);
      check(!(await calls()).some(row => row.url.includes('/operations/') && !row.url.includes(id)), `${ui}/${mode}: exact saved operation`);
      check(await composer(ui).inputValue() === '[sweep-test] survives reload', `${ui}/${mode}: durable composer`);
    }
    await reset(ui); await page.evaluate(() => { window.fixtureHoldSend = true; });
    await click(old().getByRole('button', { name: 'Retry', exact: true })); await pick();
    await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
    await page.evaluate(() => window.fixtureThread('22222222-2222-4222-8222-222222222222'));
    await old().waitFor({ state: 'hidden' });
    await page.evaluate(() => window.fixtureFinishSend());
    await page.waitForFunction(() => window.fixtureStore.entries(999, 'native-media-retry:').length === 1);
    check(!(await calls()).some(row => row.method === 'delete'), `${ui}: late receipt saved without deletion`);
    check(await page.locator('[data-native-recovery]').count() === 0, `${ui}: no recovery paints new conversation`);
    await page.evaluate(thread => window.fixtureThread(thread), thread); await recovery().waitFor();
    await click(recovery().getByRole('button', { name: 'Finish removal', exact: true })); await old().waitFor({ state: 'hidden' });
    check(writes(await calls()).length === 1, `${ui}: return only cleans up`);

    await reset(ui); await page.evaluate(() => { window.fixtureRecoveryMode = 'lostStage'; });
    await click(old().getByRole('button', { name: 'Retry', exact: true })); await pick(); await journalSettled();
    const operationId = await page.evaluate(() => window.fixtureStore.entries(999, 'action:message:native:')[0].value.id);
    // Switch renderers after reload: both must recover the exact same journal.
    const otherUi = ui === 'phone' ? 'desktop' : 'phone';
    await page.goto(`${origin}/tests/fixtures/platform-sweep-verse-dm-retry.html?nativeRecovery=1&ui=${otherUi}&kind=dm`);
    await recovery().waitFor();
    check(writes(await calls()).length === 0, `${ui}: switching renderer never sends`);
    await click(recovery().getByRole('button', { name: 'Retry saved message', exact: true })); await pick('shape.png', '#aa3355'); await journalSettled();
    check(!(await calls()).some(row => row.url.includes('/uploads/') && !row.url.endsWith('/status')), `${ui}: wrong bytes never uploaded`);
    await click(recovery().getByRole('button', { name: 'Retry saved message', exact: true })); await pick(); await old().waitFor({ state: 'hidden' });
    check(writes(await calls()).length === 1 && writes(await calls())[0].url.includes(operationId), `${ui}: reselected bytes keep operation identity`);

    await reset(ui); await composer(ui).fill('[sweep-test] retain these bytes');
    await pick('shape.png', '#145faa', 'input[type=file]');
    await click(page.getByRole('button', { name: 'Send message', exact: true }));
    await page.waitForFunction(() => window.fixtureState.rows.length === 2);
    const sentId = await page.evaluate(() => { const row = window.fixtureState.rows.at(-1); row._moderation.admission.state = 'failed'; return row.id; });
    const sent = page.locator(`[data-msg-id="${sentId}"]`);
    await sent.getByText("Couldn't be sent", { exact: true }).waitFor();
    await composer(ui).fill('[sweep-test] later untouched draft');
    await click(sent.getByRole('button', { name: 'Retry', exact: true })); await sent.waitFor({ state: 'hidden' });
    check(await page.locator('[data-native-scan-retry-picker]').count() === 0, `${ui}: retained bytes need no picker`);
    check(writes(await calls()).length === 1, `${ui}: retained bytes use new operation`);
    check(await composer(ui).inputValue() === '[sweep-test] later untouched draft', `${ui}: retry retains later composer`);

    await reset(ui); await click(old().getByRole('button', { name: 'Retry', exact: true }));
    await page.locator('[data-native-scan-retry-picker]').waitFor({ state: 'attached' });
    await page.evaluate(() => { window.fixtureRecoveryMode = 'changed'; }); await pick();
    await page.getByText("This message couldn't be checked. Refresh the conversation before retrying.", { exact: true }).waitFor();
    check(writes(await calls()).length === 0, `${ui}: moderation changed during picker prevents send`);

    await reset(ui); await page.evaluate(() => { window.fixtureHoldStage = true; });
    await click(old().getByRole('button', { name: 'Retry', exact: true })); await pick();
    await page.waitForFunction(() => Boolean(window.fixtureFinishStage));
    await page.evaluate(() => { window.fixtureAccount(); window.fixtureFinishStage(); });
    await page.waitForFunction(() => window.fixtureStore.entries(999, 'action:message:native:').length === 0);
    check(writes(await calls()).length === 0 && !(await calls()).some(row => row.method === 'delete'), `${ui}: account change aborts staged send`);
    check(await page.locator('[data-native-recovery]').count() === 0, `${ui}: retired account recovery hidden`);

    await reset(ui); await page.evaluate(() => { window.fixtureRecoveryMode = 'fileRefused'; });
    await click(old().getByRole('button', { name: 'Retry', exact: true })); await pick(); await journalSettled();
    await recovery().getByText('This file is too large to check.', { exact: true }).waitFor();
    check(await recovery().getByRole('button', { name: 'Retry saved message', exact: true }).count() === 0, `${ui}: typed refusal has no resend`);
    check(writes(await calls()).length === 0 && !(await calls()).some(row => row.method === 'delete'), `${ui}: refusal preserves original`);
  }
  check(errors.length === 0, 'no runtime exceptions'); check(external === 0 && realApi === 0, 'no external/real API traffic');
  await page.evaluate(result => { window.fixtureResult = result; }, { checks, errors, external, realApi });
  return { assertions: checks.length, errors, external, realApi };
}
