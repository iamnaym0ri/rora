async page => {
  const origin = 'http://127.0.0.1:41611', checks = [], errors = [], external = [], realApi = [];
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
  const failed = () => page.locator('[data-channel-failed]'), saved = () => page.locator('[data-channel-recovery]');
  for (const surface of ['hub', 'lookinto']) for (const width of [412, 1280]) {
    const prefix = `${surface}/${width}`;
    const calls = () => page.evaluate(surface => surface === 'hub' ? window.fixtureHubRetry.calls() : window.fixtureCalls, surface);
    const rows = () => page.evaluate(surface => surface === 'hub' ? window.fixtureHubRetry.rows() : window.fixtureChannel.rows(), surface);
    const endpoint = row => row.path || row.url;
    const pathname = surface === 'hub' ? 'platform-sweep-channel-retry.html' : 'platform-sweep-lookinto-channel-retry.html';
    await page.goto(`${origin}/tests/fixtures/${pathname}`);
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.setViewportSize({ width, height: 915 }); await page.reload();
    if (surface === 'lookinto') {
      await page.waitForFunction(() => Boolean(window.fixtureChannel));
      await click(page.getByRole('button', { name: 'Look Into', exact: true }));
      await click(page.getByRole('button', { name: /^Fixture Hub # general/ }));
      if (width === 412) await click(page.getByRole('option', { name: '# general', exact: true }));
    } else await page.waitForFunction(() => Boolean(window.fixtureHubRetry));
    await failed().waitFor();
    const composer = page.getByRole('textbox', { name: surface === 'hub' ? 'Unrelated composer draft' : 'Message', exact: true });
    await composer.fill('[sweep-test] composer untouched');
    await page.evaluate(surface => { if (surface === 'hub') window.fixtureHubRetry.setMode('held'); else window.fixtureChannelMode = 'held'; }, surface);
    await click(failed().getByRole('button', { name: 'Retry', exact: true }));
    const file = await page.evaluate(() => window.fixtureFile);
    await page.locator('body').ariaSnapshot();
    await page.locator('[data-channel-scan-retry-picker]').setInputFiles({ name: file.name, mimeType: file.mimeType, buffer: Buffer.from(file.base64, 'base64') });
    await saved().getByText('This saved message needs a delivery check.', { exact: true }).waitFor();
    check(await failed().getByRole('button', { name: 'Remove', exact: true }).count() === 0, `${prefix}: unreleased replacement cannot remove source`);
    await page.evaluate(surface => { if (surface === 'hub') window.fixtureHubRetry.decide();
      else { window.fixtureState.recoveryHeld.state = 'released'; window.fixtureState.recoveryHeld.committed = true; } }, surface);
    await click(saved().getByRole('button', { name: 'Check delivery', exact: true }));
    await saved().getByText('Your submission is saved.', { exact: true }).waitFor();
    check(await failed().getByRole('button').count() === 1 && await failed().getByRole('button', { name: 'Remove', exact: true }).count() === 1, `${prefix}: failed original Remove only after release`);
    check(await saved().getByRole('button').count() === 0, `${prefix}: no resend or automatic cleanup action on replacement`);
    check(!(await calls()).some(row => row.method === 'delete'), `${prefix}: release never auto-deletes`);
    const snapshot = (await rows())[0].value;
    await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
    const bounds = await failed().getByRole('button').boundingBox();
    check(bounds.width >= 48 && bounds.height >= 48, `${prefix}: manual removal48px`);
    await page.screenshot({ path: `output/playwright/channel-release-${surface}-${width}.png` });
    await click(failed().getByRole('button', { name: 'Remove', exact: true })); await failed().waitFor({ state: 'detached' });
    check(JSON.stringify((await rows())[0].value) === JSON.stringify(snapshot), `${prefix}: saved replacement unchanged after manual Remove`);
    const requests = await calls();
    check(requests.filter(row => endpoint(row).endsWith('/send')).length === 1 && requests.filter(row => endpoint(row).endsWith('/stage')).length === 1, `${prefix}: no replacement resend/upload`);
    check(requests.filter(row => row.method === 'delete').length === 1, `${prefix}: exactly one manual source DELETE`);
    check(await composer.inputValue() === '[sweep-test] composer untouched', `${prefix}: composer preserved`);
  }
  check(errors.length === 0, 'zero runtime errors'); check(external.length === 0, 'zero external requests'); check(realApi.length === 0, 'zero real API requests');
  await page.evaluate(result => { window.fixtureResult = result; }, { checks, errors, external, realApi });
  return { assertions: checks.length, errors, external, realApi };
}
