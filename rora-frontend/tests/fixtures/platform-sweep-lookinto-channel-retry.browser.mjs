async page => {
  const origin = 'http://127.0.0.1:41610', checks = [], errors = [], external = [], realApi = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const check = (value, name) => { if (!value) throw Error(name); checks.push(name); };
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const failed = () => page.locator('[data-channel-failed]');
  const saved = () => page.locator('[data-channel-recovery]');
  const calls = () => page.evaluate(() => window.fixtureCalls);
  const sends = rows => rows.filter(row => row.url.endsWith('/channel-hub/messages/send'));
  const mutations = rows => rows.filter(row => row.method !== 'get' && !row.url.endsWith('/read') && !row.url.endsWith('/usage/heartbeat'));
  const openHub = async width => {
    await click(page.getByRole('button', { name: 'Look Into', exact: true }));
    await click(page.getByRole('button', { name: /^Fixture Hub # general/ }));
    if (width === 412) await click(page.getByRole('option', { name: '# general', exact: true }));
    await page.getByRole('textbox', { name: 'Message', exact: true }).waitFor();
  };
  const reset = async width => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-lookinto-channel-retry.html`);
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.setViewportSize({ width, height: 915 }); await page.reload();
    await page.waitForFunction(() => Boolean(window.fixtureChannel)); await openHub(width);
    await failed().getByRole('button', { name: 'Retry', exact: true }).waitFor();
  };
  const pick = async (wrong = false) => {
    const file = await page.evaluate(() => window.fixtureFile);
    await page.locator('body').ariaSnapshot();
    await page.locator('[data-channel-scan-retry-picker]').setInputFiles({ name: wrong ? 'different.png' : file.name, mimeType: file.mimeType, buffer: Buffer.from(file.base64, 'base64') });
  };
  const switchToDm = async width => {
    if (width === 412) await click(page.getByRole('button', { name: 'Back to conversations', exact: true }));
    await click(page.getByRole('button', { name: /^F Fixture DM Fixture peer/ }));
    if (width === 412) await click(page.getByRole('option', { name: 'Fixture peer', exact: true }));
    await page.getByText('Existing DM', { exact: true }).waitFor();
  };
  for (const width of [1280, 412]) {
    await reset(width);
    const box = page.getByRole('textbox', { name: 'Message', exact: true });
    await box.fill('[sweep-test] separate channel draft');
    check(await failed().getByText("Couldn't be sent", { exact: true }).count() === 1, `${width}: failure in place`);
    const sourceRow = page.locator('[data-message-id="44444444-4444-4444-8444-000000000001"]');
    check(await sourceRow.locator('.main-chat-media,summary,img,video,textarea').count() === 0, `${width}: failed bytes and ordinary actions absent`);
    check(!(await calls()).some(row => row.url.endsWith('/access')), `${width}: failed bytes not requested`);
    for (const size of [16, 32]) {
      await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; }, size);
      for (const button of await failed().getByRole('button').all()) {
        const bounds = await button.boundingBox();
        check(bounds.width >= 48 && bounds.height >= 48 && bounds.x >= 0 && bounds.x + bounds.width <= width, `${width}/${size}: reachable 48px failure control`);
      }
    }
    await page.screenshot({ path: `output/playwright/lookinto-channel-retry-${width}.png` });
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; window.fixtureHoldStage = true; window.fixtureHoldSend = true; });
    await click(failed().getByRole('button', { name: 'Retry', exact: true })); await pick();
    await page.waitForFunction(() => Boolean(window.fixtureFinishStage));
    check(await failed().getByRole('button', { name: 'Check delivery', exact: true }).isDisabled(), `${width}: duplicate retry blocked`);
    check(await page.evaluate(() => window.fixtureChannel.rows().length) === 1, `${width}: shared durable journal before upload`);
    check(!(await calls()).some(row => row.method === 'delete'), `${width}: no deletion before receipt`);
    await page.evaluate(() => window.fixtureFinishStage()); await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
    check(!(await calls()).some(row => row.method === 'delete'), `${width}: original retained during send`);
    await page.evaluate(() => window.fixtureFinishSend()); await failed().waitFor({ state: 'detached' });
    const success = await calls(), sent = sends(success);
    check(sent.length === 1, `${width}: one replacement`);
    check(sent[0].body.body === '[sweep-test] failed channel image' && sent[0].body.replyToMessageId === '44444444-4444-4444-8444-000000000008', `${width}: original body/reply retained`);
    check(sent[0].body.target.verseId === 82 && sent[0].body.target.roomId === 501 && sent[0].body.target.channelId === 601, `${width}: native coordinates retained`);
    check(await page.evaluate(() => window.fixtureDeleteHadReceipt), `${width}: receipt before DELETE`);
    check(await page.evaluate(() => window.fixtureChannel.rows().length) === 0, `${width}: journal retired after acknowledged cleanup`);
    check(await box.inputValue() === '[sweep-test] separate channel draft', `${width}: current draft unchanged`);
    check(!/Checking media|Awaiting review|Delivering|Not delivered/.test(await page.locator('body').innerText()), `${width}: no scan marker after acceptance`);
    check(!success.some(row => row.url.includes('/verses/dm/') || row.url.includes('/look-into/operations/') || row.url.includes('/rora/main/actions/')), `${width}: no Main/DM send identity substituted`);

    for (const mode of ['denied', 'missing', 'changed', 'peer', 'wrongRoute', 'retired']) {
      await reset(width); await box.fill('[sweep-test] draft retained');
      await page.evaluate(mode => { window.fixtureChannelMode = mode; }, mode);
      await click(failed().getByRole('button', { name: 'Retry', exact: true }));
      await page.waitForFunction(() => window.fixtureCalls.filter(row => row.url === '/verses/chat/messages').length >= 2);
      await page.waitForFunction(() => !document.querySelector('[data-channel-failed] button')?.disabled);
      check(await page.locator('[data-channel-scan-retry-picker]').count() === 0 && mutations(await calls()).length === 0, `${width}/${mode}: fresh authority failure prevents picker/mutation`);
      if (mode !== 'retired') check(await box.inputValue() === '[sweep-test] draft retained', `${width}/${mode}: draft preserved`);
    }
    await reset(width); await click(failed().getByRole('button', { name: 'Retry', exact: true })); await pick(true);
    await page.getByText('Select the original attachments to retry this message.', { exact: true }).waitFor();
    check(mutations(await calls()).length === 0, `${width}: mismatched file no mutation`);
    await reset(width); await click(failed().getByRole('button', { name: 'Retry', exact: true }));
    await page.locator('[data-channel-scan-retry-picker]').waitFor({ state: 'attached' });
    await page.evaluate(() => { window.fixtureChannelMode = 'changed'; }); await pick();
    await page.getByText('The outcome is not confirmed. Your saved submission is kept.', { exact: true }).waitFor();
    check(mutations(await calls()).length === 0, `${width}: source rechecked after file picker`);

    await reset(width); await click(failed().getByRole('button', { name: 'Remove', exact: true })); await failed().waitFor({ state: 'detached' });
    check(mutations(await calls()).length === 1 && mutations(await calls())[0].method === 'delete', `${width}: Remove only deletes owned native source`);
    for (const mode of ['sendLost', 'deleteLost', 'delete404']) {
      await reset(width); await box.fill('[sweep-test] retained across reload');
      await page.evaluate(mode => { window.fixtureChannelMode = mode; }, mode);
      await click(failed().getByRole('button', { name: 'Retry', exact: true })); await pick();
      await saved().waitFor(); await page.waitForFunction(() => !document.querySelector('[data-channel-recovery] button')?.disabled);
      const before = await page.evaluate(() => window.fixtureChannel.rows()[0].value);
      check(Boolean(before.receipt) === (mode !== 'sendLost'), `${width}/${mode}: receipt state truthful`);
      await page.reload(); await page.waitForFunction(() => Boolean(window.fixtureChannel)); await openHub(width); await saved().waitFor();
      check(await box.inputValue() === '[sweep-test] retained across reload', `${width}/${mode}: durable composer retained`);
      if (mode === 'sendLost') {
        await page.evaluate(() => { window.fixtureChannelMode = 'unknown'; });
        await click(saved().getByRole('button', { name: 'Retry saved message', exact: true }));
        await page.getByText('The outcome is not confirmed. Your saved submission is kept.', { exact: true }).waitFor();
        check(sends(await calls()).length === 0, `${width}: unknown status never resends`);
        await page.evaluate(() => { window.fixtureChannelMode = ''; });
        await click(saved().getByRole('button', { name: 'Retry saved message', exact: true }));
      } else await click(saved().getByRole('button', { name: 'Finish removal', exact: true }));
      await saved().waitFor({ state: 'detached' });
      const writes = sends(await calls());
      check(writes.length === (mode === 'sendLost' ? 1 : 0), `${width}/${mode}: only intended replay or cleanup`);
      if (writes.length) check(JSON.stringify(writes[0].body) === JSON.stringify(before.action), `${width}: replay uses exact saved action`);
    }
    await reset(width); await page.evaluate(() => { window.fixtureChannelMode = 'refused'; });
    await click(failed().getByRole('button', { name: 'Retry', exact: true })); await pick();
    await saved().getByText('This file is too large to check.', { exact: true }).waitFor();
    check(await saved().getByRole('button', { name: 'Retry saved message' }).count() === 0 && sends(await calls()).length === 0, `${width}: definite refusal retains draft without resend`);

    await reset(width); await box.fill('[sweep-test] channel navigation draft');
    await page.evaluate(() => { window.fixtureHoldSend = true; });
    await click(failed().getByRole('button', { name: 'Retry', exact: true })); await pick();
    await page.waitForFunction(() => Boolean(window.fixtureFinishSend)); await switchToDm(width);
    await box.fill('[sweep-test] distinct DM draft');
    await page.evaluate(() => window.fixtureFinishSend());
    await page.waitForFunction(() => Boolean(window.fixtureChannel.rows()[0]?.value.receipt));
    check(!(await calls()).some(row => row.method === 'delete'), `${width}: late reply saves receipt without deleting across navigation`);
    check(await saved().count() === 0 && await box.inputValue() === '[sweep-test] distinct DM draft', `${width}: no channel controls or composer overwrite in DM`);
    if (width === 412) await click(page.getByRole('button', { name: 'Back to conversations', exact: true }));
    await openHub(width); await saved().waitFor();
    check(await box.inputValue() === '[sweep-test] channel navigation draft', `${width}: original channel draft restored`);
    await click(saved().getByRole('button', { name: 'Finish removal', exact: true })); await saved().waitFor({ state: 'detached' });
    check(sends(await calls()).length === 1, `${width}: return cleanup cannot create another replacement`);
    if (width === 412) {
      await reset(width); await click(failed().getByRole('button', { name: 'Retry', exact: true }));
      await page.locator('[data-channel-scan-retry-picker]').waitFor({ state: 'attached' });
      await click(page.getByRole('button', { name: 'Back to conversations', exact: true }));
      await page.locator('[data-channel-scan-retry-picker]').waitFor({ state: 'detached' });
      check(mutations(await calls()).length === 0, 'phone Back cancels picker without send');
    }
  }
  check(errors.length === 0, 'zero runtime errors'); check(external.length === 0, 'zero external requests'); check(realApi.length === 0, 'zero real API requests');
  await page.evaluate(result => { window.fixtureResult = result; }, { checks, errors, external, realApi });
  return { assertions: checks.length, errors, external, realApi };
}
