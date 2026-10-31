async page => {
  const origin = 'http://127.0.0.1:4246', checks = [], external = [], realApi = [], errors = [];
  const check = (ok, name) => { if (!ok) throw Error(name); checks.push(name); };
  page.setDefaultTimeout(10000); page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external.push(url.origin); return route.abort(); }
    if (/^\/(rora|verses|api)\//.test(url.pathname)) { realApi.push(url.pathname); return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const open = async scenario => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-cs5.html?scenario=${scenario}`);
    if (scenario === 'session') { await page.getByLabel('Birth year').waitFor(); return; }
    await page.getByLabel('Email or Username').fill('fixture');
    await page.getByLabel('Password', { exact: true }).fill('fixture-password');
    await click(page.getByRole('button', { name: 'Log in', exact: true }));
    if (scenario === 'two-factor') {
      await page.getByLabel('Verification code').waitFor();
      check(await page.getByLabel('Birth year').count() === 0, 'birthday prompt never precedes second factor');
      await page.getByLabel('Verification code').fill('123456');
      await click(page.getByRole('button', { name: 'Verify and sign in', exact: true }));
    }
    await page.getByLabel('Birth year').waitFor();
  };
  const birth = async () => {
    await page.locator('body').ariaSnapshot();
    for (const [label, value] of [['Birth year', '1995'], ['Birth month', '01'], ['Birth day', '01']]) await page.getByLabel(label, { exact: true }).selectOption(value);
  };
  const posts = () => page.evaluate(() => window.fixtureCalls.filter(c => c.url.endsWith('/complete-birthday')));
  for (const width of [412, 1280]) for (const scenario of ['password', 'two-factor', 'session']) {
    await page.setViewportSize({ width, height: 915 }); await open(scenario);
    check(await page.getByRole('heading', { name: 'Fixture content for 999' }).count() === 0, 'missing birthday suspends protected content');
    check(await page.getByText('Once saved, you cannot edit your birthday yourself.', { exact: false }).count() === 1, 'lock explained before save');
    check((await posts()).length === 0, 'prompt does not autosubmit');
    await birth();
    await click(page.getByRole('link', { name: 'Contact support to correct a mistake', exact: true }));
    await page.getByRole('heading', { name: 'Contact us', exact: true }).waitFor();
    check(await page.locator('#privacy-requests').textContent().then(s => s.includes('You cannot edit a saved birthday yourself.')), 'support route available through birthday gate');
    await click(page.locator('.info-header').getByRole('button', { name: 'Back', exact: true }));
    check(await page.getByLabel('Birth year').inputValue() === '1995', 'birthday kept only in form through support roundtrip');
    check(await page.evaluate(() => ![location.href, ...Object.values(localStorage), ...Object.values(sessionStorage)].some(v => String(v).includes('1995-01-01'))), 'birthday absent from URL and browser stores');
    await click(page.getByRole('button', { name: 'Save and continue', exact: true }));
    await page.getByRole('heading', { name: 'Fixture content for 999' }).waitFor();
    check((await posts()).length === 1 && JSON.stringify((await posts())[0].body) === JSON.stringify({ birthDate: '1995-01-01' }), 'single existing completion endpoint and exact birthday payload');
    check(Boolean((await posts())[0].privacy), 'current privacy document header carried');
    check(await page.getByLabel('Birth year').count() === 0, 'confirmed birthday is locked');
    check(await page.evaluate(() => window.fixtureUnexpected.length === 0), 'only expected fixture endpoints');
  }
  for (const mode of ['locked', 'malformed', 'review']) {
    await open('session'); await birth(); await page.evaluate(mode => { window.fixtureSave = mode; }, mode);
    await click(page.getByRole('button', { name: 'Save and continue', exact: true }));
    if (mode === 'locked') {
      await page.getByRole('heading', { name: 'Fixture content for 999' }).waitFor();
      check(await page.getByLabel('Birth year').count() === 0, 'explicit 409 birthdayRequired false is completed and locked');
    } else if (mode === 'malformed') {
      await page.getByText("We couldn't save your birthday. Please try again.", { exact: true }).waitFor();
      check(await page.getByLabel('Birth year').inputValue() === '1995', 'incomplete conflict keeps birthday input without assuming completion');
      check(await page.getByRole('heading', { name: 'Fixture content for 999' }).count() === 0, 'incomplete conflict does not grant content access');
    } else {
      await page.getByRole('heading', { name: 'Let’s review your birthday', exact: true }).waitFor();
      check(await page.getByLabel('Birth year').count() === 0, 'review restriction removes editable field');
      check(await page.getByRole('heading', { name: 'Fixture content for 999' }).count() === 0, 'review restriction keeps content suspended');
      check(await page.getByRole('link', { name: 'Contact us about your birthday' }).count() === 1, 'review retains support');
    }
    check((await posts()).length === 1, 'no automatic repeated birthday write');
  }
  await page.setViewportSize({ width: 412, height: 915 }); await open('session');
  await page.screenshot({ path: '../output/playwright/cs5-birthday-phone.png' });
  check(external.length === 0 && realApi.length === 0 && errors.length === 0, 'zero external/real API/runtime errors');
  return { checks: checks.length, assertions: checks, external, realApi, errors, proof: 'existing actual AuthProvider, Login, BirthdayCompletion and Contact; synthetic age responses only, no account or phone action' };
}
