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
  for (const width of [1280, 412]) for (const outcome of ['stored', 'refused', 'l1']) {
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
    if (outcome !== 'stored') {
      const failed = page.locator('.main-chat-row.is-failed'); await failed.waitFor();
      check(await failed.getAttribute('data-message-id') === pendingId, 'strict refusal replaces the original optimistic row in place');
      check((await failed.textContent()).includes(outcome === 'l1' ? 'This message was removed.' : 'This file is too large to check.'), 'typed refusal copy is shown in place');
      if (outcome === 'l1') {
        check(await failed.getByText(text, { exact: true }).count() === 0, 'L1 removal hides original body');
        check(await failed.locator('img,a[href*=guidelines],video').count() === 0, 'L1 removal hides media and reason link');
        await page.reload(); await ready();
        await page.getByText('This message was removed.', { exact: true }).waitFor();
        check(await page.getByRole('button', { name: 'Retry', exact: true }).count() === 0, 'L1 stays removed without Retry after reload');
        check((await mediaWrites()).length === 0, 'reload cannot resend L1 bytes');
      }
      check(await failed.getByRole('button', { name: 'Retry', exact: true }).count() === 0, 'no retry for definite file refusal');
      check((await mediaWrites()).length === (outcome === 'l1' ? 0 : 2), 'refusal causes neither commit nor automatic upload resend');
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
      check(await page.getByText(/Checking media|Awaiting review|Not delivered/).count() === 0, 'checking has no sender scan state');
      check(await page.locator('[data-message-id="9901"] .main-chat-attachment-link:is(a,button)').count() === 1, 'checking retains ordinary media control');
      check((await page.locator('[data-message-id="9901"] .main-chat-attachment-link img').getAttribute('src')).startsWith('blob:'), 'local preview survives committed hold');
      if (width === 412) await page.screenshot({ path: 'output/playwright/sweepcs6-checking.png' });
      for (const state of ['awaiting_review', 'refused', 'refusedChildSafety']) {
        await page.evaluate(value => window.fixtureVerdict(value), state); await page.reload(); await ready();
        await page.locator('[data-message-id="9901"]').first().waitFor();
        const row = page.locator('[data-message-id="9901"] article');
        check((await mediaWrites()).length === 0, `${state}: reload only reads receipt`);
        if (state === 'awaiting_review') {
          check(await page.getByText(/Checking media|Awaiting review|Not delivered/).count() === 0, 'review has no sender label');
          check(await row.locator('.main-chat-attachment-link:is(a,button)').count() === 1, 'review keeps normal media control');
          await row.locator('.main-chat-attachment-link img').dispatchEvent('error');
          await page.waitForFunction(() => document.querySelector('article .main-chat-attachment-link img')?.dataset.mediaState === 'loading');
          check(await row.locator('img[src="/media-unavailable.svg"]').count() === 0, 'held read failure stays loading, not unavailable');
          const frame = await row.locator('.main-chat-attachment-link img').boundingBox();
          check(frame.height >= 128 && frame.width >= 200, 'held image reserves a loading frame');
          if (width === 412) await page.screenshot({ path: 'output/playwright/sweepcs6send-loading.png' });
        } else {
          check((await row.textContent()).includes('This message was removed.'), 'ordinary removal wording');
          check(await row.getByText(text, { exact: true }).count() === 0, 'removed content not rendered');
          check(await row.locator('.main-chat-attachment-link').count() === 0, 'removed media not rendered or openable');
          check(await row.getByRole('link', { name: 'Community guidelines' }).count() === (state === 'refused' ? 1 : 0), 'only public removal reason links guidelines');
          if (width === 412 && state === 'refused') await page.screenshot({ path: 'output/playwright/sweepcs6send-removal.png' });
          check(await row.getByRole('button', { name: 'Retry', exact: true }).count() === 0, 'refused server row never retries');
        }
      }
    }
    check(await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue() === '[sweep-test] separate later draft', 'late response and reload preserve newer draft');
    check(!(await calls()).some(c => /\/calls\/(create|join|token)/.test(c.url)), 'no call admission attempted');
  }
  for (const mode of ['normal', 'lostReply', 'deleteFailure', 'heldText', 'retired']) {
    await open(412);
    await page.getByRole('textbox', { name: 'Message', exact: true }).fill(`[sweep-test] retry ${mode}`);
    await attach(); await click(page.getByRole('button', { name: 'Send message', exact: true }));
    await page.waitForFunction(() => Boolean(window.fixtureFinishStage)); await page.evaluate(() => window.fixtureFinishStage());
    await page.waitForFunction(() => Boolean(window.fixtureFinishSend)); await page.evaluate(() => window.fixtureFinishSend());
    await page.waitForFunction(() => window.fixtureActions().length === 0);
    const original = (await mediaWrites()).find(c => c.url.endsWith('/send-staged')).id;
    await page.evaluate(() => { window.fixtureCalls = []; window.fixtureVerdict('failed'); });
    if (mode !== 'normal') { await page.reload(); await ready(); }
    await page.getByText("Couldn't be sent", { exact: true }).waitFor();
    check((await page.getByRole('button', { name: 'Retry', exact: true }).boundingBox()).height >= 48, 'failed-send Retry target is at least 48px');
    check(await page.getByText('This message was removed.', { exact: true }).count() === 0, 'scanner failure is not a removal');
    await page.getByRole('textbox', { name: 'Message', exact: true }).fill('[sweep-test] untouched new draft');
    await page.evaluate(m => { window.fixtureLoseReply = m === 'lostReply'; window.fixtureDeleteFails = m === 'deleteFailure'; window.fixtureTextHold = m === 'heldText'; }, mode);
    // Reload discarded local bytes: explicit reselect is required before the
    // new operation. This never sends an attachment-less replacement.
    await click(page.getByRole('button', { name: 'Retry', exact: true }));
    if (mode !== 'normal') {
    const picker = page.locator('input[data-scan-retry-picker]');
    await picker.waitFor({ state: 'attached' });
    check((await mediaWrites()).length === 0, 'retry waits for explicit reselect after reload');
    const bytes = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 8; c.getContext('2d').fillStyle = '#145faa'; c.getContext('2d').fillRect(0, 0, 8, 8); return c.toDataURL('image/png').split(',')[1]; });
    if (mode === 'retired') await page.evaluate(() => window.fixtureRetire());
    await picker.setInputFiles({ name: 'shape.png', mimeType: 'image/png', buffer: Buffer.from(bytes, 'base64') });
    if (mode === 'retired') {
      check((await mediaWrites()).length === 0, 'account retirement during reselect prevents upload or commit');
      check(await page.evaluate(() => window.fixtureActions().length) === 0, 'retired picker creates no journal');
      continue;
    }
    }
    await page.waitForFunction(() => Boolean(window.fixtureFinishStage));
    const next = await page.evaluate(() => window.fixtureActions()[0].value.id);
    check(next !== original, 'terminal scan failure gets a NEW operation');
    check(!(await calls()).some(c => c.method === 'delete'), 'failed copy kept until new receipt');
    await page.evaluate(() => window.fixtureFinishStage());
    await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
    check((await mediaWrites()).filter(c => c.url.endsWith('/send-staged')).length === 1, 'one replacement content submission');
    await page.evaluate(() => window.fixtureFinishSend());
    await page.waitForFunction(() => window.fixtureActions().length === 0, null, { timeout: 15000 });
    if (mode === 'heldText') {
      check(await page.locator('[data-message-id="9901"] article').count() === 0, 'confirmed text hold also cleans up scanner-failed source');
      check((await mediaWrites()).filter(c => c.url.endsWith('/send-staged')).length === 1, 'text hold acknowledgement never resends');
      continue;
    }
    await page.locator('[data-message-id="9902"] article').waitFor();
    if (mode === 'deleteFailure') {
      const failed = page.locator('[data-message-id="9901"] article');
      check(await failed.getByRole('button', { name: 'Retry', exact: true }).count() === 0, 'cleanup failure cannot create another replacement');
      await page.screenshot({ path: 'output/playwright/sweepcs6send-cleanup.png' });
      await page.reload(); await ready();
      await page.getByRole('button', { name: 'Remove', exact: true }).waitFor();
      check((await mediaWrites()).length === 0, 'reload after cleanup failure never resends');
      await click(page.getByRole('button', { name: 'Remove', exact: true }));
      await page.waitForFunction(() => window.fixtureState.rows.length === 1);
    } else {
      check(await page.locator('[data-message-id="9901"] article').count() === 0, 'confirmed replacement removes failed copy');
      const writes = (await calls()).filter(c => c.url.endsWith('/send-staged'));
      check(writes.length === 1, 'lost or normal reply never blindly resends replacement');
      check((await calls()).filter(c => c.method === 'delete').length === 1, 'ordinary owned-message delete only after replacement');
    }
    check(await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue() === '[sweep-test] untouched new draft', 'retry and cleanup preserve newer composer');
  }
  check(errors.length === 0, 'no runtime errors'); check(external === 0, 'no external requests'); check(realApi === 0, `no real API requests: ${JSON.stringify(apiPaths)}`);
  const result = { proof: 'actual-component isolated fixture; HTTP/SDK doubles; no recipient/server/phone proof', checks: assertions.length, errors, external, realApi, timings, assertions };
  await page.evaluate(value => { window.fixtureResult = value; }, result);
  console.log(JSON.stringify(result));
}
