async page => {
  const origin = 'http://127.0.0.1:4241', checks = [], errors = [], external = [], realApi = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|api|verses)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const check = (value, label) => { if (!value) throw Error(label); checks.push(label); };
  const snapshot = () => page.locator('body').ariaSnapshot();
  const click = async loc => { await snapshot(); await loc.click(); };
  const button = name => page.getByRole('button', { name, exact: true });
  const box = () => page.getByRole('textbox', { name: 'Message', exact: true });
  const calls = () => page.evaluate(() => window.fixtureCalls);
  const uploads = async () => (await calls()).filter(c => c.url.endsWith('/attachments/stage') || c.url.includes('/uploads/') && !c.url.endsWith('/status'));
  const actions = () => page.evaluate(() => window.fixtureStore.entries(999, 'action:message:native:'));
  const drafts = () => page.evaluate(() => window.fixtureStore.entries(999, 'draft:message:lookInto:'));
  const select = async channel => {
    await click(page.getByRole('button', { name: channel ? /^Fixture Hub # general/ : /^F Fixture DM Fixture peer/ }));
    if (page.viewportSize().width < 600) await click(page.getByRole('option', { name: channel ? '# general' : 'Fixture peer', exact: true }));
    await box().waitFor();
  };
  const go = async channel => {
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-lookinto.html`);
    await click(button('Look Into')); await select(channel);
  };
  const pick = async name => {
    const bytes = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 8; c.getContext('2d').fillRect(0, 0, 8, 8); return c.toDataURL('image/png').split(',')[1]; });
    await snapshot(); await page.locator('.main-chat-attach-input').setInputFiles({ name, mimeType: 'image/png', buffer: Buffer.from(bytes, 'base64') });
  };
  const prepare = async (channel, code) => {
    await go(channel); await page.evaluate(code => { window.fixtureFileCode = code; }, code);
    await box().fill('[sweep-test] retained Look Into text'); await pick('benign.png');
  };
  for (const width of [1280, 412]) for (const channel of [false, true]) for (const code of ['file_too_large_to_check', 'unsupported_media_type', 'invalid_media_bytes']) {
    await page.setViewportSize({ width, height: 915 }); await prepare(channel, code);
    await click(button('Send message'));
    const message = code === 'file_too_large_to_check' ? 'This file is too large to check.' : "this file can't be used";
    await page.getByRole('status').getByText(message, { exact: true }).waitFor();
    check((await uploads()).length === 1, `${width}/${channel}/${code}: one upload`);
    check(!(await calls()).some(c => c.url.endsWith('/send')), 'refused stage never reaches message send');
    check(!(await page.locator('body').innerText()).includes('UNTRUSTED COPY'), 'server detail not rendered');
    check(await page.locator('[data-native-submission] img, [data-native-submission] video').count() === 0, 'refused native preview removed');
    check((await page.evaluate(() => window.fixtureRevoked.length)) > 0, 'refused object URL revoked');
    if (channel) {
      check(await box().inputValue() === '[sweep-test] retained Look Into text', 'channel draft retained');
      check(await button('Send message').isDisabled() && await button('Attach image or file').isDisabled(), 'channel fence disables send and pick');
      await box().fill('[sweep-test] edited while refused'); await box().press('Enter');
      check((await uploads()).length === 1, 'editing or Enter cannot resend');
      const saved = (await drafts()).find(e => e.value.fileRefusal);
      check(saved?.value.fileRefusal === code && saved.value.files.length === 0, 'channel durable refusal contains no file metadata');
    } else {
      const saved = (await actions())[0]?.value;
      check(saved?.stopped && saved.state === 'unknown' && saved.failureCode === code, 'native durable stop preserves uncertainty');
      check(saved.snapshot.fields.text === '[sweep-test] retained Look Into text', 'native original text retained');
      check(!await page.getByText('Reselect the same files to retry. Your original text and order are kept.', { exact: true }).count(), 'no native reselect instruction');
      check(!await page.locator('[data-native-submission]').getByRole('button', { name: /Retry/ }).count(), 'no native retry control');
      await click(button('Check delivery'));
      check((await uploads()).length === 1 && (await actions())[0].value.state === 'unknown', 'absent read keeps evidence without reupload');
    }
    if (width === 412 && code === 'file_too_large_to_check') await page.screenshot({ path: `../output/playwright/cs1-lookinto-${channel ? 'channel' : 'native'}.png` });
    await page.reload(); await click(button('Look Into')); await select(channel);
    await page.getByRole('status').getByText(message, { exact: true }).waitFor();
    check((await uploads()).length === 0 && !(await calls()).some(c => c.url.endsWith('/send')), 'reload never resends');
    if (channel) {
      check(await box().inputValue() === '[sweep-test] edited while refused', 'edited channel draft restored');
      await click(button('Remove refused files'));
      check(await box().inputValue() === '[sweep-test] edited while refused' && await button('Send message').isEnabled(), 'explicit removal preserves text and releases fence');
      check((await uploads()).length === 0, 'removal is local');
      await pick('replacement.png'); await click(button('Send message')); await button('Remove refused files').waitFor();
      check((await uploads()).length === 1 && (await uploads())[0].body.attachment.name === 'replacement.png', 'new choice only uploads replacement bytes');
    } else {
      await page.evaluate(() => { window.fixtureNativeCommitted = true; }); await click(button('Check delivery'));
      await page.locator('[data-native-submission]').waitFor({ state: 'hidden' });
      check((await actions()).length === 0 && (await uploads()).length === 0, 'exact later committed receipt safely releases native evidence without sending');
    }
  }
  await page.setViewportSize({ width: 1280, height: 915 });
  for (const channel of [false, true]) for (const mode of ['unknown', 'body-limit']) {
    await prepare(channel, 'file_too_large');
    await page.evaluate(mode => { window.fixtureMode = mode === 'unknown' ? 'unknown' : 'held'; window.fixtureBodyLimit = mode === 'body-limit'; }, mode);
    await click(button('Send message'));
    await page.waitForFunction(() => !document.querySelector('.main-chat-row.is-pending') && !document.querySelector('.main-chat-send-btn .spin'), { polling: 100 });
    check(!await button('Remove refused files').count() && !await button('Check delivery').count(), `${channel}/${mode}: unknown or body failure not called a file refusal`);
    check((await uploads()).length === 1, `${channel}/${mode}: no automatic retry`);
    if (!channel) check(!(await actions())[0].value.stopped && (await actions())[0].value.state === 'unknown', 'native unknown keeps normal status-first recovery');
    else check(await box().inputValue() === '[sweep-test] retained Look Into text', 'channel unknown keeps draft');
  }
  // A previous conversation cannot poison the next composer's draft.
  await prepare(true, 'file_too_large_to_check'); await page.evaluate(() => { window.fixtureDelaySend = true; });
  await click(button('Send message')); await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
  await select(false); await box().fill('[sweep-test] new destination'); await page.evaluate(() => window.fixtureFinishSend());
  check(await box().inputValue() === '[sweep-test] new destination' && !await button('Remove refused files').count(), 'late channel refusal cannot alter another destination');
  check(errors.length === 0, `runtime errors: ${errors.join(',')}`);
  check(external.length === 0 && realApi.length === 0, 'all fixture requests isolated');
  return { assertions: checks.length, checks, runtimeErrors: errors, external, realApi };
}
