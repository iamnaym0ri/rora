async page => {
  const origin = 'http://127.0.0.1:4235'; let checks = 0, external = 0, realApi = 0;
  const check = (ok, message) => { if (!ok) throw Error(message); checks++; };
  await page.unroute('**/*');
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    if (url.pathname === '/fixture-avatar.svg') return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="blue"/></svg>' });
    return route.continue();
  });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const ready = () => page.waitForFunction(() => window.fixtureModel?.presentation.profileOverlay?.profile && !window.fixtureModel.presentation.profileOverlay.busy && !window.fixtureModel.presentation.profileReview.review.loading);
  const open = async mode => {
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-reader-profile.html`);
    await click(page.getByRole('button', { name: 'Open own profile' })); await ready();
    await click(page.getByRole('button', { name: 'Edit profile', exact: true }));
    await page.getByLabel('Biography', { exact: true }).fill('zqxv-canary-hold Reader');
    await page.evaluate(mode => { window.fixtureMode = mode; }, mode);
  };
  const submit = async () => { await click(page.getByRole('button', { name: 'Save profile', exact: true })); await ready(); };
  await open('lost-normal'); await submit();
  check(await page.evaluate(() => window.fixtureModel.presentation.profileOverlay.profile.bio) === 'zqxv-canary-hold Reader', 'missing held receipt still refreshes canonical');
  await page.evaluate(() => { window.fixtureState.profile.bio = 'A newer normal edit'; });
  await click(page.getByRole('button', { name: 'Check profile status' })); await ready();
  check(await page.evaluate(() => window.fixtureModel.presentation.profileOverlay.profile.bio) === 'A newer normal edit', 'status sees newer canonical without equal text inference');
  check(await page.getByLabel('Biography', { exact: true }).inputValue() === 'zqxv-canary-hold Reader', 'canonical refresh never overwrites draft');
  check(await page.evaluate(() => window.fixtureCalls.filter(call => call.method === 'patch').length) === 1, 'unknown normal never resent');
  await page.evaluate(() => { window.fixtureDenied = true; });
  await click(page.getByRole('button', { name: 'Check profile status' })); await ready();
  check(await page.getByLabel('Biography', { exact: true }).count() === 0, 'revoked editor hidden');
  check(await page.getByRole('region', { name: 'Your Reader profile review' }).count() === 0, 'review view hidden with revoked authority');
  check(await page.evaluate(() => window.fixtureStorage.entries(999, 'mutation:reader-profile').length) === 1, 'authority loss does not erase operation');
  await open('held');
  await page.evaluate(() => window.fixtureModel.actions.setProfileOverlay(value => ({ ...value, draft: { ...value.draft, avatarChanged: true,
    avatar: { resourceId: 'fixture-resource', renditionKey: 'avatar.sq', src: '/fixture-avatar.svg?sig=fixture-only' }, stagedAvatarResourceId: 'fixture-resource' } })));
  await submit();
  check(await page.evaluate(() => !JSON.stringify(window.fixtureStorage.entries(999, 'mutation:reader-profile')).includes('sig=fixture-only')), 'persisted draft has no signed image URL');
  await click(page.getByRole('button', { name: 'Close editor', exact: true }));
  await click(page.getByRole('button', { name: 'Close Reader Fixture', exact: true }));
  check(await page.evaluate(() => !window.fixtureCalls.some(call => call.method === 'delete')), 'close does not delete possibly referenced upload');
  await click(page.getByRole('button', { name: 'Open own profile' })); await ready();
  check(await page.evaluate(() => window.fixtureModel.presentation.profileOverlay.draft.stagedAvatarResourceId) === 'fixture-resource', 'staged resource identity restored');
  await page.evaluate(() => window.fixtureDecide('release_failed', 'operation_committed'));
  await click(page.getByRole('button', { name: 'Check profile status' })); await ready();
  check(await page.evaluate(() => window.fixtureModel.presentation.profileOverlay.draft.stagedAvatarResourceId) === null, 'superseded committed operation cannot cause media disposal');
  check(await page.evaluate(() => window.fixtureModel.presentation.profileReview.pending) === null, 'committed operation reconciled with canonical');
  await open('held'); await submit();
  await page.evaluate(() => {
    const first = window.fixtureState.held[0];
    const rows = Array.from({ length: 61 }, (_, n) => ({ ...first, heldId: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` }));
    window.fixturePages = { first: { ok: true, items: rows.slice(0, 50), nextCursor: 'next' }, next: { ok: true, items: rows.slice(50), nextCursor: null } };
    window.fixtureCalls = []; void window.fixtureModel.presentation.profileReview.review.refresh();
  });
  await page.waitForFunction(() => window.fixtureModel.presentation.profileReview.review.items.length === 61);
  check(await page.getByText('Your profile change is waiting for review', { exact: true }).count() === 61, 'every cursor page rendered');
  check(await page.evaluate(() => window.fixtureCalls.every(call => call.method === 'get') && window.fixtureCalls.filter(call => call.url === '/rora/main/held-text').every(call => call.params.verseId === '9999' && call.params.targetId === '9999')), 'each page carries exact Reader context');
  await page.evaluate(() => { window.fixturePages.next.nextCursor = 'next'; void window.fixtureModel.presentation.profileReview.review.refresh(); });
  await page.waitForFunction(() => Boolean(window.fixtureModel.presentation.profileReview.review.error));
  check(await page.getByText('Your profile change is waiting for review', { exact: true }).count() === 61, 'partial list failure retains earlier complete view');
  check(await page.getByRole('button', { name: 'Save profile', exact: true }).isDisabled(), 'list uncertainty cannot lead to duplicate save');
  await open('held');
  await page.evaluate(() => { window.fixtureDelaySave = true; void window.fixtureModel.actions.saveOpenProfile(); void window.fixtureModel.actions.saveOpenProfile(); });
  await page.waitForFunction(() => Boolean(window.fixtureFinishSave));
  check(await page.evaluate(() => window.fixtureCalls.filter(call => call.method === 'patch').length) === 1, 'same-tick double save dispatches once');
  await page.evaluate(() => window.fixtureFinishSave()); await ready();
  await click(page.getByRole('button', { name: 'Close editor', exact: true }));
  await click(page.getByRole('button', { name: 'Close Reader Fixture', exact: true }));
  await page.evaluate(() => { window.fixtureDelayRead = true; void window.fixtureModel.actions.openProfile('9997'); });
  await page.waitForFunction(() => Boolean(window.fixtureFinishRead));
  await page.evaluate(() => {
    window.fixtureOldRead = window.fixtureFinishRead; window.fixtureDelayRead = false;
    void window.fixtureModel.actions.openProfile('9996');
  }); await ready();
  await page.evaluate(() => window.fixtureOldRead());
  check(await page.evaluate(() => window.fixtureModel.presentation.profileOverlay.profile.displayName) === 'Other Fixture', 'late own response cannot replace newer target');
  check(await page.getByRole('region', { name: 'Your Reader profile review' }).count() === 0, 'late own response cannot reveal held text on another profile');
  check(external === 0 && realApi === 0, 'no external or real API requests');
  return { checks, external, realApi };
}
