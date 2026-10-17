async page => {
  /* EXISTING_API_FIXTURES */
  page.setDefaultTimeout(12000); page.setDefaultNavigationTimeout(30000);
  const cases = [], errors = [], external = [], writes = [], stages = new Map();
  const check = (ok, detail) => { if (!ok) throw Error(detail); };
  page.on('pageerror', e => errors.push(String(e)));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1' || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    external.push(url.origin); return route.abort();
  });
  await mockAuthenticatedApi(page, { useDefaultTabletMessages: true, usePinnedWorkbenchFixture: true });
  // Fixture-only source gate injection. Production source stays disabled.
  await page.route('**/src/main/messages/lib/attachmentRelease.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('enabled: false', 'enabled: true') });
  });
  const threadId = '11111111-1111-4111-8111-111111111111';
  const summary = { verseId: 41, verseKey: 'aesthetic_club', verseName: 'Fixture native', threads: [{ threadId, title: 'Fixture thread', otherParties: [{ subaccountId: 32, displayName: 'Fixture person' }], capabilities: { canReply: true, canPreview: true, canSendMedia: true, canEnterVerse: false } }] };
  let receipt = null, sentBody = null, committed = false;
  await page.route('https://b4-list.invalid/**', async route => {
    const req = route.request(), url = new URL(req.url()), path = url.pathname;
    if (!['GET','HEAD','OPTIONS'].includes(req.method())) writes.push({ method: req.method(), path });
    if (path.endsWith('/messages/look-into')) return route.fulfill({ json: { summaries: [summary] } });
    if (path.endsWith('/messages/look-into/thread')) return route.fulfill({ json: { thread: { id: threadId }, selfSubaccountId: 31, messages: committed ? [{ id: receipt.resultId, messageId: receipt.resultId, text: 'Exact original caption', senderSubaccountId: 31, createdAt: receipt.createdAt }] : [] } });
    if (path.includes('/operations/')) {
      const body = req.postDataJSON(), id = path.split('/').at(-2);
      if (path.endsWith('/status')) {
        check(JSON.stringify(body) === JSON.stringify(sentBody), 'Status changed saved body');
        return route.fulfill({ json: receipt || { state: 'absent', operationId: id, reconciliationRequired: true } });
      }
      sentBody = body;
      receipt = { state: 'committed', operationId: id, resultId: '33333333-3333-4333-8333-333333333333', createdAt: '2026-10-17T00:00:00Z', refreshThread: true };
      committed = true;
      return route.abort('failed'); // canonical mock commit, response lost
    }
    if (path.includes('/uploads/')) {
      check(url.searchParams.get('verseId') === '41', 'Stage lost Verse identity');
      if (path.endsWith('/status')) {
        const base = path.slice(0,-7); stages.set(base, req.postDataJSON().source);
        return route.fulfill({ json: { state: 'absent' } });
      }
      return route.fulfill({ json: { state: 'stored', attachment: { slot: Number(path.split('/').at(-1)), source: stages.get(path) }, expiresAt: new Date(Date.now()+3600000).toISOString() } });
    }
    return route.fallback();
  });
  await page.goto('http://127.0.0.1:4198/main/messages', { waitUntil: 'domcontentloaded' });
  await page.locator('.main-message-rail-tabs button').nth(1).click();
  await page.locator('.main-look-into-row').click();
  await page.getByRole('listbox').getByRole('option', { name: 'Everyone', exact: true }).click();
  const composer = page.getByRole('textbox', { name: 'Message', exact: true });
  await composer.fill('Exact original caption');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jO2kAAAAASUVORK5CYII=', 'base64');
  await page.locator('.main-chat-attach-input').setInputFiles([{ name: 'one.png', mimeType: 'image/png', buffer: png }, { name: 'two.png', mimeType: 'image/png', buffer: png }]);
  await page.getByRole('button', { name: 'Send message', exact: true }).click();
  const recovery = page.locator('.main-native-recovery');
  await recovery.getByRole('button', { name: 'Check outcome', exact: true }).waitFor();
  await page.waitForFunction(() => document.querySelector('.main-native-recovery button')?.disabled === false);
  check(await composer.inputValue() === '', 'Persisted submission did not release working composer');
  check(sentBody.stagedAttachments.length === 2 && sentBody.verseId === 41, 'Wrong native payload');
  check(sentBody.stagedAttachments.map(a => a.source.name).join() === 'one.png,two.png', 'Original filenames/order lost');
  cases.push({ nativeSequentialTwoFiles: true, lostCommitJournal: true });
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await composer.fill('Unrelated ordinary draft');
  await page.getByRole('button', { name: 'Back to conversations', exact: true }).click();
  await page.locator('.main-look-into-target-toggle').click();
  await page.getByRole('listbox').getByRole('option', { name: 'Everyone', exact: true }).click();
  await recovery.getByText('Exact original caption', { exact: true }).waitFor();
  await recovery.getByRole('button', { name: 'Check outcome', exact: true }).click();
  await recovery.waitFor({ state: 'detached' });
  check(await composer.inputValue() === 'Unrelated ordinary draft', 'Recovery erased unrelated draft');
  check(writes.filter(w => w.path.includes('/operations/') && w.path.endsWith('/send')).length === 1, 'Recovery sent twice');
  check(writes.every(w => !w.path.includes('/actions/') && !w.path.endsWith('/look-into/send')), 'Legacy/Main fallback');
  cases.push({ navigationPreservesJournal: true, statusOnlyRecovery: true, ordinaryDraftPreserved: true });
  check(external.length === 0 && errors.length === 0, JSON.stringify({ external, errors }));
  return { cases, writes, productionRequests: 0, sourceGate: 'fixture only' };
}
