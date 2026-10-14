import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { webkit } from '/Users/josh/Projects/rora-ios-admin-f22/rora-admin-portal/node_modules/playwright/index.mjs';

const source = '/Users/josh/Projects/rora-ios-admin-f22/backend-logic/priv-portal-dist';
const prefix = '/p/test-token';
const result = [];
for (const recoveryStatus of [200, 401]) {
  let recovered = false, loginPosts = 0;
  const reads = [], external = [], observed = [], pageErrors = [];
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://fixture');
    const p = url.pathname.slice(prefix.length);
    observed.push({method: req.method, path: url.pathname});
    const json = (status, value, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(value)); };
    if (!url.pathname.startsWith(prefix)) return json(404, {});
    if (p === '/csrf') return json(200, { token: 'fixture-csrf' }, { 'set-cookie': 'priv_csrf=fixture-csrf; Path=/p/test-token; SameSite=Strict' });
    if (p === '/auth/login') { loginPosts += 1; return json(500, { error: 'Unexpected login fixture' }); }
    if (p === '/auth/me') {
      reads.push({ method: req.method, existingCookie: (req.headers.cookie || '').includes('priv_session=existing-session-fixture'), phase: recovered ? 'recovered' : 'unavailable' });
      if (!recovered) return json(503, { code: 'database_unavailable', error: 'private fixture diagnostic' });
      if (recoveryStatus === 401) return json(401, { error: 'Unauthorized' }, { 'set-cookie': 'priv_session=; Max-Age=0; Path=/p/test-token; HttpOnly; SameSite=Strict' });
      return json(200, { account: { id: 'fixture-admin', username: 'fixture', tier: 'mod', status: 'active' }, availableActions: ['view_moderation_stats'] });
    }
    if (p.startsWith('/assets/')) {
      const file = path.join(source, p);
      if (!file.startsWith(source + '/assets/')) return json(404, {});
      try { const raw = await fs.readFile(file); res.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : 'text/css' }); return res.end(raw); } catch { return json(404, {}); }
    }
    if (req.headers.accept?.includes('text/html')) {
      const html = (await fs.readFile(path.join(source, 'index.html'), 'utf8'))
        .replace('<base data-portal-base="true" href="/" />', `<base data-portal-base="true" href="${prefix}/" />`);
      res.writeHead(200, { 'content-type': 'text/html' }); return res.end(html);
    }
    if (p === '/moderation/stats') return json(200, { pendingReview: 0, flagged: 0 });
    return json(404, { error: 'Unconfigured isolated fixture' });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await webkit.launch({ headless: true });
  try {
    const context = await browser.newContext();
    context.setDefaultTimeout(10000);
    context.setDefaultNavigationTimeout(10000);
    await context.route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.origin === origin) return route.continue();
      external.push(u.origin); return route.abort('blockedbyclient');
    });
    await context.addCookies([{ name: 'priv_session', value: 'existing-session-fixture', domain: '127.0.0.1', path: prefix, httpOnly: true, sameSite: 'Strict', secure: false }]);
    const page = await context.newPage();
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(origin + prefix + '/');
    await page.getByRole('button', { name: 'Check session again', exact: true }).waitFor();
    assert.equal(await page.getByRole('alert').textContent(), "Rora's database is temporarily unavailable. Please try again shortly.");
    assert((await context.cookies(origin + prefix)).some(c => c.name === 'priv_session' && c.value === 'existing-session-fixture'));
    assert.equal(await page.getByLabel('Username').count(), 0);
    recovered = true;
    await page.getByRole('button', { name: 'Check session again', exact: true }).click();
    if (recoveryStatus === 200) {
      await page.waitForURL('**/dashboard');
      assert((await context.cookies(origin + prefix)).some(c => c.name === 'priv_session' && c.value === 'existing-session-fixture'));
    } else {
      await page.getByLabel('Username').waitFor();
      assert(!(await context.cookies(origin + prefix)).some(c => c.name === 'priv_session'));
    }
    assert.equal(await page.getByRole('button', { name: 'Check session again', exact: true }).count(), 0);
    assert.equal(loginPosts, 0);
    assert(reads.length >= 2);
    assert(reads.every(r => r.method === 'GET' && r.existingCookie));
    assert(reads.some(r => r.phase === 'unavailable') && reads.some(r => r.phase === 'recovered'));
    assert.deepEqual(external, []);
    result.push({ recoveryStatus, pass: true, actualHttpSessionReads: reads, loginPosts, externalRequests: 0, cookieRetainedDuringOutage: true, finalCookieExpected: recoveryStatus === 200 ? 'preserved' : 'cleared by definite 401', compiledSource: 'f22b022516dac28d36918450cd48e34be563396c' });
  } catch (error) {
    console.log(JSON.stringify({recoveryStatus, observed, reads, external, pageErrors}));
    throw error;
  } finally { await browser.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}
const receipt = { engine: 'Playwright WebKit; local HTTP server, no request-fulfill auth mocks', limitation: 'Isolated fixtures; not production TLS/Secure-cookie or owner credential verification', cases: result };
await fs.writeFile(new URL('./real-http-session-recovery.json', import.meta.url), JSON.stringify(receipt, null, 2) + '\n');
console.log(JSON.stringify(receipt, null, 2));
