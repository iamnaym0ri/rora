async page => {
  const origin = 'http://127.0.0.1:4245';
  let checks = 0, external = 0, realApi = 0;
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const check = (value, label) => { if (!value) throw Error(label); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const box = name => page.getByRole('checkbox', { name, exact: true });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const endEnabled = async () => { await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent === 'End parent link' && !button.disabled)); return button('End parent link').isEnabled(); };
  const writes = () => page.evaluate(() => window.fixtureCalls.filter(row => row.method === 'post'));
  const open = async (query = 'role=parent&active') => {
    await page.evaluate(() => window.fixtureRecovery?.clear());
    await page.goto(`${origin}/tests/fixtures/platform-sweep-parent-link.html?${query}`);
    if (query.includes('section=privacy')) await page.getByRole('combobox', { name: 'Who Can Message You', exact: true }).waitFor();
    else await button('Read link activity').waitFor();
  };
  const submit = async () => {
    await click(button('Review data deletion'));
    check(await button('Confirm delete selected data').isDisabled(), 'explicit confirmation required');
    await click(box('I confirm deletion of only the selected data.'));
    await click(button('Confirm delete selected data'));
  };
  await page.setViewportSize({ width: 1280, height: 900 }); await open();
  check(await page.evaluate(() => !window.fixtureCalls.some(row => /\/(data|events)$/.test(row.url))), 'mount has no audited data/history calls');
  await click(button('Review teen data')); await page.getByLabel('Reviewed teen data', { exact: true }).waitFor();
  check(await page.locator('.parent-data-panel details').count() === 6, 'six response categories');
  await click(page.locator('.parent-data-panel summary').filter({ hasText: /^profile$/ }));
  check((await page.locator('.parent-data-panel').textContent()).includes('<img src='), 'markup rendered as text');
  check(await page.locator('.parent-data-panel img').count() === 0, 'no image created for data');
  const downloaded = page.waitForEvent('download'); await click(button('Download teen data')); const download = await downloaded;
  check(download.suggestedFilename() === 'rora-teen-data-2026-10-30.json', 'fixed safe JSON filename');
  await download.saveAs('../output/playwright/platform-sweep-parent-data.json');
  check(await page.getByLabel('Reviewed teen data', { exact: true }).count() === 0, 'download clears previous view');
  check((await writes()).length === 0, 'review and download never mutate by POST');
  await click(button('Read link activity')); await page.getByText('Data reviewed —', { exact: false }).waitFor();
  await click(button('Read older activity')); await page.getByText('Data deleted —', { exact: false }).waitFor();
  check(await page.locator('.parent-data-panel ol li').count() === 2, 'page merges events');
  check(!(await page.locator('.parent-data-panel').textContent()).includes('must not render'), 'arbitrary details omitted');
  check(await page.evaluate(() => window.fixtureCalls.find(row => row.params?.cursor)?.params.cursor) === 'older', 'opaque cursor sent');
  await click(button('Hide reviewed data and activity')); check(await page.locator('.parent-data-panel ol').count() === 0, 'explicit hide clears memory view');
  await click(box('Display name and bio')); await click(box('Recorded time use'));
  check(await button('End parent link').isDisabled(), 'unsent deletion choices fence end');
  await click(button('Keep all data')); check(await endEnabled(), 'discard releases end fence');
  check((await writes()).length === 0, 'discard never deletes');
  await click(box('Display name and bio')); await click(box('Recorded time use')); await submit();
  await page.getByRole('region', { name: 'Data deletion result' }).waitFor();
  check((await page.getByRole('region', { name: 'Data deletion result' }).textContent()).includes('retained under a legal hold'), 'retained scope distinguished');
  let sent = await writes(); check(sent.length === 1 && sent[0].body.confirm === true, 'one exact confirmed POST');
  check(JSON.stringify(sent[0].body.scopes) === JSON.stringify(['profile_text', 'usage']), 'only selected sorted scopes');
  check(sent[0].pendingBeforeSend.id === sent[0].operationId, 'durable identity before request');
  check(sent[0].credentials, 'uses shared credentialed axios');

  await open(); await page.evaluate(() => { window.fixtureDataUnknown = true; });
  await click(box('Profile picture reference')); await submit(); await button('Check deletion status').waitFor();
  check((await page.getByRole('alert').textContent()).includes('not confirmed'), '404 status remains unknown');
  check(await button('End parent link').isDisabled(), 'unknown deletion fences end');
  check(await button('Review teen data').isDisabled(), 'unknown deletion disables data actions');
  check(await button('Retry original deletion').isEnabled(), 'fresh 404 offers explicit original-request retry');
  check((await page.locator('.parent-data-panel').textContent()).includes('A missing receipt does not mean nothing changed'), 'absence remains unknown');
  const original = (await writes())[0]; await click(button('Check deletion status'));
  await page.evaluate(() => window.fixtureUnmount()); await page.waitForFunction(() => !document.querySelector('[data-settings-section="parentLink"]'));
  await page.evaluate(() => window.fixtureRemount()); await button('Check deletion status').waitFor();
  check((await writes()).length === 1, 'remount and check never resend');
  check(await page.evaluate(() => window.fixtureRecovery.get(998, 'mutation:parent-link:data:22222222-2222-4222-8222-222222222222').id) === original.operationId, 'original operation kept');
  await page.evaluate(() => window.fixtureDataReceipt()); await click(button('Retry original deletion')); await page.getByRole('region', { name: 'Data deletion result' }).waitFor();
  check((await writes()).length === 1, 'receipt settles without mutation');
  check(await endEnabled(), 'settled receipt releases fence');

  await open(); await page.evaluate(() => { window.fixtureDataUnknown = true; });
  await click(box('Profile picture reference')); await submit(); await button('Retry original deletion').waitFor();
  const retryOriginal = (await writes())[0];
  await page.setViewportSize({ width: 390, height: 844 });
  await button('Retry original deletion').scrollIntoViewIfNeeded();
  await page.screenshot({ path: '../output/playwright/platform-sweep-parent-data-retry-r3c.png' });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'retry fits phone-sized viewport');
  await page.evaluate(() => { window.fixtureDataUnknown = false; window.fixtureStatusFail = true; });
  await click(button('Retry original deletion'));
  await page.waitForFunction(() => ![...document.querySelectorAll('button')].some(b => b.textContent === 'Check deletion status' && b.disabled));
  check((await writes()).length === 1, 'failed fresh status prevents retry POST');
  check(await button('Retry original deletion').count() === 0, 'failed status withdraws retry affordance');
  check(await button('End parent link').isDisabled(), 'uncertain status retains end fence');
  await page.evaluate(() => { window.fixtureStatusFail = false; }); await click(button('Check deletion status'));
  await button('Retry original deletion').waitFor();
  const beforeRetry = await page.evaluate(() => window.fixtureCalls.length);
  await click(button('Retry original deletion')); await page.getByRole('region', { name: 'Data deletion result' }).waitFor();
  const retryCalls = await page.evaluate(index => window.fixtureCalls.slice(index), beforeRetry);
  sent = await writes(); check(sent.length === 2, 'only one explicit retry POST');
  check(retryCalls[0].method === 'get' && retryCalls[0].url.endsWith(`/operations/${retryOriginal.operationId}`), 'retry begins with fresh status');
  check(sent[1].operationId === retryOriginal.operationId && JSON.stringify(sent[1].body) === JSON.stringify(retryOriginal.body), 'retry preserves exact id and body');
  check(sent[1].pendingBeforeSend.id === retryOriginal.operationId, 'retry still durable before dispatch');
  check(await endEnabled(), 'completed retry releases end fence');
  check(await page.evaluate(() => window.fixtureRecovery.get(998, 'mutation:parent-link:data:22222222-2222-4222-8222-222222222222')) === null, 'receipt durably clears journal');

  for (const [status, code] of [[409, 'data_deletion_unavailable'], [409, 'parent_link_not_active'], [404, 'parent_link_not_found']]) {
    await open(); await page.evaluate(() => { window.fixtureDataUnknown = true; });
    await click(box('Profile picture reference')); await submit(); await button('Retry original deletion').waitFor();
    const original = (await writes())[0];
    await page.evaluate(({ status, code }) => { window.fixtureDataUnknown = false; window.fixtureDataRefusal = { status, code }; }, { status, code });
    await click(button('Retry original deletion')); await page.waitForFunction(() => ![...document.querySelectorAll('button')].some(b => b.textContent === 'Check deletion status'));
    sent = await writes(); check(sent.length === 2 && sent[1].operationId === original.operationId, `same-id ${code} refusal`);
    check(await page.getByRole('region', { name: 'Data deletion result' }).count() === 0, 'refusal never claims deletion result');
    check(await button('Retry original deletion').count() === 0 && await button('Check deletion status').count() === 0, 'refusal settles saved request');
    check(await endEnabled(), 'terminal refusal releases end fence');
    check((await page.locator('.parent-data-panel [role="alert"]').textContent()).includes(code === 'data_deletion_unavailable' ? "can't be deleted right now" : 'request was refused'), 'truthful refusal copy');
    check(await page.evaluate(() => window.fixtureRecovery.get(998, 'mutation:parent-link:data:22222222-2222-4222-8222-222222222222')) === null, 'refusal durably clears journal');
  }

  await open('role=teen&active');
  check(await button('Review teen data').count() === 0 && await button('Download teen data').count() === 0, 'teen has no parent data actions');
  check(await button('Review data deletion').count() === 0, 'teen has no erasure action');
  await click(button('Read link activity')); await page.getByText('Data reviewed —', { exact: false }).waitFor();
  check((await writes()).length === 0, 'teen history stays read only');

  await open(); await click(button('Review teen data')); await page.getByLabel('Reviewed teen data', { exact: true }).waitFor();
  await page.evaluate(() => { window.fixtureDataReadFail = true; }); await click(button('Review teen data'));
  await page.getByRole('alert').waitFor(); check(await page.getByLabel('Reviewed teen data', { exact: true }).count() === 0, 'failed refresh clears snapshot');
  await page.evaluate(() => { window.fixtureDataReadFail = false; window.fixtureDataGone = true; window.fixtureState.asParent.links = []; window.fixtureState.asParent.capacity.active = 0; });
  await click(button('Review teen data')); await page.getByText('No invitations or active links.', { exact: false }).waitFor();
  check(await page.locator('.parent-data-panel').count() === 0, 'ended link invalidates entire panel');

  await open(); await page.evaluate(() => { window.fixtureDataDelay = true; }); await click(button('Review teen data'));
  await page.waitForFunction(() => typeof window.fixtureDataResolve === 'function');
  await page.evaluate(() => { window.fixtureAccount(997); window.fixtureDataResolve(); });
  await page.getByText('This account cannot start a parent link.', { exact: false }).waitFor();
  check(await page.getByLabel('Reviewed teen data', { exact: true }).count() === 0, 'account boundary rejects late data');

  await page.setViewportSize({ width: 390, height: 844 }); await open('role=parent&active&settings&section=parentLink');
  await click(box('Profile picture reference')); await click(button('Review data deletion'));
  await box('I confirm deletion of only the selected data.').scrollIntoViewIfNeeded(); await click(box('I confirm deletion of only the selected data.'));
  await button('Confirm delete selected data').scrollIntoViewIfNeeded();
  check(await button('Confirm delete selected data').isEnabled(), 'phone-sized Settings confirmation reachable');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow');
  await page.screenshot({ path: '../output/playwright/platform-sweep-parent-data-r3c.png', fullPage: false });
  check((await writes()).length === 0, 'final reviewed deletion not submitted');
  await open('role=parent&active&settings&section=privacy');
  const description = page.getByText('Who can start a new conversation with you.', { exact: false }); await description.waitFor();
  const copy = await description.textContent();
  check(copy.includes('Existing Rora Main conversations are unaffected by this setting'), 'Main existing-thread exception visible');
  check(copy.includes('minor mode limits them to friends unless a linked parent allows more'), 'minor and parent exception visible');
  check(copy.includes('Verse direct messages check this setting on every send'), 'Verse send-time distinction visible');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'DM setting copy wraps in phone viewport');
  check(external === 0 && realApi === 0, 'zero external/real API requests'); check(pageErrors.length === 0, 'zero runtime errors');
  return { checks, external, realApi, pageErrors };
}
