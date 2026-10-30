// Run with the serve-only age fixture config. Actual Auth, hook, adapter,
// reporter and birthday gate; only native and server boundaries are mocked.
async page => {
  const origin = 'http://127.0.0.1:4227';
  let checks = 0, external = 0, unexpectedNetwork = 0; const refused = [];
  const check = (ok, label) => { if (!ok) throw Error(label); checks++; };
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) { external++; refused.push(url.origin + url.pathname); return route.abort(); }
    if (/^\/(rora|verses|api|uploads)\//.test(url.pathname)) { unexpectedNetwork++; refused.push(url.pathname); return route.abort(); }
    if (url.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
    return route.continue();
  });
  const click = async locator => { await page.locator('body').ariaSnapshot(); await locator.click(); };
  const dismissNotice = async () => {
    const notice = page.locator('.rora-service-dialog');
    await notice.waitFor({ state: 'visible', timeout: 1000 }).catch(() => {});
    if (await notice.isVisible()) { await click(notice.getByRole('button', { name: 'Close', exact: true })); await notice.waitFor({ state: 'hidden' }); }
  };
  const retry = async () => { await dismissNotice(); await click(page.locator('.auth-entry-card').getByRole('button', { name: 'Try again', exact: true })); };
  const reports = () => page.evaluate(() => window.fixtureCalls.filter(c => c.url === '/rora/main/account/age-signal'));
  const open = async () => {
    await page.goto(`${origin}/tests/fixtures/platform-sweep-age-recovery.html`);
    await page.getByRole('heading', { name: 'Fixture account signed out' }).waitFor();
    await page.waitForFunction(() => window.fixtureAuth?.loading === false);
  };
  const accept = async () => {
    await page.getByRole('heading', { name: 'Acceptance Required' }).waitFor();
    await page.locator('body').ariaSnapshot(); await page.getByRole('checkbox').check();
    await click(page.getByRole('button', { name: 'Accept and Continue', exact: true }));
  };
  await page.setViewportSize({ width: 412, height: 915 }); await open();
  check((await reports()).length === 0, 'signed out never prompts or reports');
  await page.evaluate(() => window.fixtureSeed());
  await page.getByRole('heading', { name: 'Acceptance Required' }).waitFor();
  check((await reports()).length === 0, 'pending signup waits for required legal consent');
  check(await page.getByRole('heading', { name: 'Confirm your age information' }).count() === 0, 'legal recovery is reachable before age gate');
  await accept();
  await page.getByRole('heading', { name: 'Confirm your age information' }).waitFor();
  await page.waitForFunction(() => window.fixtureCalls.some(c => c.url === '/rora/main/account/age-signal'));
  check(await page.locator('form,select,input').count() === 0, 'held store signal never asks to edit birthday');
  check(await page.evaluate(() => window.fixtureNativeReads) === 0, 'known signup retains its original receipt, with no new native prompt');
  check((await reports()).length === 1, 'first eligible mount makes one bounded report attempt');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pending gate fits phone width');
  const before = await page.evaluate(() => window.fixtureBoundary());
  await dismissNotice();
  await page.screenshot({ path: '../output/playwright/sweep-age-pending.png' });
  await retry();
  await page.getByText('We couldn’t confirm your age information. Try again, or contact us for help.', { exact: true }).waitFor();
  check((await reports()).length === 2, 'explicit retry is one attempt');
  check(JSON.stringify((await reports())[0].data) === JSON.stringify((await reports())[1].data), 'retry preserves the exact signup signal');
  await dismissNotice(); await click(page.getByRole('link', { name: 'Contact us for help' }));
  await page.getByRole('heading', { name: 'Contact us', exact: true }).waitFor();
  check((await reports()).length === 2, 'contact navigation does not replay report');
  await page.goBack(); await page.getByRole('heading', { name: 'Confirm your age information' }).waitFor();
  check((await reports()).length === 2, 'Back keeps held form without reporting');
  await page.evaluate(() => { window.fixtureAllowReport = true; window.fixtureMeFailure = true; });
  await retry();
  await page.getByText('We couldn’t confirm your age information. Try again, or contact us for help.', { exact: true }).waitFor();
  check((await reports()).length === 3, 'successful report with failed refresh remains retryable');
  await page.evaluate(() => { window.fixtureMeFailure = false; });
  await retry();
  await page.getByRole('heading', { name: 'Fixture account 999' }).waitFor();
  check((await reports()).length === 3, 'refresh retry does not resend an accepted report');
  check(JSON.stringify(await page.evaluate(() => window.fixtureBoundary())) === JSON.stringify(before), 'network failures preserve account generation');
  await page.evaluate(() => window.fixtureForeground({ isActive: true }));
  check((await reports()).length === 3, 'completed foreground does not reprompt or replay');
  check(await page.evaluate(() => window.fixtureNativeReads === 0 && window.fixtureListeners === 1), 'single lifecycle listener remains after gates');

  // A new document has no in-memory signup receipt. /me only exposes the
  // durable hold flags: legal recovery still runs, then a fresh native read.
  await open(); await page.evaluate(() => window.fixtureSeed({ pending: false }));
  await accept();
  await page.getByRole('heading', { name: 'Let’s review your birthday' }).waitFor();
  await page.waitForFunction(() => window.fixtureNativeReads === 1);
  check((await reports()).length === 1, 'cold held account reports even while birthday gate suspends routes');
  check(await page.locator('select,form').count() === 0, 'cold held account cannot loosen age by editing birthday');
  await page.evaluate(() => { window.fixtureAllowReport = true; window.fixtureForeground({ isActive: true }); });
  await page.getByRole('heading', { name: 'Fixture account 999' }).waitFor();
  check(await page.evaluate(() => window.fixtureNativeReads) === 1, 'foreground retry keeps the same cold-launch signal');
  check((await reports()).length === 2, 'foreground recovers held account with one retry');
  check(await page.evaluate(() => !window.fixtureCalls.some(c => c.url.includes('complete-birthday') || c.url.includes('complete-profile'))), 'age recovery never resends account creation or birthday mutation');
  check(external === 0 && unexpectedNetwork === 0, `zero external or real API requests: ${JSON.stringify(refused)}`);
  return { checks, external, unexpectedNetwork, proof: 'actual components, mocked native/server, synthetic account 999 only' };
}
