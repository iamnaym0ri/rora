async page => {
  const origin = 'http://127.0.0.1:4235'; let checks = 0, external = 0, realApi = 0;
  const check = (ok, message) => { if (!ok) throw Error(message); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const ready = () => page.waitForFunction(() => window.fixtureModel?.presentation.profileOverlay?.profile && !window.fixtureModel.presentation.profileOverlay.busy && !window.fixtureModel.presentation.profileReview.review.loading);
  const review = () => page.getByRole('region', { name: 'Your Reader profile review' });
  const open = async mode => {
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.goto(`${origin}/tests/fixtures/platform-sweep-reader-profile.html`);
    await click(page.getByRole('button', { name: 'Open own profile' })); await ready();
    await click(page.getByRole('button', { name: 'Edit profile', exact: true }));
    await page.getByLabel('Biography', { exact: true }).fill('zqxv-canary-hold Reader');
    await page.evaluate(mode => { window.fixtureMode = mode; }, mode);
  };
  const submit = async () => { await click(page.getByRole('button', { name: 'Save profile', exact: true })); await ready(); };
  const patches = () => page.evaluate(() => window.fixtureCalls.filter(call => call.method === 'patch').length);
  for (const mode of ['held', 'lost', 'uncertain']) {
    await open(mode);
    await page.evaluate(() => window.fixtureModel.actions.setProfileOverlay(value => ({ ...value, draft: { ...value.draft, avatarChanged: true, avatar: null } })));
    await submit();
    check(await patches() === 1, `${mode}: single write`);
    check(await review().getByText('Your profile change is waiting for review', { exact: true }).count() === 1, `${mode}: held displayed`);
    check((await review().innerText()).includes('Not applied by this review: Profile picture'), `${mode}: avatar clear not lost`);
    check((await review().innerText()).includes('Display name, Biography, Links'), `${mode}: all sent fields including clears`);
    check(await page.getByLabel('Biography', { exact: true }).inputValue() === 'zqxv-canary-hold Reader', `${mode}: draft kept`);
    check(await page.getByRole('button', { name: 'Save profile', exact: true }).isDisabled(), `${mode}: duplicate save disabled`);
    check(await page.evaluate(() => window.fixtureModel.server.runtime.viewer.bio) === 'Original biography', `${mode}: canonical not synthesized`);
    check(await page.getByLabel('Fixture toast').textContent() === '', `${mode}: no false success toast`);
    check(await review().getByRole('link').getAttribute('href') === '/community-guidelines', `${mode}: local guidelines only`);
    check(await page.evaluate(() => window.fixtureCalls.filter(call => call.method === 'patch').every(call => call.operationId && call.csrf && call.credentials)), `${mode}: identity csrf and credentials preserved`);
    if (mode === 'lost') check(await page.evaluate(() => window.fixtureCalls.some(call => call.url.endsWith('/held-text/operation') && call.params.scope === 'route:verse_profile PATCH /:id/reader/profiles/me')), 'lost: exact status namespace');
    if (mode === 'uncertain') check((await review().innerText()).includes('could not be confirmed'), 'uncertain: no delivery claim');
    await page.reload(); await click(page.getByRole('button', { name: 'Open own profile' })); await ready();
    check(await page.getByLabel('Biography', { exact: true }).inputValue() === 'zqxv-canary-hold Reader', `${mode}: draft restored after restart`);
    check(await patches() === 0, `${mode}: restart does not replay`);
    await page.evaluate(() => { window.fixtureDecide('released'); });
    await click(page.getByRole('button', { name: 'Check profile status' })); await ready();
    check(await page.evaluate(() => window.fixtureModel.server.runtime.viewer.bio) === 'Canonical reviewed biography', `${mode}: canonical reread after release`);
    check(await page.getByLabel('Biography', { exact: true }).inputValue() === 'zqxv-canary-hold Reader', `${mode}: draft retained after release`);
    check(await patches() === 0, `${mode}: status remains read only`);
  }
  for (const mode of ['lost-normal', 'malformed-normal', 'malformed']) {
    await open(mode); await submit();
    check(await patches() === 1, `${mode}: one write`);
    check(await page.getByRole('button', { name: 'Save profile', exact: true }).isDisabled(), `${mode}: ambiguous save blocked`);
    check(await page.getByRole('alert').innerText() === 'This profile change could not be confirmed. Your draft is kept. Check status before saving again.', `${mode}: truthful error`);
    await click(page.getByRole('button', { name: 'Check profile status' })); await ready();
    check(await patches() === 1, `${mode}: check cannot resend`);
    await page.reload(); await click(page.getByRole('button', { name: 'Open own profile' })); await ready();
    check(await page.getByLabel('Biography', { exact: true }).inputValue() === 'zqxv-canary-hold Reader', `${mode}: ambiguous draft survives restart`);
    check(await patches() === 0, `${mode}: no restart mutation`);
  }
  for (const terminal of ['unresolved', 'refused', 'expired', 'release_failed', 'cancelled']) {
    await open('held'); await submit();
    await page.evaluate(state => window.fixtureDecide(state), terminal);
    await click(page.getByRole('button', { name: 'Check profile status' })); await ready();
    check(await page.getByRole('button', { name: 'Save profile', exact: true }).isDisabled() === (terminal === 'unresolved'), `${terminal}: only unresolved prevents a deliberate new save`);
    check(await patches() === 1, `${terminal}: no repeat write`);
    check(await page.evaluate(() => Boolean(window.fixtureModel.presentation.profileReview.pending)) === (terminal === 'unresolved'), `${terminal}: final non-write releases old operation`);
    check(await page.getByLabel('Biography', { exact: true }).inputValue() === 'zqxv-canary-hold Reader', `${terminal}: draft retained`);
    if (terminal !== 'unresolved') {
      await submit();
      check(await page.evaluate(() => { const ids = window.fixtureCalls.filter(call => call.method === 'patch').map(call => call.operationId); return ids.length === 2 && ids[0] !== ids[1]; }), `${terminal}: deliberate new save uses a NEW id`);
    }
  }
  for (const mode of ['refused', 'unavailable', 'invalid', 'limited']) {
    await open(mode); await submit();
    check(await page.getByLabel('Biography', { exact: true }).inputValue() === 'zqxv-canary-hold Reader', `${mode}: draft retained`);
    check(await page.evaluate(() => window.fixtureStorage.entries(999, 'mutation:reader-profile').length) === 0, `${mode}: definite unsent cleared`);
    check(await page.getByRole('button', { name: 'Save profile', exact: true }).isEnabled(), `${mode}: explicit new attempt available`);
    check(await review().getByRole('link').getAttribute('href') === '/community-guidelines', `${mode}: refusal links guidelines`);
  }
  await open('success'); await submit();
  check(await page.getByRole('button', { name: 'Edit profile', exact: true }).count() === 1, 'ordinary save closes editor');
  check(await page.evaluate(() => window.fixtureModel.server.runtime.viewer.bio) === 'zqxv-canary-hold Reader', 'ordinary canonical success applies');
  check(await page.getByLabel('Fixture toast').textContent() === 'Profile saved', 'ordinary success toast');
  check(await page.evaluate(() => window.fixtureStorage.entries(999, 'mutation:reader-profile').length) === 0, 'ordinary durable row retired');
  await open('held');
  await page.evaluate(() => { window.fixtureStorage.put = () => false; }); await submit();
  check(await patches() === 0, 'storage failure prevents dispatch');
  check((await page.getByRole('alert').innerText()).includes('could not be saved on this device'), 'storage failure surfaced');
  await open('held'); await page.evaluate(() => { window.fixtureStorage.flush = async () => false; }); await submit();
  check(await patches() === 0, 'durable flush failure prevents dispatch');
  await open('held');
  await page.evaluate(() => { window.fixtureDelaySave = true; });
  await click(page.getByRole('button', { name: 'Save profile', exact: true }));
  await page.waitForFunction(() => Boolean(window.fixtureFinishSave));
  check(await page.getByLabel('Biography', { exact: true }).isDisabled(), 'all text inputs locked during write');
  await page.evaluate(() => { window.fixtureRetire(); window.fixtureFinishSave(); });
  await page.waitForFunction(() => window.fixtureModel.presentation.profileOverlay === null);
  check(await page.getByRole('dialog').count() === 0, 'retired response cannot reopen profile');
  check(await page.evaluate(() => window.fixtureStorage.entries(999, 'mutation:reader-profile').length) === 0, 'retirement leaves no private mutation');
  await open('held'); await submit();
  await click(page.getByRole('button', { name: 'Close editor', exact: true }));
  await click(page.getByRole('button', { name: 'Close Reader Fixture', exact: true }));
  await click(page.getByRole('button', { name: 'Open other profile' })); await ready();
  check(await review().count() === 0, 'other member sees no own held text or draft');
  check(await page.getByRole('button', { name: 'Edit profile', exact: true }).count() === 0, 'no authority inferred for other member');
  await click(page.getByRole('button', { name: 'Close Other Fixture', exact: true }));
  await click(page.getByRole('button', { name: 'Open own profile' })); await ready();
  check(await page.getByLabel('Biography', { exact: true }).inputValue() === 'zqxv-canary-hold Reader', 'close and return preserves pending draft');
  check(await page.evaluate(() => window.fixtureCalls.every(call => call.method !== 'delete')), 'closing pending save never discards its media');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'output/playwright/sweep-reader-profile.png' });
  check(external === 0 && realApi === 0, 'no external or real API requests');
  return { checks, external, realApi };
}
