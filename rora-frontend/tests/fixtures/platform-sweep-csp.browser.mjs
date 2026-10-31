// Playwright CLI runner; actual response policy from vercel.json, entirely local/mocked.
async page => {
  const origin = 'http://127.0.0.1:4211';
  const external = [], sockets = [];
  const check = (ok, label) => { if (!ok) throw Error(label); };
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (['127.0.0.1', 'localhost'].includes(url.hostname)) return route.continue();
    external.push(url.hostname + url.pathname);
    if (url.pathname === '/fixture-api') return route.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': origin }, body: '{"ok":true}' });
    if (url.pathname === '/pixel.svg') return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="blue"/></svg>' });
    if (url.pathname === '/rora/main/auth/apple/start') return route.fulfill({ contentType: 'text/html', body: '<h1>Mock OAuth destination</h1>' });
    return route.abort();
  });
  // Playwright's WebSocket route can bypass CSP. Intercept ONLY the permitted
  // fixture socket; the unlisted negative control must reach the native CSP check.
  // The positive socket is plumbing evidence; the allowed host is also checked statically.
  await page.routeWebSocket('wss://fixture.livekit.cloud/fixture', socket => { sockets.push(new URL(socket.url()).hostname); });
  const response = await page.goto(`${origin}/login`);
  check((await response.headerValue('content-security-policy')).includes("frame-ancestors 'none'"), 'real enforcing response header');
  await page.waitForFunction(() => window.cspFixture?.done || window.cspFixture?.error);
  const state = await page.evaluate(() => window.cspFixture);
  check(!state.error, 'fixture must complete');
  for (const [name, result] of Object.entries(state.results)) check(result === true, name);
  check(sockets.length === 1 && sockets[0] === 'fixture.livekit.cloud', 'unlisted WebSocket never reaches transport');
  check(!external.some(url => url.startsWith('unlisted.invalid')), 'unlisted HTTP requests never reach transport');
  await page.locator('body').ariaSnapshot();
  await page.getByRole('link', { name: 'Mock OAuth' }).click();
  await page.getByRole('heading', { name: 'Mock OAuth destination' }).waitFor();
  const navigationAllowed = page.url().startsWith('https://api.rorasocial.com/rora/main/auth/apple/start');
  check(navigationAllowed, 'top-level OAuth redirect remains usable');
  const errors = [];
  page.on('console', msg => { if (/frame-ancestors|X-Frame-Options/i.test(msg.text())) errors.push(msg.text()); });
  await page.goto(`${origin}/attacker`);
  await page.waitForFunction(() => document.querySelectorAll('iframe').length === 2);
  await page.waitForTimeout(300);
  const framedHeadings = await Promise.all(page.frames().slice(1).map(frame => frame.getByRole('heading', { name: 'CSP fixture', exact: true }).count()));
  check(framedHeadings.length === 2 && framedHeadings.every(count => count === 0) && errors.length >= 2, 'same- and cross-origin framing refused');
  const paths = ['/', '/login', '/delete-account', '/community-guidelines', '/s/fixture', '/.well-known/assetlinks.json'];
  for (const path of paths) {
    const res = await page.request.get(origin + path);
    check(res.headers()['x-frame-options'] === 'DENY' && res.headers()['x-content-type-options'] === 'nosniff', `headers on ${path}`);
  }
  const cardErrors = [];
  page.on('console', msg => { if (/inline script|script-src/i.test(msg.text())) cardErrors.push(msg.text()); });
  await page.goto(`${origin}/s/fixture`);
  await page.locator('body').ariaSnapshot();
  const cardLink = await page.getByRole('link', { name: 'Open this on Rora' }).getAttribute('href');
  const shareCardInlineRedirectBlocked = page.url() === `${origin}/s/fixture` && cardErrors.length > 0;
  check(shareCardInlineRedirectBlocked && cardLink.endsWith('?rora_web=1'), 'reproduce server inline redirect compatibility dependency; plain link remains');
  await page.goto(`${origin}/s/compatible`);
  await page.getByRole('heading', { name: 'Local share destination' }).waitFor();
  const externalShareRedirectWorks = page.url() === `${origin}/s/post/999?rora_web=1`;
  check(externalShareRedirectWorks, 'proposed external client script preserves share handoff under CSP');
  await page.goto(`${origin}/s/untrusted`);
  await page.getByRole('link', { name: 'Open this on Rora' }).waitFor();
  check(page.url() === `${origin}/s/untrusted` && !external.some(url => url.startsWith('unlisted.invalid')), 'share script refuses an untrusted destination');
  // A refused form leaves Chromium's navigation wait pending. Test it last in
  // its own page, and observe the actual CSP event instead of waiting for a load.
  await page.goto(`${origin}/form-only`);
  await page.locator('body').ariaSnapshot();
  await page.getByRole('button', { name: 'Blocked form' }).click({ noWaitAfter: true });
  await page.waitForFunction(() => window.formViolations.includes('form-action'));
  check(!external.some(url => url.startsWith('unlisted.invalid')), 'form blocked before network');
  return { pass: true, browserProbes: Object.keys(state.results).length, results: state.results, violations: [...new Set([...state.violations, 'form-action'])], navigationAllowed, framingDenied: framedHeadings.length, headerPaths: paths, shareCardInlineRedirectBlocked, externalShareRedirectWorks, untrustedShareRedirectBlocked: true, releaseCompatible: false, externalMockRequests: external, sockets, actualExternalNetwork: 0, limits: 'static browser policy fixture; positive WSS is mocked plumbing plus static allowance, negative WSS uses native CSP; server must wire the external share script; not a Vercel deployment, full application build, native proof or real call' };
}
