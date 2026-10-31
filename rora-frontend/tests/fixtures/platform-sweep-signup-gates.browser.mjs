// Playwright CLI run-code driver. No real accounts or external/API requests.
async (page) => {
  const origin = 'http://127.0.0.1:4223';
  const country = "Rora isn't available in your country yet.", adult = "Rora isn't available to people under 18 in your state yet.";
  let checks = 0, external = 0, unexpectedNetwork = 0;
  const check = (ok, name) => { if (!ok) throw Error(name); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; return route.abort(); }
    if (/^\/(rora|api|verses|uploads)\//.test(url.pathname)) { unexpectedNetwork++; return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const snap = () => page.locator('body').ariaSnapshot();
  const click = async locator => { await snap(); await locator.click(); };
  const open = async (view, scenario, extra = '') => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-signup-gates.html?view=${view}&scenario=${scenario}${view === 'oauth' ? '&token=fixture-setup-only&via=google' : ''}${extra}`);
    await page.waitForFunction(() => Array.isArray(window.fixtureCalls));
  };
  const posts = () => page.evaluate(() => window.fixtureCalls.filter(c => c.method === 'POST'));
  const completions = () => page.evaluate(() => window.fixtureCalls.filter(c => c.url?.endsWith('/complete-profile')));
  const birth = async () => {
    await page.getByLabel('Birth year', { exact: true }).waitFor(); await snap();
    for (const [label, value] of [['Birth year', '1995'], ['Birth month', '01'], ['Birth day', '01']]) await page.getByLabel(label, { exact: true }).selectOption(value);
  };
  const account = async view => {
    await birth();
    if (view === 'email') {
      await snap(); await page.getByLabel('Email', { exact: true }).fill('sweep-fixture@example.test');
      await page.getByLabel('Password', { exact: true }).fill('FixtureOnly!902');
      await page.getByLabel('Confirm password', { exact: true }).fill('FixtureOnly!902');
    }
    await click(page.getByRole('button', { name: 'Continue', exact: true }));
  };
  const complete = async view => {
    await account(view);
    if (view === 'email') {
      await page.getByLabel('Verification Code', { exact: true }).waitFor(); await snap();
      await page.getByLabel('Verification Code', { exact: true }).fill('123456');
      await click(page.locator('form').getByRole('button', { name: /Verify/ }));
    }
    await page.getByLabel('Username', { exact: true }).waitFor(); await snap();
    await page.getByLabel('Username', { exact: true }).fill('sweep_fixture');
    await page.getByLabel('Display Name (optional)', { exact: true }).fill('[sweep-test] Fixture');
    await page.getByRole('checkbox').check();
    await click(page.getByRole('button', { name: 'Create account and join Rora', exact: true }));
  };
  const selectRegion = async () => { await snap(); await page.getByLabel('State or territory').selectOption('CA'); };
  const region = () => page.getByRole('heading', { name: 'Choose your state to continue', exact: true });

  for (const width of [412, 1280]) {
    await page.setViewportSize({ width, height: 915 }); await open('email', 'country');
    await page.getByRole('heading', { name: country, exact: true }).waitFor();
    check(await page.locator('form,input,select').count() === 0, 'country refusal replaces signup form');
    check((await posts()).length === 0, 'country probe causes no signup mutation');
    check(await page.evaluate(() => document.activeElement?.tagName) === 'H1', 'gate heading owns focus');
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'gate fits viewport');
    await page.screenshot({ path: `../output/playwright/signup-country-${width}.png` });
    await click(page.getByRole('link', { name: 'Go to sign in', exact: true }));
    await page.getByLabel('Email or Username').waitFor(); await snap();
    await page.getByLabel('Email or Username').fill('fixture'); await page.getByLabel('Password', { exact: true }).fill('FixtureOnly!902');
    await click(page.getByRole('button', { name: 'Log in', exact: true }));
    await page.getByRole('heading', { name: 'Fixture signed in' }).waitFor();
    check(await page.evaluate(() => window.fixtureCalls.filter(c => c.method === 'LOGIN').length) === 1, 'country gate leaves existing-account login available');
  }
  await page.setViewportSize({ width: 412, height: 915 });
  for (const [view, scenario, extra] of [['oauth', 'country', ''], ['email', 'probe403', ''], ['email', 'success', '&error=country_not_available'], ['oauth', 'success', '&error=region_requires_adult']]) {
    await open(view, scenario, extra); await page.getByRole('heading', { name: extra.includes('adult') ? adult : country, exact: true }).waitFor();
    check((await posts()).length === 0, 'probe/redirect refusal prevents profile submit');
    check(await page.locator('input,select').count() === 0, 'redirect token cannot override terminal gate');
  }
  await open('login', 'country'); await page.getByRole('link', { name: 'Create an account' }).waitFor();
  await click(page.getByRole('link', { name: 'Create an account' })); await page.getByRole('heading', { name: country }).waitFor();
  check((await posts()).length === 0, 'login signup entry probes before starting signup');
  await open('login', 'login-adult'); await page.getByLabel('Email or Username').waitFor(); await snap();
  await page.getByLabel('Email or Username').fill('fixture'); await page.getByLabel('Password', { exact: true }).fill('FixtureOnly!902');
  await click(page.getByRole('button', { name: 'Log in', exact: true })); await page.getByText(adult, { exact: true }).waitFor();
  check(!new URL(page.url()).pathname.endsWith('/app'), 'server adult-state login refusal never enters app');

  for (const scenario of ['probe503', 'waitlist']) {
    await open('email', scenario); await page.getByLabel('Birth year').waitFor();
    check(await page.getByRole('heading', { name: country }).count() === 0, 'unavailable probe does not invent a country refusal');
  }
  for (const view of ['email', 'oauth']) {
    await open(view, 'held201'); await complete(view); await page.getByRole('heading', { name: 'Fixture signed in' }).waitFor();
    check(await page.evaluate(() => window.fixtureUser?.ageSignalPending === true && window.fixtureUser?.eligibilityReviewRequired === true), '201 keeps the known account in its pending age state');
    check((await completions()).length === 1, 'held 201 never resubmits account creation');
    await open(view, 'removed503'); await complete(view); await page.getByText('Fixture service unavailable', { exact: true }).waitFor();
    check(await page.evaluate(() => window.fixtureApplied.length === 0), 'removed 503 accountCreated shape never adopts an account');
    check((await completions()).length === 1, 'removed 503 outcome never triggers automatic signup resend');
    await open(view, 'eligibility-country'); await account(view); await page.getByRole('heading', { name: country }).waitFor();
    check((await posts()).length === 1, 'eligibility refusal prevents email/provider completion');
    if (view === 'email') {
      await open(view, 'start-country'); await account(view); await page.getByRole('heading', { name: country }).waitFor();
      check((await posts()).length === 2, 'authoritative email-start refusal replaces form');
    }
    for (const [scenario, title] of [['complete-country', country], ['complete-adult', adult]]) {
      await open(view, scenario); await complete(view); await page.getByRole('heading', { name: title }).waitFor();
      check((await completions()).length === 1 && await page.locator('form').count() === 0, 'authoritative completion gate cannot be resubmitted');
    }
    await open(view, 'success'); await complete(view); await page.getByRole('heading', { name: 'Fixture signed in' }).waitFor();
    check((await completions()).length === 1 && !('region' in (await completions())[0].body), 'normal signup never asks for or sends region');

    await open(view, 'region'); await complete(view); await region().waitFor();
    check((await completions()).length === 1, '428 waits for explicit state selection');
    check(await page.evaluate(() => document.activeElement?.tagName) === 'H1', 'region transition focuses heading');
    await click(page.getByRole('button', { name: 'Continue', exact: true }));
    await page.getByText('Choose your state to continue.', { exact: true }).waitFor();
    check((await completions()).length === 1, 'empty state never resubmits');
    await selectRegion();
    check((await completions()).length === 1, 'selecting state does not autosubmit');
    const box = await page.getByLabel('State or territory').boundingBox(); check(box.height >= 48, 'state target is 48px or taller');
    check((await page.getByRole('button', { name: 'Continue', exact: true }).boundingBox()).height >= 48, 'state submit target is 48px or taller');
    check(await page.evaluate(() => ![location.href, ...Object.values(localStorage), ...Object.values(sessionStorage)].some(v => String(v).includes('fixture-setup-only') || String(v).includes('1995-01-01') || String(v).includes('"region"'))), 'signup token birthday and region remain out of persistent stores and URL');
    await page.screenshot({ path: `../output/playwright/signup-region-${view}.png` });
    await click(page.getByRole('button', { name: 'Continue', exact: true })); await page.getByRole('heading', { name: 'Fixture signed in' }).waitFor();
    const calls = await completions(), first = calls[0].body, second = calls[1].body;
    check(second.region === 'CA', 'only the explicitly selected state is added');
    delete second.region;
    check(calls.length === 2 && JSON.stringify(first) === JSON.stringify(second), 'continuation preserves complete payload including legal idempotency and age receipt');
    check(calls.every(c => c.config.withCredentials === true), 'signup request credential mode unchanged');

    for (const [scenario, title] of [['region-adult', adult], ['region-country', country]]) {
      await open(view, scenario); await complete(view); await region().waitFor(); await selectRegion();
      await click(page.getByRole('button', { name: 'Continue', exact: true })); await page.getByRole('heading', { name: title }).waitFor();
      check((await completions()).length === 2 && await page.getByLabel('State or territory').count() === 0, 'state/country refusal ends fallback without loop');
    }
    await open(view, 'region-network'); await complete(view); await region().waitFor(); await selectRegion();
    await click(page.getByRole('button', { name: 'Continue', exact: true })); await page.getByText("We couldn't confirm account setup. Go to sign in to check your account.", { exact: true }).waitFor();
    check(await page.getByRole('button', { name: 'Continue', exact: true }).isDisabled() && (await completions()).length === 2, 'uncertain continuation stops blind resubmission');
    await open(view, 'region'); await complete(view); await region().waitFor(); await selectRegion();
    await page.evaluate(() => window.fixtureChangeAccount()); await click(page.getByRole('button', { name: 'Continue', exact: true }));
    await page.getByText('This signup session changed. Go to sign in to continue.').waitFor();
    check((await completions()).length === 1, 'region continuation cannot cross session');
    await open(view, 'region-delayed'); await complete(view); await region().waitFor(); await selectRegion();
    await click(page.getByRole('button', { name: 'Continue', exact: true })); await page.waitForFunction(() => window.fixturePending);
    check(await page.getByRole('button', { name: 'Checking…', exact: true }).isDisabled(), 'pending continuation cannot double-submit');
    await page.evaluate(() => { window.fixtureChangeAccount(); window.fixturePending.resolve({ data: { user: { id: 999 } } }); });
    await page.getByRole('button', { name: 'Continue', exact: true }).waitFor();
    check(await page.evaluate(() => window.fixtureApplied.length) === 0, 'late continuation response cannot replace new session');
    await open(view, 'malformed'); await complete(view); await page.getByText('Fixture malformed refusal', { exact: true }).waitFor();
    check(await region().count() === 0 && (await completions()).length === 1, 'wrong-status region code never opens fallback');
  }

  const birthdayOpen = async () => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-birthday.html?view=completion&required=true`);
    await birth(); await click(page.getByRole('button', { name: 'Save and continue', exact: true })); await page.waitForFunction(() => window.fixturePending);
  };
  await birthdayOpen();
  await page.evaluate(() => window.fixturePending.reject({ response: { status: 409, data: { code: 'birthday_locked', birthdayRequired: false } } }));
  await page.getByRole('heading', { name: 'Birthday corrections', exact: true }).waitFor();
  check((await posts()).length === 1 && await page.locator('form,select').count() === 0, 'exact birthday conflict is idempotent completion');
  for (const data of [{ code: 'birthday_locked' }, { code: 'birthday_locked', birthdayRequired: true }, { code: 'unknown', birthdayRequired: false }]) {
    await birthdayOpen(); await page.evaluate(data => window.fixturePending.reject({ response: { status: 409, data } }), data);
    await page.getByText("We couldn't save your birthday. Please try again.", { exact: true }).waitFor();
    check(await page.getByLabel('Birth year').inputValue() === '1995' && await page.evaluate(() => window.fixtureApplied.length) === 0, 'incomplete birthday conflict does not mark saved');
  }
  await birthdayOpen(); await page.evaluate(() => { window.fixtureChangeAccount(); window.fixturePending.reject({ response: { status: 409, data: { code: 'birthday_locked', birthdayRequired: false } } }); });
  await page.waitForFunction(() => !document.querySelector('button.auth-entry-submit')?.disabled);
  check(await page.evaluate(() => window.fixtureApplied.length) === 0 && await page.getByLabel('Birth year').inputValue() === '', 'late birthday conflict cannot overwrite other account');
  check(external === 0 && unexpectedNetwork === 0, 'zero external or real API requests');
  return { checks, external, unexpectedNetwork, proof: 'actual shared components, synthetic accounts and server-shaped responses; no installed/live/store verdict' };
}
