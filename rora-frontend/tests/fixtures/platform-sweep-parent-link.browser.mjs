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
  await page.setViewportSize({ width: 1280, height: 900 });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const button = name => page.getByRole('button', { name, exact: true });
  const open = async query => {
    await page.evaluate(() => window.fixtureRecovery?.clear());
    await page.goto(`${origin}/tests/fixtures/platform-sweep-parent-link.html?${query}`);
    await button('Refresh parent links').waitFor();
    await page.waitForFunction(() => document.querySelector('[data-settings-section="parentLink"]') && !document.body.textContent.includes('Loading parent links...'));
  };
  const writes = () => page.evaluate(() => window.fixtureCalls.filter(row => row.method === 'post'));
  const pending = () => page.evaluate(() => window.fixtureRecovery.get(999, 'mutation:parent-link:lifecycle'));
  const form = () => page.getByRole('form', { name: /invitation|parent link/i });
  const confirm = async name => {
    check(await button(`Confirm ${name.toLowerCase()}`).isDisabled(), `${name}: confirmation required`);
    await click(form().getByRole('checkbox'));
    await click(button(`Confirm ${name.toLowerCase()}`));
  };
  const beginInvite = async () => {
    await page.getByRole('textbox', { name: "Parent's username" }).fill('fixture-parent');
    await click(button('Review invitation'));
  };

  await open('');
  check(await button('Review invitation').isDisabled(), 'blank username disabled');
  await beginInvite(); check((await writes()).length === 0, 'review does not send');
  check(await form().getByRole('heading', { name: 'Send invitation' }).evaluate(node => node === document.activeElement), 'confirmation heading receives focus');
  await click(button('Keep current state')); check((await writes()).length === 0, 'cancel local confirmation has no write');
  await click(button('Review invitation')); await confirm('Send invitation');
  await button('Cancel invitation').waitFor();
  let calls = await writes();
  check(calls.length === 1, 'one invitation');
  check(calls[0].body.confirm === true && calls[0].body.parentUsername === 'fixture-parent', 'exact invite body');
  check(calls[0].csrfPresent && calls[0].credentials, 'existing CSRF/session transport');
  check(calls[0].pendingBeforeSend?.id === calls[0].operationId, 'request durably stored before dispatch');
  check(await pending() === null, 'known outcome retires request');
  check(!(await page.locator('body').textContent()).includes('Fixture parent'), 'parent identity not enriched before consent');
  await click(button('Cancel invitation')); await confirm('Cancel invitation');
  await button('Review invitation').waitFor(); check((await writes()).length === 2, 'cancel one write');

  await open('role=parent');
  await click(button('Accept invitation')); await confirm('Accept invitation');
  await button('End parent link').waitFor();
  check((await writes()).length === 1, 'parent acceptance one write');
  check((await page.locator('body').textContent()).includes('Linked teen: Fixture teen'), 'active identity shown');
  await click(button('End parent link')); await confirm('End parent link');
  await page.getByText('No invitations or active links.', { exact: false }).waitFor();
  check((await writes()).length === 2, 'parent ends link');
  check(await button('End parent link').count() === 0, 'ended private link removed');

  await open('role=parent'); await click(button('Decline invitation')); await confirm('Decline invitation');
  await page.getByText('No invitations or active links.', { exact: false }).waitFor(); check((await writes()).length === 1, 'parent decline');
  await open('active'); await click(button('End parent link')); await confirm('End parent link');
  await button('Review invitation').waitFor(); check((await writes()).length === 1, 'teen ends link');

  await open('role=parent&capacity');
  check(await button('Accept invitation').isDisabled(), 'capacity blocks acceptance');
  check(await button('Decline invitation').isEnabled(), 'capacity allows decline');
  await open('region');
  await page.getByRole('combobox', { name: 'Your US state' }).selectOption('TX'); await click(button('Check state'));
  await beginInvite(); await confirm('Send invitation'); await button('Cancel invitation').waitFor();
  calls = await writes(); check(calls[0].body.region === 'TX', 'checked fallback accompanies invitation');
  check((await page.evaluate(() => window.fixtureCalls)).some(row => row.method === 'get' && row.params?.region === 'TX'), 'state checked server-side first');
  await open('region');
  await page.getByRole('combobox', { name: 'Your US state' }).selectOption('CA'); await click(button('Check state'));
  await page.getByText('Parent links are not available in your state.', { exact: true }).waitFor();
  check(await button('Review invitation').count() === 0, 'unsupported state cannot invite');

  await open('');
  await page.evaluate(() => { window.fixtureRefusal = { status: 422, code: 'parent_unavailable' }; });
  await beginInvite(); await confirm('Send invitation');
  await page.getByText("We can't send an invitation to that account.", { exact: true }).first().waitFor();
  check(await pending() === null, 'definitive refusal retires pending');
  check((await writes()).length === 1, 'refusal never resends');
  check(await page.getByRole('textbox', { name: "Parent's username" }).inputValue() === 'fixture-parent', 'refused username retained');

  await open('');
  await page.evaluate(() => { window.fixtureLoseAfter = true; });
  await beginInvite(); await confirm('Send invitation'); await button('Cancel invitation').waitFor();
  check((await writes()).length === 1, 'lost committed invite does not duplicate');
  check(await pending() === null, 'recorded operation resolved');
  check((await page.evaluate(() => window.fixtureCalls)).some(row => row.url.includes('/operations/')), 'lost reply queried by operation');

  await open('');
  await page.evaluate(() => { window.fixtureLoseBefore = true; });
  await beginInvite(); await confirm('Send invitation'); await button('Retry original request').waitFor();
  const original = (await writes())[0];
  check(await button('Review invitation').isDisabled(), 'unknown change freezes new operation');
  await page.evaluate(() => window.fixtureUnmount()); await page.waitForFunction(() => !document.querySelector('[data-settings-section="parentLink"]'));
  await page.evaluate(() => window.fixtureRemount()); await button('Retry original request').waitFor();
  check((await writes()).length === 1, 'remount checks status without mutation');
  await page.evaluate(() => { window.fixtureLoseBefore = false; });
  await click(button('Retry original request')); await button('Cancel invitation').waitFor();
  calls = await writes(); check(calls.length === 2, 'explicit retry adds exactly one write');
  check(calls[1].operationId === original.operationId && JSON.stringify(calls[1].body) === JSON.stringify(original.body), 'same exact key and payload');
  check(await pending() === null, 'retry outcome retired');

  await open('');
  await page.evaluate(() => { window.fixtureLoseBefore = true; window.fixtureStatusFail = true; });
  await beginInvite(); await confirm('Send invitation'); await button('Check request status').waitFor();
  await page.getByRole('alert').filter({ hasText: 'not confirmed' }).waitFor();
  check(await button('Retry original request').count() === 0, 'unavailable status cannot retry');
  check(await page.getByRole('textbox', { name: "Parent's username" }).count() === 0, 'read uncertainty clears private snapshot');

  await open('role=parent');
  await page.evaluate(() => { window.fixtureReadFail = true; }); await click(button('Refresh parent links'));
  await page.getByRole('alert').filter({ hasText: "Couldn't load" }).waitFor();
  check(!(await page.locator('body').textContent()).includes('Fixture teen'), 'read failure clears private names');
  await open('role=parent');
  await page.evaluate(() => { window.fixtureDelayRead = true; }); await click(button('Refresh parent links'));
  await page.waitForFunction(() => Boolean(window.fixtureResolveRead));
  await page.evaluate(() => { window.fixtureDelayRead = false; window.fixtureAccount(997); window.fixtureResolveRead(); });
  await page.getByText('This account cannot start a parent link.', { exact: false }).waitFor();
  check(!(await page.locator('body').textContent()).includes('Fixture teen'), 'late account response is not rendered');

  await page.setViewportSize({ width: 390, height: 844 });
  await open('settings&section=parentLink');
  check(await page.getByRole('heading', { name: 'Parent links', exact: true, level: 2 }).count() === 1, 'actual Settings deep link selects parent section on phone viewport');
  await beginInvite();
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone viewport has no horizontal overflow');
  await page.screenshot({ path: '../output/playwright/platform-sweep-parent-link-confirmation.png', fullPage: true });
  await form().getByRole('checkbox').scrollIntoViewIfNeeded();
  await click(form().getByRole('checkbox'));
  check(await button('Confirm send invitation').isEnabled(), 'confirmation is reachable inside phone Settings scroll owner');
  await button('Confirm send invitation').scrollIntoViewIfNeeded();
  await page.screenshot({ path: '../output/playwright/platform-sweep-parent-link-confirmation-actions.png', fullPage: true });
  check(pageErrors.length === 0, `zero fresh-load runtime errors: ${pageErrors.join('; ')}`);
  check(external === 0 && realApi === 0, 'zero external or real API requests');
  return { checks, external, realApi, pageErrors, scenarios: 'teen invite/cancel/end; parent accept/decline/end; capacity; region; refusal; durable lost replies; same-key retry; private state clearing; Settings entry' };
}
