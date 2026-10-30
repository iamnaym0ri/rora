async page => {
  const origin = 'http://127.0.0.1:4229';
  let checks = 0, external = 0, realApi = 0;
  const check = (value, label) => { if (!value) throw Error(label); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const held = () => page.getByRole('region', { name: 'Your messages waiting for review' });
  const readReady = () => page.waitForFunction(() => window.fixtureCalls?.some(c => c.url === '/rora/main/held-text'));
  const ready = async () => { await page.getByRole('textbox', { name: 'Message', exact: true }).waitFor(); await readReady(); };
  const open = async () => {
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-messages.html?threadId=991`); await ready();
  };
  const writes = () => page.evaluate(() => window.fixtureCalls.filter(c => c.url === '/rora/main/messages/send' || c.method === 'patch'));
  const send = async text => { await page.getByRole('textbox', { name: 'Message', exact: true }).fill(text); await click(page.getByRole('button', { name: 'Send message', exact: true })); };
  const settled = () => page.waitForFunction(() => window.fixtureActions().length === 0);
  const dismiss = async () => {
    const notice = page.locator('.rora-service-dialog');
    if (await notice.isVisible()) await click(notice.getByRole('button', { name: 'Close', exact: true }));
  };
  const menu = async row => { await row.hover(); await click(row.locator('summary')); };
  const switchThread = async id => {
    const reads = await page.evaluate(() => window.fixtureCalls.filter(c => c.url === '/rora/main/held-text').length);
    await click(page.locator('.main-thread-row').filter({ hasText: `Fixture ${id}` }));
    await page.waitForFunction(reads => window.fixtureCalls.filter(c => c.url === '/rora/main/held-text').length > reads, reads);
  };
  const edit = async text => {
    const row = page.locator('[data-message-id="900"]'); await menu(row);
    await click(page.getByRole('menuitem', { name: 'Edit message', exact: true }));
    await page.getByRole('textbox', { name: 'Edit message' }).fill(text);
    await click(page.getByRole('button', { name: 'Save edit', exact: true }));
  };
  for (const width of [1280, 412]) {
    await page.setViewportSize({ width, height: 915 }); await open();
    await send('zqxv-canary-hold'); await held().getByText('Your message is waiting for review', { exact: true }).waitFor(); await settled();
    check(await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue() === '', 'hold clears only submitted composer');
    check(await page.locator('[data-message-id]').count() === 1, 'hold has no delivered row');
    check(await page.locator('.is-pending,.is-failed').count() === 0, 'hold has no sending/failure ghost');
    check(await held().getByRole('link').getAttribute('href') === '/community-guidelines', 'fixed guidelines path');
    check(!await page.getByText('UNTRUSTED COPY', { exact: true }).count(), 'untrusted copy ignored');
    check((await writes()).length === 1 && Boolean((await writes())[0].id), 'one existing operation ID');
    check(await page.evaluate(() => window.fixtureState.rows.length) === 2, 'no delivered server row fabricated');
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow');
    const target = await held().getByRole('button').boundingBox(); check(target.height >= 48, 'review check target at least 48 CSS pixels');
    await page.reload(); await ready(); await held().getByText('zqxv-canary-hold', { exact: true }).waitFor();
    check((await writes()).length === 0, 'reload reads hold without a new submission');
    check(await page.evaluate(() => window.fixtureCalls.filter(c => c.url === '/rora/main/held-text').every(c => c.params.surface === 'main_dm' && c.params.threadId === '991' && c.params.limit === 50)), 'own surface read includes canonical edit targets');
  }
  await page.setViewportSize({ width: 1280, height: 915 }); await open();
  await page.evaluate(() => { window.fixtureDelaySend = true; });
  await send('zqxv-canary-hold original'); await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
  await page.getByRole('textbox', { name: 'Message', exact: true }).fill('Separate later draft');
  await page.evaluate(() => window.fixtureFinishSend()); await settled();
  await held().getByText('zqxv-canary-hold original', { exact: true }).waitFor();
  check(await page.getByRole('textbox', { name: 'Message', exact: true }).inputValue() === 'Separate later draft', 'late hold preserves newer draft');
  await page.evaluate(() => { window.fixtureDelayRead = true; }); await click(held().getByRole('button'));
  await page.waitForFunction(() => Boolean(window.fixtureFinishRead));
  await page.evaluate(() => { window.fixtureDelaySend = false; }); await send('zqxv-canary-hold second'); await settled();
  await page.evaluate(() => window.fixtureFinishRead());
  check(await held().locator('[data-held-id]').count() === 2, 'old GET cannot erase later acknowledgement');
  check((await writes()).length === 2, 'separate sends keep separate operations');
  check((await writes())[0].id !== (await writes())[1].id, 'distinct operations stay distinct');
  await page.evaluate(() => { window.fixtureDelayRead = false; window.fixtureReadFailure = 503; });
  await click(held().getByRole('button'));
  await held().getByText(/Existing review information may be out of date/).waitFor();
  check(await held().locator('[data-held-id]').count() === 2, 'failed read retains clearly stale own holds'); await dismiss();
  await page.evaluate(() => { window.fixtureReadFailure = 0; window.fixtureDecide(false); });
  await click(held().getByRole('button')); await held().waitFor({ state: 'hidden' });
  check(await page.locator('[data-message-id]').count() === 1, 'refusal never invents delivery');
  await send('zqxv-canary-hold released'); await settled(); await held().waitFor();
  await page.evaluate(() => window.fixtureDecide(true)); await click(held().getByRole('button')); await held().waitFor({ state: 'hidden' });
  await page.locator('[data-message-id]').filter({ hasText: 'zqxv-canary-hold released' }).waitFor();
  check((await writes()).length === 3, 'release causes read only');
  await open(); await page.evaluate(() => { window.fixtureDelaySend = true; }); await send('zqxv-canary-hold other thread');
  await page.waitForFunction(() => Boolean(window.fixtureFinishSend)); await switchThread('992');
  await page.evaluate(() => window.fixtureFinishSend()); await settled();
  check(!await held().count(), 'late acknowledgement cannot paint in another thread');
  await switchThread('991'); await held().getByText('zqxv-canary-hold other thread', { exact: true }).waitFor();
  check((await writes()).length === 1, 'return to target reads held item without another send');
  await page.evaluate(() => { window.fixtureReadFailure = 403; }); await click(held().getByRole('button'));
  await held().getByText(/Couldn’t check your messages/).waitFor();
  check(await held().locator('[data-held-id]').count() === 0, 'denied own-list read clears held private text'); await dismiss();
  // Lost receipt, malformed acknowledgement, and reload of a confirmed journal.
  await open(); await page.evaluate(() => { window.fixtureMode = 'lost'; }); await send('zqxv-canary-hold lost');
  await held().getByText('zqxv-canary-hold lost', { exact: true }).waitFor(); await settled();
  check((await writes()).length === 1, 'lost ACK recovers by original receipt before any resend');
  const operation = (await writes())[0].id;
  check(await page.evaluate(id => window.fixtureCalls.some(c => c.url === `/rora/main/actions/main_message/${id}`), operation), 'receipt read bound to original ID');
  await open(); await page.evaluate(() => { window.fixtureMode = 'malformed'; }); await send('zqxv-canary-hold malformed');
  await page.locator('.main-chat-row.is-failed').waitFor();
  check(await page.evaluate(() => window.fixtureActions().length) === 1, 'malformed ACK keeps original journal');
  check((await writes()).length === 1, 'malformed ACK no automatic replay');
  await click(page.getByRole('button', { name: 'Retry', exact: true })); await settled(); await held().waitFor();
  check((await writes()).length === 1, 'explicit recovery uses receipt not POST');
  for (const removing of [false, true]) {
    await open(); const id = await page.evaluate(value => window.fixtureSeedConfirmed(false, value), removing); await page.reload(); await ready(); await settled();
    await held().getByText('zqxv-canary-hold restored', { exact: true }).waitFor();
    check((await writes()).length === 0, 'restart confirms original operation without send');
    check(await page.evaluate(id => window.fixtureCalls.some(c => c.url.includes(id)), id), 'restart reads exact receipt');
    check(await page.locator('.is-pending,.is-failed').count() === 0, 'restart removes original optimistic copy');
  }
  await open(); await page.evaluate(() => window.fixtureSeedConfirmed(true, true)); await page.reload(); await ready();
  await page.locator('.main-chat-row.is-failed').waitFor();
  check(await page.evaluate(() => window.fixtureActions().length) === 1, 'malformed cancellation receipt survives restart');
  check((await writes()).length === 0, 'uncertain cleanup never resends'); await dismiss();
  await open(); await page.evaluate(() => {
    window.fixtureSeedConfirmed(true);
    window.fixtureState.receipts = {};
    sessionStorage.setItem('fixture-server', JSON.stringify(window.fixtureState));
  }); await page.reload(); await ready(); await page.locator('.main-chat-row.is-failed').waitFor();
  check(await page.evaluate(() => window.fixtureActions().length) === 1, 'confirmed journal with missing receipt stays recoverable');
  check((await writes()).length === 0, 'missing confirmed receipt never causes a send');
  // Editor hold leaves canonical row/summary alone, and preserves newer typing.
  await open(); await edit('zqxv-canary-hold edit'); await held().getByText('Your edit is waiting for review', { exact: true }).waitFor();
  check(await page.locator('[data-message-id="900"]').getByText('Existing fixture message', { exact: true }).count() === 1, 'held edit preserves published row');
  check(await page.evaluate(() => window.fixtureState.rows[0].body) === 'Existing fixture message', 'held edit does not change canonical server state');
  check(!await page.getByRole('textbox', { name: 'Edit message', exact: true }).count(), 'only acknowledged edit closes');
  await page.reload(); await ready(); await held().getByText('Your edit is waiting for review', { exact: true }).waitFor();
  check((await writes()).length === 0, 'canonical message edit survives reload without replay');
  await page.evaluate(() => {
    window.fixtureState.held.push({ ...window.fixtureState.held[0], heldId: crypto.randomUUID(), target: { type: 'main_message', id: '901' }, context: { messageId: '901' }, text: 'Other thread held edit' });
  });
  await click(held().getByRole('button'));
  check(!await page.getByText('Other thread held edit', { exact: true }).count(), 'edit belongs only to loaded canonical thread');
  await switchThread('992'); await held().getByText('Other thread held edit', { exact: true }).waitFor();
  check(!await held().getByText('zqxv-canary-hold edit', { exact: true }).count(), 'original edit cannot paint in other thread');
  await switchThread('991'); await held().getByText('zqxv-canary-hold edit', { exact: true }).waitFor();
  await page.evaluate(() => { window.fixtureDelaySend = true; }); await edit('zqxv-canary-hold old edit');
  await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
  await page.getByRole('textbox', { name: 'Edit message', exact: true }).fill('Newer edit draft');
  await page.evaluate(() => window.fixtureFinishSend());
  await held().getByText('zqxv-canary-hold old edit', { exact: true }).waitFor();
  check(await page.getByRole('textbox', { name: 'Edit message', exact: true }).inputValue() === 'Newer edit draft', 'late held edit preserves newer typing');
  await open(); await page.evaluate(() => { window.fixtureMode = 'malformed'; }); await edit('zqxv-canary-hold malformed edit');
  await page.getByRole('button', { name: 'Save edit', exact: true }).waitFor();
  check(await page.getByRole('textbox', { name: 'Edit message', exact: true }).inputValue() === 'zqxv-canary-hold malformed edit', 'malformed edit keeps exact edit draft');
  check(!await held().count(), 'malformed edit is not called held or delivered');
  // Existing successful and refused writes continue to use their original paths.
  for (const mode of ['success', 'refused', 'unavailable']) {
    await open(); await page.evaluate(mode => { window.fixtureMode = mode; }, mode); await send('zqxv-canary-fixture');
    if (mode === 'success') {
      await page.locator('[data-message-id]').filter({ hasText: 'zqxv-canary-fixture' }).waitFor(); await settled();
      check(!await held().count(), 'ordinary 201 has no held state');
      await edit('ordinary edit'); await page.locator('[data-message-id="900"]').getByText('ordinary edit', { exact: false }).waitFor();
      check(!await held().count(), 'ordinary 200 edit has no held state');
    } else {
      await page.locator('.main-chat-row.is-failed').waitFor();
      check((await writes()).length === 1, `${mode} never auto-replays`);
      check(await page.evaluate(() => window.fixtureActions().length) === 1, `${mode} preserves submission`);
      check(!await held().count(), `${mode} not disguised as review`);
    }
  }
  // Session retirement: neither a late acknowledgement nor a late list may leak.
  await open(); await page.evaluate(() => { window.fixtureDelaySend = true; }); await send('zqxv-canary-hold private');
  await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
  await page.evaluate(() => { window.fixtureResetAccount(); window.fixtureFinishSend(); });
  check(!await held().count(), 'late account response cannot display a held item');
  await open(); await send('zqxv-canary-hold private'); await settled(); await held().waitFor();
  await page.evaluate(() => { window.fixtureDelayRead = true; }); await click(held().getByRole('button'));
  await page.waitForFunction(() => Boolean(window.fixtureFinishRead));
  await page.evaluate(() => { window.fixtureResetAccount(); window.fixtureFinishRead(); }); await held().waitFor({ state: 'hidden' });
  check(!await held().count(), 'late list cannot repopulate a retired session');
  await page.setViewportSize({ width: 412, height: 915 }); await open(); await send('zqxv-canary-hold'); await settled(); await held().waitFor();
  await page.screenshot({ path: '../output/playwright/sweep-held-messages.png' });
  check(external === 0 && realApi === 0, 'no external or real API traffic');
  return { checks, external, realApi, scope: 'Main DM send/edit/reload/receipt/removal' };
}
