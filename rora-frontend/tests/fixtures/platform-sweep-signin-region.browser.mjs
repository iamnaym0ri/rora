async page => {
  const origin = 'http://127.0.0.1:4230'; let checks = 0, external = 0, realApi = 0;
  const check = (ok, name) => { if (!ok) throw Error(name); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|verses|api)\//.test(url.pathname)) { realApi++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const picker = () => page.getByRole('combobox', { name: 'State or territory' });
  const confirm = () => page.getByRole('button', { name: 'Continue', exact: true });
  const posts = () => page.evaluate(() => window.fixtureCalls.filter(c => c.method === 'post'));
  const open = async (scenario = 'password', oauth = false, next = '/app/messages') => {
    await page.goto(`${origin}/login?case=${scenario}${oauth ? '&error=region_required&provider=apple' : ''}&next=${encodeURIComponent(next)}`);
    await page.waitForFunction(() => window.fixtureAuth && !window.fixtureAuth.loading);
    if (oauth) await picker().waitFor(); else await page.getByLabel('Email or Username').waitFor();
  };
  const password = async twoFactor => {
    await page.getByLabel('Email or Username').fill('fixture');
    await page.getByLabel('Password', { exact: true }).fill('fixture-password');
    await click(page.getByRole('button', { name: 'Log in', exact: true }));
    if (twoFactor) {
      await page.getByLabel('Verification code').fill('123456');
      check(await page.evaluate(() => !window.fixtureAuth.user), 'second-factor challenge not signed in');
      await click(page.getByRole('button', { name: 'Verify and sign in', exact: true }));
    }
    await picker().waitFor();
  };
  const dismissService = async () => { const dialog = page.locator('.rora-service-dialog'); if (await dialog.isVisible()) await click(dialog.getByRole('button', { name: 'Close', exact: true })); };
  for (const width of [412, 1280]) {
    await page.setViewportSize({ width, height: 915 });
    for (const scenario of ['password', 'two-factor', 'oauth']) {
      await open(scenario, scenario === 'oauth'); if (scenario !== 'oauth') await password(scenario === 'two-factor');
      check(await page.evaluate(() => !window.fixtureAuth.user), `${scenario} no session before state`);
      check(await page.evaluate(() => document.activeElement.tagName === 'H1'), 'picker heading focused');
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'picker fits frame');
      await click(confirm()); check((await posts()).filter(c => c.url.endsWith('/region')).length === 0, 'empty state cannot submit');
      await picker().selectOption('CA'); await click(confirm());
      await page.getByRole('heading', { name: 'Fixture signed in 999' }).waitFor();
      const writes = await posts(), region = writes.filter(c => c.url === '/rora/main/auth/region');
      check(region.length === 1 && JSON.stringify(region[0].body) === JSON.stringify({ region: 'CA' }), 'exact single fixed-endpoint state POST');
      check(region[0].credentials && region[0].csrf, 'same cookie credentials and existing CSRF');
      check(new URL(page.url()).pathname === '/app/messages', 'internal next preserved');
      check(await page.evaluate(() => window.fixtureAuth.user.id === 999 && !window.fixtureAuth.twoFactorPending), 'confirmed auth state and cleared second factor');
      check(!writes.some(c => c.url.includes('untrusted.invalid')), 'response confirmPath never followed');
    }
  }
  await open('oauth', true); await picker().selectOption('CA'); await page.reload(); await picker().waitFor();
  check((await posts()).length === 0 && await page.evaluate(() => !window.fixtureAuth.user), 'reload keeps only picker hint without authenticating');
  check(await picker().inputValue() === '', 'state declaration not persisted');
  await picker().selectOption('TN'); await click(confirm());
  await page.getByRole('heading', { name: "Rora isn't available to people under 18 in your state yet." }).waitFor();
  check(await page.evaluate(() => !window.fixtureAuth.user), 'server-refused state remains signed out');
  await click(page.getByRole('link', { name: 'Go to sign in' })); await page.getByLabel('Email or Username').waitFor();
  check(!new URL(page.url()).searchParams.has('error'), 'return removes pending UI hint');
  for (const mode of ['unavailable', 'invalid', 'malformed', 'lost']) {
    await open('oauth', true); await page.evaluate(mode => { window.fixtureRegionMode = mode; }, mode);
    await picker().selectOption('CA'); await click(confirm());
    await page.locator('.signup-region [role="alert"]').waitFor();
    check(await picker().inputValue() === 'CA' && await page.evaluate(() => !window.fixtureAuth.user), `${mode} keeps choice and no auth`);
    check((await posts()).length === 1, `${mode} no automatic resend`);
    await dismissService();
    if (mode === 'unavailable' || mode === 'invalid') {
      await page.evaluate(() => { window.fixtureRegionMode = 'success'; }); await click(confirm());
      await page.getByRole('heading', { name: 'Fixture signed in 999' }).waitFor();
      check((await posts()).length === 2, `${mode} explicit retry succeeds`);
    }
  }
  await open('oauth', true); await page.evaluate(() => { window.fixtureRegionMode = 'expired'; });
  await picker().selectOption('CA'); await click(confirm()); await page.getByLabel('Email or Username').waitFor();
  check(await page.locator('.rora-app-notice.is-error, .rora-confirmation-pill.is-error, .rora-app-notice-line.is-error').filter({ hasText: 'Sign in again to continue.' }).first().waitFor().then(() => true, () => false) && await page.evaluate(() => !window.fixtureAuth.user), 'expired pending sign-in returns to credentials');
  check((await posts()).length === 1 && !new URL(page.url()).searchParams.has('error'), 'expired never loops or retries');
  for (const boundary of ['return', 'account']) {
    await open('oauth', true); await page.evaluate(() => { window.fixtureRegionMode = 'delayed'; });
    await picker().selectOption('CA'); await click(confirm()); await page.waitForFunction(() => window.fixtureFinish);
    check(await page.getByRole('button', { name: 'Checking…', exact: true }).isDisabled(), 'pending confirmation blocks double submit');
    if (boundary === 'return') await click(page.getByRole('link', { name: 'Go to sign in' }));
    else await page.evaluate(() => window.fixtureChangeAccount());
    await page.evaluate(() => window.fixtureFinish());
    if (boundary === 'account') await page.locator('.signup-region [role="alert"]').waitFor();
    else await page.getByLabel('Email or Username').waitFor();
    check(await page.evaluate(() => !window.fixtureAuth.user) && !new URL(page.url()).pathname.startsWith('/app'), `late ${boundary} response cannot sign in`);
    check((await posts()).length === 1, `late ${boundary} no replay`);
  }
  await open('ordinary', false, 'https://untrusted.invalid');
  await page.getByLabel('Email or Username').fill('fixture'); await page.getByLabel('Password', { exact: true }).fill('fixture-password');
  await click(page.getByRole('button', { name: 'Log in', exact: true })); await page.getByRole('heading', { name: 'Fixture signed in 999' }).waitFor();
  check(new URL(page.url()).pathname === '/app' && !(await posts()).some(c => c.url.endsWith('/region')), 'ordinary login unchanged, external next rejected');
  await open('wrong-status'); await page.getByLabel('Email or Username').fill('fixture'); await page.getByLabel('Password', { exact: true }).fill('fixture-password');
  await click(page.getByRole('button', { name: 'Log in', exact: true }));
  await page.getByText('Fixture response', { exact: true }).first().waitFor();
  check(!await picker().count(), 'wrong status cannot open state confirmation');
  await page.setViewportSize({ width: 412, height: 915 }); await open('oauth', true); await picker().selectOption('CA');
  await page.screenshot({ path: '../output/playwright/sweep-signin-region.png' });
  check(external === 0 && realApi === 0, 'no external or real API traffic');
  return { checks, external, realApi };
}
