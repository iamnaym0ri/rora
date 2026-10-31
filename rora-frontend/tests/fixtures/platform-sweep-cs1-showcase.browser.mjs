async page => {
  const origin = 'http://127.0.0.1:4253';
  let checks = 0, external = 0, realApi = 0;
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const check = (value, label) => { if (!value) throw Error(label); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const text = async (selector, value) => { await page.locator('body').ariaSnapshot(); await page.locator(selector).fill(value); };
  const calls = () => page.evaluate(() => window.fixtureCalls);
  const draft = () => page.evaluate(() => window.fixtureDraft());
  const uploads = async () => (await calls()).filter(c => c.kind === 'upload');
  const open = async (edit = false) => {
    await page.evaluate(() => window.fixtureStore?.clear());
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs1-showcase.html${edit ? '?edit' : ''}`);
    await page.locator('#sw-compose-title').waitFor();
  };
  const pick = async (name = 'benign.png') => {
    await page.locator('body').ariaSnapshot();
    await page.locator('#sw-compose-file').setInputFiles({ name, mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j4l8AAAAASUVORK5CYII=', 'base64') });
  };
  const prepare = async (code, edit = false) => {
    await open(edit); await text('#sw-compose-title', '[sweep-test] kept title');
    await text('#sw-compose-statement', '[sweep-test] kept statement');
    await page.evaluate(code => { window.fixtureStageFailure = { status: 400, code }; }, code);
    await pick(); await click(button(edit ? 'Save changes' : 'Publish work'));
    await page.waitForFunction(() => window.fixtureDraft()?.uploadState === 'refused');
  };
  await page.setViewportSize({ width: 390, height: 844 });
  for (const code of ['file_too_large_to_check', 'unsupported_media_type', 'invalid_media_bytes']) {
    await prepare(code);
    const message = code === 'file_too_large_to_check' ? 'This file is too large to check.' : "this file can't be used";
    check(await page.getByRole('alert').textContent() === message, `exact safe copy ${code}`);
    check((await uploads()).length === 1 && !(await calls()).some(c => c.kind === 'save'), 'refused image never publishes');
    const original = (await uploads())[0]; check(original.id === original.pending.idempotencyKey && original.localOutcome === true, 'real transport carries durable upload id and local outcome');
    let saved = await draft(); check(saved.fileRefusal === code && saved.missingFile === '' && saved.uploadAttempt === null && saved.stagedMedia === null, 'refusal marker without reselection metadata or resource');
    check(saved.draft.title === '[sweep-test] kept title' && saved.draft.statement === '[sweep-test] kept statement', 'prose retained');
    check(await page.locator('#sw-compose-file').evaluate(el => el.files.length) === 0, 'picker holds no rejected file');
    check(await page.getByAltText('Work preview', { exact: true }).count() === 0, 'rejected local preview removed');
    check(await button('Publish work').isDisabled() && await button('Check image').count() === 0, 'definite refusal is not upload recovery');
    await text('#sw-compose-title', '[sweep-test] newer title'); check(await button('Publish work').isDisabled(), 'prose edit cannot resend rejected bytes');
    if (code === 'file_too_large_to_check') {
      await button('Remove refused image').scrollIntoViewIfNeeded(); await page.screenshot({ path: '../output/playwright/cs1-showcase-refusal.png' });
    }
    await page.reload(); await button('Remove refused image').waitFor();
    check(await page.locator('#sw-compose-title').inputValue() === '[sweep-test] newer title', 'newest text survives reload');
    check(await page.getByRole('alert').textContent() === message && await button('Publish work').isDisabled(), 'reload preserves refusal and send fence');
    check((await uploads()).length === 0, 'reload never uploads');
    if (code === 'file_too_large_to_check') {
      await pick('replacement.png'); await click(button('Publish work')); await page.waitForFunction(() => window.fixtureSaved !== null);
      const replacement = (await uploads())[0]; check(replacement.id !== original.id && replacement.filename === 'replacement.png', 'explicit replacement starts a new upload coordinate');
      check((await calls()).filter(c => c.kind === 'save').length === 1, 'replacement publishes once');
      check((await page.evaluate(() => window.fixtureSaved)).outcome.outcome === 'held', 'held publication never called visible');
    } else {
      await click(button('Remove refused image')); check(await button('Publish work').isDisabled(), 'removing refusal alone cannot publish an imageless create');
      check((await calls()).length === 0 && !(await draft()).fileRefusal, 'explicit remove is local and clears marker only');
      await click(button('Discard draft')); await click(button('Discard draft permanently')); await page.getByText('Fixture wall', { exact: true }).waitFor();
      check(await draft() === null, 'refused draft can be deliberately discarded locally');
      check((await calls()).length === 0, 'local refusal removal/discard sends no mutation');
    }
    check(await page.evaluate(() => window.fixtureStore.get(999, 'unrelated').text) === 'preserve', 'unrelated row preserved');
  }
  await prepare('file_too_large_to_check', true);
  check(await button('Save changes').isDisabled(), 'edit cannot silently fall back to existing cover');
  await click(button('Remove refused image')); check(await button('Save changes').isEnabled(), 'explicit removal permits edit with existing cover');
  await click(button('Save changes')); await page.waitForFunction(() => window.fixtureSaved !== null);
  check((await uploads()).length === 1, 'editing after removal does not resend rejected bytes');
  check((await calls()).find(c => c.kind === 'save').request.showcase.coverResourceId === 'old-resource', 'existing cover retained after explicit removal');

  await open(); await text('#sw-compose-title', '[sweep-test] unknown');
  await page.evaluate(() => { window.fixtureStageFailure = { status: 503, code: 'media_upload_transient' }; });
  await pick(); await click(button('Publish work')); await button('Check image').waitFor();
  const uncertain = await draft(); check(Boolean(uncertain.uploadAttempt) && !uncertain.fileRefusal, '503 retains original uncertain upload');
  check(await button('Publish work').isDisabled() && await page.locator('#sw-compose-file').isDisabled(), 'unknown disables resend/replacement');
  await click(button('Check image')); check((await uploads()).length === 1 && (await draft()).uploadId === uncertain.uploadId, 'failed status never resends');
  await page.evaluate(() => { window.fixtureUploadStatus = { state: 'staged', review: 'pending', media: { resourceId: 'clean-resource', renditionKey: 'work.main' } }; });
  await click(button('Check image')); await page.waitForFunction(() => window.fixtureDraft()?.stagedMedia?.resourceId === 'clean-resource');
  await click(button('Publish work')); await page.waitForFunction(() => window.fixtureSaved !== null);
  check((await uploads()).length === 1 && (await calls()).filter(c => c.kind === 'save').length === 1, 'recovered upload reuses resource, never bytes');
  check((await page.evaluate(() => window.fixtureSaved)).outcome.outcome === 'held', 'pending scan stays held');

  await open(); await text('#sw-compose-title', '[sweep-test] late');
  await page.evaluate(() => { window.fixtureDelay = true; window.fixtureStageFailure = { status: 400, code: 'file_too_large_to_check' }; });
  await pick(); await click(button('Publish work')); await page.waitForFunction(() => typeof window.fixtureRelease === 'function');
  await click(button('Fixture leave editor')); await page.evaluate(() => window.fixtureRelease());
  await page.waitForFunction(() => window.fixtureDraft()?.uploadState === 'refused');
  await click(button('Fixture reopen editor')); await button('Remove refused image').waitFor();
  check(await page.getByRole('alert').textContent() === 'This file is too large to check.', 'late refusal retained across editor removal');
  check((await uploads()).length === 1 && !(await calls()).some(c => c.kind === 'save'), 'late refusal does not publish/resend');
  check(await page.locator('#sw-compose-title').inputValue() === '[sweep-test] late', 'late refusal keeps text');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow');
  check(external === 0 && realApi === 0, 'no external/real API requests'); check(errors.length === 0, 'no runtime errors');
  return { checks, external, realApi, errors };
}
