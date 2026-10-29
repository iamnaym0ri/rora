// Run through playwright-cli run-code --filename. No provider/API traffic leaves the browser.
async (page) => {
  const origin = 'http://127.0.0.1:4207';
  let availability = 'ready', eligible = true;
  let checks = 0, blockedExternal = 0, unexpected = 0, eligibilityReads = 0;
  const starts = [], providerReads = [];
  const check = (ok, label) => { if (!ok) throw new Error(label); checks++; };
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/rora/main/auth/apple/start') {
      // Capture only contract fields; OAuth traces/state are deliberately excluded from evidence.
      starts.push({ method: request.method(), intent: url.searchParams.get('intent'), next: url.searchParams.get('next') });
      return route.fulfill({ contentType: 'text/html', body: '<h1>Mock Apple handoff</h1>' });
    }
    if (url.origin !== origin) { blockedExternal++; return route.abort(); }
    if (url.pathname === '/rora/main/auth/providers') {
      providerReads.push(availability);
      if (availability === 'failure') return json({}, 503);
      if (availability === 'malformed') return json({});
      return json({ providers: { apple: { available: availability === 'ready' }, google: { available: true }, discord: { available: true } } });
    }
    if (url.pathname === '/rora/main/auth/signup/mode') return json({ mode: 'public' });
    if (url.pathname === '/rora/main/auth/oauth/link-context') return json({});
    if (url.pathname === '/rora/main/csrf') return json({ token: 'local-fixture-csrf' });
    if (url.pathname === '/rora/main/auth/signup/eligibility') {
      eligibilityReads++;
      check(request.method() === 'POST' && JSON.parse(request.postData()).birthDate === '1995-01-01', 'adult fixture birthday screened before signup');
      return eligible ? json({ eligible: true }) : json({ code: 'eligibility_review_required', message: 'Fixture eligibility refused' }, 403);
    }
    if (url.pathname.startsWith('/rora/')) { unexpected++; return json({ code: 'unexpected_fixture_route' }, 500); }
    return route.continue();
  });
  const open = async (view, mode = 'ready') => {
    availability = mode;
    await page.goto(`${origin}/tests/fixtures/platform-sweep-auth.html?view=${view}&next=%2Fmain%3Ftab%3Dmessages`);
    await page.waitForFunction(() => window.sweepAuthReady);
    await page.getByRole('button', { name: view === 'login' ? 'Continue with Google' : 'Sign up with Google', exact: true }).waitFor();
    // Snapshot actual controls before interactions; selectors below come from these real screens.
    await page.locator('body').ariaSnapshot();
  };
  for (const view of ['login', 'signup']) {
    for (const mode of ['ready', 'unavailable', 'malformed', 'failure']) {
      await open(view, mode);
      const apple = page.getByRole('button', { name: view === 'login' ? 'Continue with Apple' : 'Sign up with Apple', exact: true });
      if (mode === 'ready') await apple.waitFor();
      check(await apple.count() === (mode === 'ready' ? 1 : 0), `${view} Apple visibility: ${mode}`);
      check(await page.evaluate(() => window.sweepAuthFlags.apple) === true, 'actual build default enables eligibility');
      if (mode === 'ready') check((await page.locator('.auth-entry-oauth-btn').first().getAttribute('class')).includes('is-apple'), 'Apple leads provider order');
    }
  }
  await open('login');
  await page.getByRole('button', { name: 'Continue with Apple', exact: true }).click();
  await page.getByRole('heading', { name: 'Mock Apple handoff' }).waitFor();
  check(starts.length === 1 && starts[0].method === 'GET' && starts[0].intent === 'login' && starts[0].next === '/main?tab=messages', 'login provider path/intent/safe next');

  await open('signup');
  await page.getByRole('button', { name: 'Sign up with Apple', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: /birthday/i }).waitFor();
  check(starts.length === 1 && eligibilityReads === 0, 'missing birthday prevents OAuth and eligibility request');
  for (const [label, value] of [['Birth year', '1995'], ['Birth month', '01'], ['Birth day', '01']]) await page.getByLabel(label, { exact: true }).selectOption(value);
  eligible = false;
  await page.locator('body').ariaSnapshot();
  await page.getByRole('button', { name: 'Sign up with Apple', exact: true }).click();
  await page.getByText('Fixture eligibility refused', { exact: true }).waitFor();
  check(starts.length === 1 && eligibilityReads === 1, 'server refusal prevents OAuth');

  eligible = true;
  await open('signup');
  for (const [label, value] of [['Birth year', '1995'], ['Birth month', '01'], ['Birth day', '01']]) await page.getByLabel(label, { exact: true }).selectOption(value);
  await page.locator('body').ariaSnapshot();
  await page.getByRole('button', { name: 'Sign up with Apple', exact: true }).click();
  await page.getByRole('heading', { name: 'Mock Apple handoff' }).waitFor();
  check(starts.length === 2 && starts[1].intent === 'signup' && starts[1].next === '/main?tab=messages' && eligibilityReads === 2, 'eligible adult fixture reaches signup provider only after screen');
  check(unexpected === 0, 'no account creation or unexpected API mutation');
  check(blockedExternal === 0, 'no external requests other than locally fulfilled mock start');
  return { pass: true, checks, starts, providerReads, eligibilityReads, unexpected, blockedExternal, proof: 'actual screens; mocked APIs and web OAuth destination; no native or provider proof' };
}
