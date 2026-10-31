async page => {
  const origin = 'http://127.0.0.1:41609', checks = [], errors = [], external = [], realApi = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const check = (value, label) => { if (!value) throw Error(label); checks.push(label); };
  const click = async target => { await target.scrollIntoViewIfNeeded(); await page.locator('body').ariaSnapshot(); await target.click(); };
  const failed = () => page.locator('[data-channel-failed]'), saved = () => page.locator('[data-channel-recovery]');
  const reset = async (mode = '', keep = false) => {
    await page.waitForFunction(() => [...document.querySelectorAll('[data-channel-failed] button,[data-channel-recovery] button')].every(button => !button.disabled));
    await page.evaluate(([value, keep]) => window.fixtureHubRetry.reset(value, keep), [mode, keep]);
    await page.waitForFunction(() => Number(document.querySelector('[data-fixture-epoch]')?.dataset.fixtureEpoch) === window.fixtureEpoch);
    await failed().waitFor();
  };
  const calls = async suffix => page.evaluate(suffix => window.fixtureHubRetry.calls().filter(call => call.path.endsWith(suffix)), suffix);
  const pick = async (wrong = false) => {
    await page.locator('[data-channel-scan-retry-picker]').waitFor({ state: 'attached' });
    const file = await page.evaluate(() => window.fixtureFile);
    await page.locator('[data-channel-scan-retry-picker]').setInputFiles({ name: wrong ? 'wrong.png' : file.name, mimeType: file.mimeType, buffer: Buffer.from(file.base64, 'base64') });
  };
  for (const width of [412, 1280]) {
    await page.setViewportSize({ width, height: 915 });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-channel-retry.html`); await failed().waitFor();
    check((await failed().innerText()).includes("Couldn't be sent"), `${width}: terminal copy`);
    check(await page.locator('[data-message-id] img,[data-message-id] summary').count() === 0, `${width}: no media or message actions`);
    for (const size of [16, 32]) {
      await page.evaluate(size => { document.documentElement.style.fontSize = `${size}px`; document.querySelector('.verse-dm-failure').style.fontSize = `${size}px`; }, size);
      for (const label of ['Retry', 'Remove']) {
        const box = await failed().getByRole('button', { name: label, exact: true }).boundingBox();
        check(box.width >= 48 && box.height >= 48, `${width}/${size}: ${label} target`);
      }
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}/${size}: no page overflow`);
      if (size === 32) await page.screenshot({ path: `../docs/reports/platform-sweep-2026-10/android/evidence/cs6-channel-retry/${width}-large.png` });
    }
    await page.evaluate(() => { document.documentElement.style.fontSize = '16px'; });
    await reset(); await click(failed().getByRole('button', { name: 'Remove', exact: true })); await failed().waitFor({ state: 'detached' });
    check((await calls('/stage')).length === 0 && (await calls('/send')).length === 0, `${width}: Remove has no replacement`);
    await reset(); await click(failed().getByRole('button', { name: 'Retry', exact: true })); await pick(); await failed().waitFor({ state: 'detached' });
    check((await calls('/send')).length === 1, `${width}: one replacement`);
    check(await page.getByLabel('Unrelated composer draft').inputValue() === '[sweep-test] newer draft', `${width}: other draft preserved`);
    check(await page.evaluate(() => window.fixtureHubRetry.rows().length) === 0, `${width}: acknowledged cleanup clears only retry`);
    await reset('sendLost'); await click(failed().getByRole('button', { name: 'Retry', exact: true })); await pick();
    await saved().getByRole('button', { name: 'Retry saved message' }).waitFor();
    await page.waitForFunction(() => window.fixtureHubRetry.calls().some(c => c.path.endsWith('/send')) &&
      [...document.querySelectorAll('[data-channel-recovery] button')].every(button => !button.disabled));
    const first = (await calls('/send'))[0];
    await reset('unknown', true); await click(saved().getByRole('button', { name: 'Retry saved message' }));
    await page.waitForFunction(() => window.fixtureHubRetry.calls().some(c => c.path.endsWith('/operation')));
    check((await calls('/send')).length === 1, `${width}: unknown outcome no replay`);
    await page.evaluate(() => window.fixtureHubRetry.setMode('')); await click(saved().getByRole('button', { name: 'Check delivery' }));
    check((await calls('/send')).length === 1, `${width}: check alone no replay`);
    await click(saved().getByRole('button', { name: 'Retry saved message' })); await saved().waitFor({ state: 'detached' });
    check(JSON.stringify((await calls('/send'))[1].data) === JSON.stringify(first.data), `${width}: same action and exact payload after remount`);
    check((await calls('/stage')).length === 1, `${width}: accepted stage never reuploaded`);
    for (const mode of ['deleteLost', 'delete404']) {
      await reset(mode); await click(failed().getByRole('button', { name: 'Retry', exact: true })); await pick();
      await saved().getByRole('button', { name: 'Finish removal' }).waitFor();
      if (mode === 'delete404') { await page.evaluate(() => window.fixtureHubRetry.view.refresh()); await failed().waitFor({ state: 'detached' }); }
      await click(saved().getByRole('button', { name: 'Finish removal' }));
      check((await calls('/send')).length === 1, `${width}/${mode}: only cleanup repeats`);
      check(await page.evaluate(() => window.fixtureHubRetry.rows().length) === 1, `${width}/${mode}: missing acknowledgement retained`);
    }
    await reset(); await click(failed().getByRole('button', { name: 'Retry', exact: true })); await pick(true);
    await page.getByText('Select the original attachments to retry this message.').waitFor();
    check((await calls('/stage')).length === 0, `${width}: wrong files refused before stage`);
    await reset(); await click(failed().getByRole('button', { name: 'Retry', exact: true }));
    await page.locator('[data-channel-scan-retry-picker]').waitFor({ state: 'attached' });
    await page.evaluate(() => window.fixtureHubRetry.changeSource('released')); await pick();
    await page.getByText('The outcome is not confirmed. Your saved submission is kept.').waitFor();
    check((await calls('/stage')).length === 0, `${width}: changed state during picker fenced`);
    await reset('denied'); await click(failed().getByRole('button', { name: 'Retry', exact: true }));
    await page.getByText('The outcome is not confirmed. Your saved submission is kept.').waitFor();
    check(await page.locator('[data-channel-scan-retry-picker]').count() === 0, `${width}: authority before picker`);
    await reset('refusal'); await click(failed().getByRole('button', { name: 'Retry', exact: true })); await pick();
    await page.getByText('This file is too large to check.', { exact: true }).waitFor();
    check(await saved().getByRole('button', { name: 'Retry saved message' }).count() === 0 && (await calls('/send')).length === 0, `${width}: definite refusal retained no send/retry`);
    await reset('late'); await click(failed().getByRole('button', { name: 'Retry', exact: true })); await pick();
    await page.waitForFunction(() => window.fixtureHubRetry.calls().some(c => c.path.endsWith('/send')));
    await page.evaluate(() => window.fixtureHubRetry.view.navigate()); await page.getByText('Other channel', { exact: true }).waitFor();
    await page.evaluate(() => window.fixtureHubRetry.release());
    await page.waitForFunction(() => Boolean(window.fixtureHubRetry.rows()[0]?.value.receipt));
    check(await page.evaluate(() => window.fixtureHubRetry.calls().filter(c => c.method === 'delete').length) === 0, `${width}: late receipt no wrong-channel delete`);
    await reset('', true); await click(saved().getByRole('button', { name: 'Finish removal' })); await saved().waitFor({ state: 'detached' });
    check((await calls('/send')).length === 1, `${width}: late receipt cleanup after return`);
  }
  check(errors.length === 0, 'zero runtime errors'); check(external.length === 0, 'zero external requests'); check(realApi.length === 0, 'zero real API calls');
  await page.evaluate(result => { window.fixtureResult = result; }, { checks, errors, external, realApi });
  return { assertions: checks.length, errors, external, realApi };
}
