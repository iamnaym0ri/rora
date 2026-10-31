async page => {
  const origin = 'http://127.0.0.1:50133', checks = [], external = [], realApi = [], errors = [];
  page.setDefaultTimeout(10000);
  const check = (value, label) => { if (!value) throw Error(label); checks.push(label); };
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|verses)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const box = () => page.locator('[data-role="comments-input"],.v-postComments-compose input,.aprofX2__commentCompose input');
  const held = () => page.getByRole('region', { name: 'Your comments waiting for review' });
  const button = () => page.getByRole('button', { name: /^Send( comment)?$/, exact: true });
  const writes = () => page.evaluate(() => window.fixtureCalls.filter(c => ['post', 'patch'].includes(c.method)));
  const count = () => page.evaluate(() => window.fixtureState.count);
  const go = async (view, control = false) => {
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-held-legacy-comments.html?view=${view}${control ? '&control=1' : ''}`);
    await page.getByText('Existing comment', { exact: true }).waitFor(); await box().waitFor();
  };
  const send = async text => { await box().fill(text); await click(button()); };
  const edit = async text => {
    await click(page.getByRole('button', { name: 'Edit', exact: true }).first());
    // Scope by the Save button, not the composer, on all three real layouts.
    const form = page.getByRole('button', { name: 'Save', exact: true }).locator('..');
    await form.locator('input').fill(text); await click(form.getByRole('button', { name: 'Save', exact: true }));
  };
  await page.setViewportSize({ width: 412, height: 915 });
  for (const view of ['phone', 'focus', 'profile', 'old']) {
    await go(view, true); await send('zqxv-canary-hold control');
    await page.waitForFunction(() => window.fixtureState.held.length === 1);
    await page.getByText('Existing comment', { exact: true }).waitFor();
    check(await box().inputValue() === '' && await held().count() === 0 && await count() === 1, `${view} exact base loses held feedback and increments published count`);
    await go(view); await send('zqxv-canary-hold'); await held().getByText('zqxv-canary-hold', { exact: true }).waitFor();
    check(await box().inputValue() === '', `${view} acknowledged hold clears original draft`);
    check(await count() === 0, `${view} hold never increments published count`);
    check(await page.getByText('Existing comment', { exact: true }).count() === 1, `${view} canonical comment retained`);
    check((await writes()).length === 1, `${view} one submission`);
    check(await held().getByRole('link').getAttribute('href') === '/community-guidelines', `${view} fixed local guidelines`);
    if (view === 'phone') await page.screenshot({ path: '../output/playwright/held-legacy-comments-phone.png' });
    await page.reload(); await held().getByText('zqxv-canary-hold', { exact: true }).waitFor();
    check((await writes()).length === 0, `${view} restart restores own hold without send`);
    await page.evaluate(() => window.fixtureDecide(false)); await click(held().getByRole('button')); await held().waitFor({ state: 'hidden' });
    check(await count() === 0 && await page.getByText('Existing comment', { exact: true }).count() === 1, `${view} disappearance only re-reads canonical comments`);
    for (const mode of ['refused', 'unavailable', 'malformed', 'lost']) {
      await go(view); await page.evaluate(mode => { window.fixtureMode = mode; }, mode);
      await send(`zqxv-canary-${mode}`);
      await page.waitForFunction(() => Boolean(document.querySelector('p[role="status"]')?.textContent));
      check(await box().inputValue() === `zqxv-canary-${mode}`, `${view}/${mode} draft retained`);
      check(await count() === 0 && (await writes()).length === 1, `${view}/${mode} no optimistic count or automatic retry`);
      if (mode === 'refused') check(await page.getByRole('link', { name: 'Community guidelines' }).getAttribute('href') === '/community-guidelines', `${view} refusal keeps global guidelines notice`);
      if (mode === 'lost') {
        await page.reload(); await held().getByText('zqxv-canary-lost', { exact: true }).waitFor();
        check(await box().inputValue() === 'zqxv-canary-lost' && (await writes()).length === 0, `${view} lost ACK restores both saved draft and own review by read only`);
      }
    }
    await go(view); await page.evaluate(() => { window.fixtureMode = 'success'; }); await send('Normal fixture comment');
    await page.getByText('Normal fixture comment', { exact: true }).waitFor();
    check(await count() === 1 && await box().inputValue() === '' && await held().count() === 0, `${view} normal canonical write still works`);
    if (view !== 'phone') {
      await go(view);
      await click(view === 'focus' ? page.locator('.v-postComments-replyTrigger').first() : page.getByRole('button', { name: 'Reply', exact: true }).first());
      await send('@fixture: zqxv-canary-hold reply'); await held().getByText('zqxv-canary-hold reply', { exact: true }).waitFor();
      check((await writes())[0].body.parent_comment_id === 11 && await count() === 0, `${view} reply receipt and payload retain parent`);
    }
    if (view !== 'old') {
      await go(view); await edit('zqxv-canary-hold edit'); await held().getByText('Your edit is waiting for review', { exact: true }).waitFor();
      check(await page.getByText('Existing comment', { exact: true }).count() === 1 && await page.getByRole('button', { name: 'Save', exact: true }).count() === 0, `${view} held edit leaves canonical row and closes only its draft`);
      await page.evaluate(() => window.fixtureDecide(true)); await click(held().getByRole('button')); await held().waitFor({ state: 'hidden' });
      await page.getByText('zqxv-canary-hold edit', { exact: true }).waitFor();
      check((await writes()).length === 1, `${view} edit decision uses read only`);
      await go(view); await page.evaluate(() => { window.fixtureMode = 'refused'; }); await edit('zqxv-canary-refuse');
      await page.getByRole('link', { name: 'Community guidelines' }).waitFor();
      check(await page.getByRole('button', { name: 'Save', exact: true }).locator('..').locator('input').inputValue() === 'zqxv-canary-refuse', `${view} refused edit remains editable`);
      await page.reload(); await page.getByRole('button', { name: 'Save', exact: true }).waitFor();
      check(await page.getByRole('button', { name: 'Save', exact: true }).locator('..').locator('input').inputValue() === 'zqxv-canary-refuse', `${view} edit draft survives restart`);
    }
    await go(view); await page.evaluate(() => { window.fixtureDelaySend = true; }); await send('zqxv-canary-hold first');
    await page.waitForFunction(() => Boolean(window.fixtureFinishSend)); await box().fill('Newer draft');
    await page.evaluate(() => window.fixtureFinishSend()); await held().getByText('zqxv-canary-hold first', { exact: true }).waitFor();
    check(await box().inputValue() === 'Newer draft', `${view} late ACK preserves newer draft`);
    await go(view); await page.evaluate(() => { window.fixtureDelaySend = true; }); await send('zqxv-canary-hold old post');
    await page.waitForFunction(() => Boolean(window.fixtureFinishSend)); await page.evaluate(() => window.fixtureSwitch(42));
    await box().fill('Other post draft'); await page.evaluate(() => window.fixtureFinishSend());
    check(await box().inputValue() === 'Other post draft' && await held().count() === 0 && await count() === 0, `${view} late old-post ACK cannot mutate next post`);
    await page.evaluate(() => window.fixtureSwitch(41)); await held().getByText('zqxv-canary-hold old post', { exact: true }).waitFor();
    check(await box().inputValue() === 'zqxv-canary-hold old post' && (await writes()).length === 1, `${view} old post retains draft and restores review without resending`);
    await page.evaluate(() => window.fixtureResetAccount()); await held().waitFor({ state: 'hidden' });
    check(await box().inputValue() === '', `${view} account reset hides own draft and review`);
  }
  await go('phone'); await send('zqxv-canary-hold first'); await held().getByText('zqxv-canary-hold first', { exact: true }).waitFor();
  await send('zqxv-canary-hold second'); await held().getByText('zqxv-canary-hold second', { exact: true }).waitFor();
  await page.reload(); await held().locator('article').nth(1).waitFor();
  check(await held().locator('article').count() === 2 && (await writes()).length === 0, 'complete multi-page review restores both comments');
  await page.evaluate(() => { window.fixtureReadFailure = 503; }); await click(held().getByRole('button'));
  await held().getByRole('status').waitFor();
  check(await held().locator('article').count() === 2, 'failed own read retains last review list');
  await page.evaluate(() => { window.fixtureReadFailure = 403; }); await click(held().getByRole('button'));
  await page.waitForFunction(() => !document.querySelector('[data-held-id]'));
  check(await held().locator('article').count() === 0, 'access denial removes review text');
  await go('phone'); await send('zqxv-canary-hold delayed read'); await held().getByRole('button').waitFor();
  await page.evaluate(() => { window.fixtureDelayRead = true; }); await click(held().getByRole('button'));
  await page.waitForFunction(() => Boolean(window.fixtureFinishRead));
  await page.evaluate(() => { window.fixtureDelayRead = false; window.fixtureSwitch(42); });
  await box().fill('Next post draft'); await page.evaluate(() => window.fixtureFinishRead());
  check(await held().count() === 0 && await box().inputValue() === 'Next post draft', 'late own read cannot show another post review');
  await go('phone'); await page.evaluate(() => { window.fixtureMode = 'refused'; window.fixtureDelaySend = true; });
  await send('zqxv-canary-refuse original'); await page.waitForFunction(() => Boolean(window.fixtureFinishSend));
  await box().fill('Newer draft after refused send'); await page.evaluate(() => window.fixtureFinishSend());
  await page.getByRole('link', { name: 'Community guidelines' }).waitFor();
  check(await box().inputValue() === 'Newer draft after refused send', 'late refusal preserves newer draft');
  check(external.length === 0 && realApi.length === 0, 'zero external or real API requests');
  check(errors.length === 0, `zero page errors: ${errors.join('; ')}`);
  return { assertions: checks.length, checks, external, realApi, errors };
}
