import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright';
let server, browser; const checks = [];
const check = (name, value) => { assert.ok(value, name); checks.push(name); };
try {
  server = await createServer({ root: fileURLToPath(new URL('../..', import.meta.url)), server: { host: '127.0.0.1', port: 4189, strictPort: true }, logLevel: 'error' });
  await server.listen(); browser = await chromium.launch({ headless: true });
  const page = await browser.newPage(); page.setDefaultTimeout(10000);
  let posts = 0;
  await page.route('**/rora/main/content/create', async route => { posts++; check('real composer POST carries a durable operation identity', Boolean(route.request().headers()['idempotency-key'])); await route.abort(); });
  await page.route('**/rora/main/actions/main_post/*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ state: 'confirmed', result: { id: 491 } }) }));
  const errors = []; page.on('pageerror', error => { errors.push(error.message); process.stderr.write(`Fixture runtime: ${error.message}\n`); });
  await page.goto('http://127.0.0.1:4189/tests/fixtures/phase6-recovery.html');
  const input = page.getByPlaceholder('What is happening in Main?');
  await input.fill('A durable post from the real Main composer.');
  await page.reload();
  await input.waitFor();
  check('Main composer restores authored text after a browser reload', await input.inputValue() === 'A durable post from the real Main composer.');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('contentinfo').getByRole('button', { name: 'Publish', exact: true }).click();
  await page.getByText('The outcome is unknown.', { exact: false }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Check outcome', exact: true }).click();
  await page.getByText('Submission confirmed.', { exact: true }).waitFor();
  check('real Main composer reconciles a lost response after reload without a second publish', posts === 1);
  const hub = await page.evaluate(async () => {
    const { createReliableSendController, createBrowserHubRecovery } = window.phase6;
    const recovery = createBrowserHubRecovery(); let sends = 0;
    const transport = { send: async () => { sends++; throw { category: 'network_ambiguous', retryable: true, ambiguous: true }; } };
    const scope = { accountId: 701, verseId: 51, roomId: 52, channelId: 53 };
    const first = createReliableSendController({ transport, ...recovery }); first.bindScope(scope, { canWrite: true });
    first.setDraftText('Persist the original Channel Hub intent'); await first.send(); first.dispose();
    const next = createReliableSendController({ transport, ...createBrowserHubRecovery() }); next.bindScope(scope, { canWrite: true });
    const beforeRetry = next.getViewModel(); await next.retry(); const afterRetry = next.getViewModel(); next.dispose();
    return { sends, before: beforeRetry.failure, after: afterRetry.failure };
  });
  check('Channel Hub controller restores a submitted action and retries explicitly through its original contract', hub.sends === 2 && hub.before?.ambiguous && hub.after?.ambiguous);
  const quota = await page.evaluate(async () => {
    const { createReliableSendController, createBrowserHubRecovery } = window.phase6;
    let sends = 0;
    const scope = { accountId: 701, verseId: 61, roomId: 62, channelId: 63 };
    const controller = createReliableSendController({ transport: { send: async () => { sends++; } }, ...createBrowserHubRecovery() });
    controller.bindScope(scope, { canWrite: true }); controller.setDraftText('Previous saved text');
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
    try {
      controller.setDraftText('Keep the unsaved change visible');
      const draft = controller.getViewModel().draft;
      await controller.send();
      return { sends, draft, failure: controller.getViewModel().failure };
    } finally { Storage.prototype.setItem = original; controller.dispose(); }
  });
  check('Channel Hub quota failure preserves the live draft, warns, and blocks network dispatch', quota.sends === 0 && quota.draft.text === 'Keep the unsaved change visible' && quota.draft.storageNotice && quota.failure?.category === 'storage_unavailable');
  await page.evaluate(() => window.phase6.nativeSessionBoundary.reset(702));
  await page.goto('http://127.0.0.1:4189/tests/fixtures/phase6-recovery.html?account=702');
  await input.waitFor(); check('account switch clears the previous account draft from the actual store', await input.inputValue() === '');
  check('no browser runtime errors', errors.length === 0);
  process.stdout.write(JSON.stringify({ passed: checks, errors }, null, 2) + '\n');
} finally { await browser?.close(); await server?.close(); }
