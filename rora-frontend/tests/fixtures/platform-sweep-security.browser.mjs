// Run through playwright-cli run-code --filename; local mocked XHR, no backend.
async (page) => {
  const origin = 'http://127.0.0.1:4197';
  const counts = {};
  const captured = [];
  let outbound = 0;
  let checks = 0;
  const check = (ok, label) => { if (!ok) throw new Error(label); checks++; };
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) { outbound++; return route.abort(); }
    if (!url.pathname.startsWith('/__sweep_api__/')) return route.continue();
    const path = url.pathname.replace('/__sweep_api__', '');
    counts[path] = (counts[path] || 0) + 1;
    const headers = request.headers();
    captured.push({ path, method: request.method(), body: request.postData(), headers });
    if (path === '/slow' || path === '/cancel') return; // let the real XHR timeout/abort
    const status = path === '/csrf-retry' && counts[path] === 1 ? 403
      : path === '/csrf-twice' ? 403 : path === '/failure' ? 503 : 200;
    const body = path === '/rora/main/csrf' ? { token: 'local-fixture-csrf' }
      : status === 403 ? { code: 'csrf_invalid' } : { ok: status === 200 };
    return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.goto(`${origin}/tests/fixtures/platform-sweep-security.html`);
  await page.waitForFunction(() => !!window.sweepTransport);
  check(await page.evaluate(() => window.sweepTransport.version) === '1.21.0', 'actual dependency version');
  await page.evaluate(() => window.sweepTransport.read());
  await page.evaluate(() => window.sweepTransport.json('/csrf-retry'));
  const first = captured.filter(row => row.path === '/csrf-retry');
  check(first.length === 2, 'CSRF invalid gets one recovery');
  check(first.every(row => row.headers['x-csrf-token'] === 'local-fixture-csrf'
    && row.headers['idempotency-key'] === 'fixture-json-operation'
    && row.headers['x-requested-with'] === 'XMLHttpRequest'), 'required headers preserved');
  check(first[0].body === first[1].body && first[0].headers['x-request-id'] === first[1].headers['x-request-id'], 'CSRF replay exact payload and request identity');
  const twice = await page.evaluate(() => window.sweepTransport.json('/csrf-twice').catch(e => e.response.status));
  check(twice === 403 && counts['/csrf-twice'] === 2, 'CSRF recovery bounded at one');
  await page.evaluate(() => window.sweepTransport.reader());
  const reader = captured.find(row => row.path === '/verses/aesthetic/posts/create');
  check(reader.headers['content-type'].startsWith('multipart/form-data; boundary='), 'browser multipart boundary');
  check(reader.headers['idempotency-key'] === 'fixture-reader-operation'
    && reader.body.includes('"idempotencyKey":"fixture-reader-operation"')
    && reader.body.includes('[sweep-test] fixture'), 'Reader durable multipart identity');
  check(await page.evaluate(() => window.sweepTransport.timeout()) === 'ECONNABORTED', 'XHR timeout');
  check(counts['/slow'] === 1, 'no blind resend on timeout');
  check(await page.evaluate(() => window.sweepTransport.cancel()) === 'ERR_CANCELED', 'abort signal');
  check(counts['/cancel'] === 1, 'no resend on cancellation');
  const failure = await page.evaluate(() => window.sweepTransport.json('/failure').catch(e => e.response.status));
  check(failure === 503 && counts['/failure'] === 1, 'server failure is returned without mutation retry');
  const policy = await page.evaluate(async () => {
    const { openResourceUrl } = await import('/src/api/resourceNavigation.js');
    const opened = [];
    const original = window.open;
    window.open = (...args) => opened.push(args);
    try {
      const refused = ['javascript:void(0)', 'data:text/plain,fixture', 'file:///fixture', 'https://user:pass@example.invalid/file'].map(openResourceUrl);
      const valid = openResourceUrl('https://example.invalid/file?sig=fixture%2Bvalue');
      return { refused, valid, opened };
    } finally { window.open = original; }
  });
  check(policy.refused.every(value => value === false) && policy.valid && policy.opened.length === 1
    && policy.opened[0][2] === 'noopener,noreferrer', 'browser resource navigation boundary');
  const runtime = await page.evaluate(async () => {
    const { default: http } = await import('/src/axios.jsx');
    let nodeAdapterUnavailable = false;
    try { http.getAdapter('http'); } catch { nodeAdapterUnavailable = true; }
    return { credentials: http.defaults.withCredentials, adapter: http.getAdapter(http.defaults.adapter).adapterName, nodeAdapterUnavailable };
  });
  check(runtime.credentials && runtime.adapter === 'xhr' && runtime.nodeAdapterUnavailable, 'browser adapter and credentials');
  check(outbound === 0, 'zero external network requests');
  return { pass: true, checks, version: '1.21.0', counts, outbound, runtime };
}
