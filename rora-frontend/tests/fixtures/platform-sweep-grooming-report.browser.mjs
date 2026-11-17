async page => {
  const origin = 'http://127.0.0.1:4256', checks = [], external = [], realApi = [], errors = [];
  const check = (ok, label) => { if (!ok) throw Error(label); checks.push(label); };
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|verses|api|auth)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    return url.pathname === '/favicon.ico' ? route.fulfill({ status: 204, body: '' }) : route.continue();
  });
  const click = async target => { await page.locator('body').ariaSnapshot(); await target.click(); };
  const dialog = () => page.getByRole('dialog', { name: 'Report', exact: true });
  const start = async (type, verse, call = false) => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-grooming-report.html?type=${type}&verse=${Number(verse)}${call ? '&call=1' : ''}`);
    await click(page.getByRole('button', { name: 'Open report fixture' })); await dialog().waitFor();
    check(await dialog().getByRole('button', { name: 'Report', exact: true }).isDisabled(), 'no reason selected by default');
    const codes = await dialog().getByRole('radio').evaluateAll(nodes => nodes.map(n => n.value));
    check(codes.length === 11 && codes[codes.indexOf('csam') + 1] === 'child_grooming', 'exact position after csam');
    await click(dialog().getByRole('radio', { name: 'A child is being groomed or exploited', exact: true }));
    check(await dialog().getByRole('button', { name: 'Report', exact: true }).isEnabled(), 'grooming accepts empty optional details');
  };
  const send = async (type, verse, call = false) => {
    await click(dialog().getByRole('button', { name: 'Report', exact: true }));
    await page.waitForFunction(() => Boolean(window.fixtureFinishReport));
    check(await dialog().getByRole('button', { name: 'Sending…' }).isDisabled(), 'duplicate submit disabled');
    check(await dialog().getByRole('button', { name: 'Close report' }).isDisabled(), 'pending report retained');
    const calls = await page.evaluate(() => window.fixtureCalls);
    check(calls.length === 1 && calls[0].url === '/rora/main/moderation/report', 'one restricted-capable global report request');
    const body = calls[0].body;
    check(body.subject_type === type && body.subject_id === '998', 'subject identity preserved');
    check(body.origin_architecture === (verse ? 'verse' : 'main') && body.verse_type === (verse ? 'aesthetic_club' : null), 'architecture preserved');
    check(body.subaccount_id === (verse ? 9001 : null), 'reporter persona preserved');
    check(body.reason_code === 'child_grooming' && body.details === null, 'reason exact, optional details null');
    check(call ? body.call_session_id === '902' : !('call_session_id' in body), 'optional call context exact');
  };
  for (const width of [1280, 412]) {
    await page.setViewportSize({ width, height: 915 });
    for (const [type, verse, call] of [['user_profile', false], ['post', false], ['comment', false], ['main_dm_message', false],
      ['verse_dm_message', true], ['verse_chat_message', true], ['post', true], ['comment', true], ['verse_profile', true, true]]) {
      await start(type, verse, call);
      if (type === 'verse_dm_message') await page.screenshot({ path: `../output/playwright/grooming-report-${width}.png` });
      await send(type, verse, call);
      await page.evaluate(() => window.fixtureFinishReport('success'));
      await dialog().waitFor({ state: 'detached' });
      check(await page.evaluate(() => window.fixtureResults[0]?.action === 'reported' && window.fixtureCalls.length === 1), '201 receipt confirms without follow-on replay');
      check(await page.evaluate(() => window.fixtureUnexpected.length === 0), 'no unexpected mocked endpoint');
    }
    for (const outcome of ['duplicate', 'failure', 'account-reset']) {
      await start('verse_dm_message', true); await send('verse_dm_message', true);
      if (outcome === 'account-reset') await page.evaluate(() => window.fixtureResetAccount());
      await page.evaluate(value => window.fixtureFinishReport(value === 'account-reset' ? 'success' : value), outcome);
      if (outcome === 'failure') {
        // Release 2.2.19h: the refusal is a 5-second error toast (AppNoticeHost); the dialog stays open with the reason.
        await page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error').first().waitFor();
        check(await dialog().getByRole('alert').count() === 0, 'no static error line in the report dialog');
        check(!(await dialog().innerText()).includes('PRIVATE_SERVER_DEBUG'), 'refusal hides private errors');
        check(await dialog().getByRole('radio', { name: 'A child is being groomed or exploited', exact: true }).isChecked(), 'refusal keeps reason selected');
        check(await page.evaluate(() => window.fixtureCalls.length === 1 && window.fixtureResults.length === 0), 'refusal never silently retries or confirms');
      } else {
        await dialog().waitFor({ state: 'detached' });
        check(await page.evaluate(value => window.fixtureResults[0] === null ? value === 'account-reset' : window.fixtureResults[0]?.action === 'already_reported', outcome), 'duplicate or session reset settles correctly');
        check(await page.evaluate(() => window.fixtureCalls.length === 1), 'late receipt cannot resend');
      }
    }
    await start('user_profile', false);
    await click(dialog().getByRole('radio', { name: 'Other', exact: true }));
    check(await dialog().getByRole('button', { name: 'Report', exact: true }).isDisabled(), 'Other still requires context');
    await click(dialog().getByRole('button', { name: 'Close report' }));
    await dialog().waitFor({ state: 'detached' });
    check(await page.evaluate(() => window.fixtureCalls.length === 0), 'cancel sends nothing');
  }
  check(errors.length === 0 && external.length === 0 && realApi.length === 0, 'zero runtime errors, external requests or real API requests');
  await page.evaluate(result => { window.fixtureResult = result; }, { assertions: checks.length, checks, errors, external, realApi });
}
