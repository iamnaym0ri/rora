async page => {
  const origin = 'http://127.0.0.1:4243';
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
  const select = name => page.getByRole('combobox', { name, exact: true });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const writes = () => page.evaluate(() => window.fixtureCalls.filter(row => row.method === 'put'));
  const open = async (query = 'role=parent&active') => {
    await page.evaluate(() => window.fixtureRecovery?.clear());
    await page.goto(`${origin}/tests/fixtures/platform-sweep-parent-link.html?${query}`);
    await button('View controls and time use').waitFor(); await click(button('View controls and time use'));
    await select('Profile visibility').waitFor();
  };
  const change = async () => { await select('Profile visibility').selectOption('"public"'); await select('Daily time limit').selectOption('30'); };
  const save = async () => {
    await click(button('Review controls changes'));
    check(await button('Confirm save controls').isDisabled(), 'explicit controls confirmation required');
    const form = page.getByRole('form', { name: 'Confirm controls changes' });
    await click(form.getByRole('checkbox')); await click(button('Confirm save controls'));
  };
  await page.setViewportSize({ width: 1280, height: 900 });
  await open();
  check(await page.getByRole('combobox').count() === 12, 'eleven server controls plus daily limit');
  check(await select('Profile visibility').getByRole('option', { name: 'Public', exact: true }).count() === 1, 'owner-approved loosening offered');
  check(await select('Daily time limit').getByRole('option', { name: 'No parent time limit' }).count() === 1, 'null time limit distinct');
  check(await page.getByRole('cell', { name: 'Unknown', exact: true }).count() === 1, 'missing usage stays unknown');
  check(await page.getByRole('cell', { name: '0 min', exact: true }).count() === 1, 'recorded zero stays zero');
  check((await page.locator('body').textContent()).includes('Today: unknown'), 'today without record not zero');
  check((await page.locator('body').textContent()).includes('device time zone unknown'), 'UTC fallback disclosed');
  check(await button('Review controls changes').isDisabled(), 'pristine save disabled');
  check((await writes()).length === 0, 'opening controls is read only');
  await change(); check(await button('End parent link').isDisabled(), 'ending cannot silently drop an open draft');
  await save(); await page.getByText('Parent controls saved.', { exact: true }).waitFor();
  let sent = await writes();
  check(sent.length === 1, 'one controls write');
  check(sent[0].body.revision === 0 && sent[0].body.controls['privacy.profileVisibility'] === 'public' && sent[0].body.dailyLimitMinutes === 30, 'revision and exact patch');
  check(sent[0].credentials && sent[0].csrfPresent && sent[0].pendingBeforeSend?.id === sent[0].operationId, 'durable request with existing CSRF/session');
  check((await page.locator('body').textContent()).includes('This parent value loosens the usual minor default.'), 'loosened restoration explained');
  check(await button('End parent link').isEnabled(), 'known save releases lifecycle lock');
  await select('Profile visibility').selectOption('null'); await select('Daily time limit').selectOption(''); await save();
  await page.waitForFunction(() => window.fixtureControls.controls.revision === 2);
  sent = await writes(); check(sent[1].body.controls['privacy.profileVisibility'] === null && sent[1].body.dailyLimitMinutes === null, 'explicit null removes lock and limit');

  await open('active');
  check(await select('Profile visibility').isDisabled() && await select('Daily time limit').isDisabled(), 'teen controls read only');
  check(await button('Review controls changes').count() === 0, 'teen has no save action');
  check((await writes()).length === 0, 'teen view does not write');

  await open(); await change();
  await page.evaluate(() => { window.fixtureControlsReadFail = true; });
  await click(button('Refresh controls and time use')); await page.getByRole('alert').filter({ hasText: "Couldn't load" }).waitFor();
  check(await select('Profile visibility').count() === 0, 'failed read hides controls');
  check(await button('End parent link').isDisabled(), 'unsent draft still fences end after failed read');
  await page.evaluate(() => { window.fixtureControlsReadFail = false; });
  await click(button('Refresh controls and time use')); await select('Profile visibility').waitFor();
  check(await select('Profile visibility').inputValue() === '"public"' && await select('Daily time limit').inputValue() === '30', 'retry preserves both unsent choices');
  check((await writes()).length === 0, 'read recovery never saves draft');

  await open(); await change();
  await page.evaluate(() => { window.fixtureControls.controls.revision = 3; });
  await save(); await page.getByText('Controls changed since your review.', { exact: false }).waitFor();
  check(await select('Profile visibility').inputValue() === '"public"', 'conflict preserves draft');
  check((await writes()).length === 1, 'conflict never resends');
  await save(); await page.getByText('Parent controls saved.', { exact: true }).waitFor();
  sent = await writes(); check(sent[1].body.revision === 3 && sent[1].operationId !== sent[0].operationId, 'new confirmation after known conflict binds new revision');

  await open(); await change();
  await page.evaluate(() => { window.fixtureControlsLoseAfterRecord = true; });
  await save(); await button('Retry original controls save').waitFor();
  check((await page.locator('body').textContent()).includes('application is not confirmed'), 'recorded is not applied');
  check(await page.evaluate(() => window.fixtureControls.controls.controls['privacy.profileVisibility'].effective) === 'friends', 'fixture confirms apply did not happen');
  check(await button('End parent link').isDisabled(), 'unresolved save prevents end');
  const first = (await writes())[0];
  await page.evaluate(() => window.fixtureUnmount()); await page.waitForFunction(() => !document.querySelector('[data-settings-section="parentLink"]'));
  await page.evaluate(() => window.fixtureRemount()); await button('Retry original controls save').waitFor();
  check((await writes()).length === 1, 'remount performs status reads only');
  await page.evaluate(() => { window.fixtureControlsLoseAfterRecord = false; }); await click(button('Retry original controls save'));
  await page.getByText('Parent controls saved.', { exact: true }).waitFor();
  sent = await writes(); check(sent.length === 2 && sent[1].operationId === first.operationId && JSON.stringify(sent[1].body) === JSON.stringify(first.body), 'explicit same-operation recovery');
  check(await page.evaluate(() => window.fixtureControls.controls.controls['privacy.profileVisibility'].effective) === 'public', 'retry applied original controls');
  check(await page.evaluate(() => window.fixtureControls.controls.revision) === 1, 'no duplicate revision');

  await open(); await change();
  await page.evaluate(() => { window.fixtureControlsLoseBefore = true; window.fixtureStatusFail = true; });
  await save(); await page.getByRole('alert').filter({ hasText: 'not confirmed' }).waitFor();
  check(await select('Profile visibility').count() === 0, 'unknown receipt clears private controls');
  check(await button('Retry original controls save').count() === 0, 'unknown status cannot replay');
  check(await button('End parent link').isDisabled(), 'uncertain request remains fenced');

  await open();
  await page.evaluate(() => { window.fixtureControlsGone = true; window.fixtureState.asParent.links = []; window.fixtureState.asParent.capacity.active = 0; });
  await click(button('Refresh controls and time use'));
  await page.getByText('No invitations or active links.', { exact: false }).waitFor();
  check(await select('Profile visibility').count() === 0 && await page.getByRole('table').count() === 0, 'ended link clears controls and usage');

  await page.setViewportSize({ width: 390, height: 844 });
  await open('role=parent&active&settings&section=parentLink'); await change();
  await click(button('Review controls changes'));
  const form = page.getByRole('form', { name: 'Confirm controls changes' });
  await form.getByRole('checkbox').scrollIntoViewIfNeeded(); await click(form.getByRole('checkbox'));
  check(await button('Confirm save controls').isEnabled(), 'phone Settings confirmation reachable');
  await button('Confirm save controls').scrollIntoViewIfNeeded();
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone width no overflow');
  await page.screenshot({ path: '../output/playwright/platform-sweep-parent-controls.png', fullPage: true });
  check(external === 0 && realApi === 0, 'zero external/real API requests'); check(pageErrors.length === 0, 'zero runtime errors');
  return { checks, external, realApi, pageErrors };
}
