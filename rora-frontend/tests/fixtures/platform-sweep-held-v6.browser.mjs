async page => {
  const origin = 'http://127.0.0.1:4236';
  let checks = 0, external = 0, realApi = 0;
  const check = (value, label) => { if (!value) throw Error(label); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const open = async mode => {
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-messages.html?threadId=991`);
    await page.getByRole('textbox', { name: 'Message', exact: true }).waitFor();
    await page.waitForFunction(() => window.fixtureCalls?.some(c => c.url === '/rora/main/held-text'));
    await page.evaluate(mode => { window.fixtureMode = mode; }, mode);
  };
  const click = async target => { await page.locator('body').ariaSnapshot(); await target.click(); };
  for (const mode of ['fenced-refused', 'fenced-sent']) {
    await open(mode);
    await page.getByRole('textbox', { name: 'Message', exact: true }).fill('zqxv-canary-hold fenced');
    await click(page.getByRole('button', { name: 'Send message', exact: true }));
    await page.waitForFunction(mode => mode === 'fenced-refused'
      ? window.fixtureActions().some(entry => entry.value.operationDecided)
      : window.fixtureActions().length === 0 && window.fixtureCalls.some(call => call.url.startsWith('/rora/main/actions/')), mode);
    if (mode === 'fenced-refused') {
      await page.locator('.main-chat-row.is-failed').waitFor();
      check(await page.getByRole('button', { name: 'Retry', exact: true }).count() === 0, 'final non-write has no same-ID retry');
      check((await page.locator('.main-chat-row.is-failed').innerText()).includes('Not sent'), 'explicit non-write copy');
      check(await page.evaluate(() => window.fixtureActions()[0].value.snapshot.fields.text === 'zqxv-canary-hold fenced'), 'saved draft retained');
    } else {
      await page.locator('[data-message-id]').filter({ hasText: 'zqxv-canary-hold fenced' }).waitFor();
      check(await page.locator('.main-chat-row.is-failed').count() === 0, 'write won race: never failed');
    }
    check(await page.evaluate(() => window.fixtureCalls.filter(call => call.url === '/rora/main/messages/send').length) === 1, `${mode}: one send only`);
    check(await page.evaluate(() => {
      const calls = window.fixtureCalls; const post = calls.find(call => call.url === '/rora/main/messages/send');
      return calls.some(call => call.url === `/rora/main/actions/main_message/${post.id}`);
    }), `${mode}: status bound to original ID`);
    await page.reload();
    await page.getByRole('textbox', { name: 'Message', exact: true }).waitFor();
    await page.waitForFunction(() => window.fixtureCalls?.some(c => c.url === '/rora/main/held-text'));
    if (mode === 'fenced-refused') {
      await page.locator('.main-chat-row.is-failed').waitFor();
      check(await page.getByRole('button', { name: 'Retry', exact: true }).count() === 0, 'restart cannot restore same-ID retry');
      check((await page.locator('.main-chat-row.is-failed').innerText()).includes('zqxv-canary-hold fenced'), 'restart retains text');
      check(await page.evaluate(() => window.fixtureActions()[0].value.operationDecided) === true, 'restart retains terminal fence');
    } else {
      check(await page.locator('.main-chat-row.is-failed').count() === 0, 'sent stays sent across restart');
    }
    check(await page.evaluate(() => window.fixtureCalls.every(call => call.url !== '/rora/main/messages/send')), 'restart is read-only');
  }
  for (const native of [false, true]) for (const state of ['refused', 'released']) {
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-comments.html?kind=reader${native ? '&presentation=native' : ''}`);
    await page.getByRole('textbox').waitFor();
    await page.evaluate(() => { window.fixtureMode = 'lost-unresolved'; });
    await click(native ? page.getByRole('button', { name: 'Edit', exact: true }) : page.locator('[data-comment-id="9997"]').getByRole('button', { name: 'Edit', exact: true }));
    await page.getByRole('textbox').fill('zqxv-canary-hold terminal');
    await click(page.getByRole('button', { name: 'Update comment', exact: true }));
    if (native) await page.getByRole('button', { name: 'Check previous changes', exact: true }).waitFor();
    else await page.waitForFunction(() => window.fixtureModel.localMutations['9997']?.failed);
    await page.evaluate(state => {
      Object.assign(window.fixtureHeld[0], { state, committed: state === 'released', reason: state === 'released' ? 'operation_committed' : null });
      if (state === 'released') window.fixtureRows[0] = { ...window.fixtureRows[0], text: 'Canonical released edit', body: 'Canonical released edit' };
    }, state);
    await click(page.getByRole('button', { name: native ? 'Check previous changes' : 'Check status', exact: true }));
    if (native) {
      if (state === 'released') await page.getByRole('button', { name: 'Check previous changes', exact: true }).waitFor({ state: 'hidden' });
      else await page.getByText('The previous edits were not saved. Their original text is kept; edit it to try again.', { exact: true }).waitFor();
    } else await page.waitForFunction(state => state === 'released' ? !window.fixtureModel.localMutations['9997']
      : window.fixtureModel.localMutations['9997']?.message === "This edit wasn't saved. Your text is kept.", state);
    check(await page.evaluate(() => window.fixtureCalls.filter(call => call.method === 'patch').length) === 1, `${state}: native status never replays`);
    if (state === 'refused') {
      check(native ? await page.getByRole('textbox').inputValue() === 'zqxv-canary-hold terminal' : await page.evaluate(() => window.fixtureModel.localMutations['9997'].text) === 'zqxv-canary-hold terminal', 'native refusal keeps author text');
      if (!native) {
        await page.evaluate(() => { window.fixtureDelayStatus = true; window.fixtureOldStatus = window.fixtureModel.retryMutation('9997'); });
        await page.waitForFunction(() => Boolean(window.fixtureFinishStatus));
      }
      if (!native) await click(page.getByRole('button', { name: 'Edit saved text', exact: true }));
      check(await page.getByRole('textbox').inputValue() === 'zqxv-canary-hold terminal', 'explicit edit restores saved text');
      await page.getByRole('textbox').fill('zqxv-canary-hold changed');
      await page.evaluate(native => { window.fixtureMode = native ? 'held' : 'lost-normal'; }, native);
      await click(page.getByRole('button', { name: 'Update comment', exact: true }));
      await page.waitForFunction(() => window.fixtureCalls.filter(call => call.method === 'patch').length === 2);
      check(await page.evaluate(() => { const calls = window.fixtureCalls.filter(call => call.method === 'patch'); return calls[0].operationId !== calls[1].operationId; }), 'explicit revised native edit has a new ID');
      if (!native) {
        await page.waitForFunction(() => window.fixtureModel.localMutations['9997']?.text === 'zqxv-canary-hold changed' && window.fixtureModel.localMutations['9997'].failed);
        await page.evaluate(async () => { window.fixtureFinishStatus(); await window.fixtureOldStatus; });
        check(await page.evaluate(() => window.fixtureModel.localMutations['9997'].text === 'zqxv-canary-hold changed' && !window.fixtureModel.localMutations['9997'].notWritten), 'late prior decision cannot unlock or replace revised uncertain edit');
      }

    } else {
      check(await page.getByText('Canonical released edit', { exact: true }).count() === 1, 'native release rereads canonical content');
    }
  }
  check(external === 0 && realApi === 0, 'no external or real API traffic');
  return { checks, external, realApi };
}
