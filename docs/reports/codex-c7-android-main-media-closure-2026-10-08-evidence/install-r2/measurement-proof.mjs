// Isolated localhost proof of the prepared measurement seam. No ADB or phone
// access. The only process killed is the browser this script starts itself.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, execFileSync } from 'node:child_process';
const source = resolve(process.argv[2]), output = process.argv[3];
assert.ok(output, 'Source root and new output path required');
const R = '1605270d40847ee95a9d9c869b7c0fa3496cd683';
assert.equal(execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), R);
const { chromium } = createRequire(join(source, 'rora-frontend/package.json'))('@playwright/test');
const modules = new Set(['recoveryStore.js', 'durableRecoveryStorage.js', 'reliableActions.js', 'sessionBoundary.js']);
let posts = 0, child, browser;
const fixture = `<!doctype html><script type="module">
import {createRecoveryStore,attachRecoveryBoundary} from '/recoveryStore.js';
import {createDurableRecoveryStorage} from '/durableRecoveryStorage.js';
import {createReliableActions} from '/reliableActions.js';
import {createSessionBoundary} from '/sessionBoundary.js';
import {observeCheckpoint} from '/observer.mjs';
const storage=createDurableRecoveryStorage({storage:localStorage,indexedDB});if(!await storage.ready)throw Error('Storage unavailable');
const store=createRecoveryStore({storage}),boundary=createSessionBoundary();attachRecoveryBoundary(store,boundary);boundary.reset(1);await store.flush();
const actions=createReliableActions({store,boundary,uuid:()=> 'synthetic-r2-measurement',http:{post:async()=>{await fetch('/synthetic-send',{method:'POST'});return {data:{id:'synthetic-result'}};}}});
window.fixture={store,actions,observeCheckpoint};
</script>`;
const server = createServer((req, res) => {
  if (req.url === '/synthetic-send') { posts++; res.end('{}'); return; }
  res.setHeader('Content-Type', req.url === '/' ? 'text/html' : 'text/javascript');
  if (req.url === '/') res.end(fixture);
  else if (req.url === '/observer.mjs') res.end(readFileSync(new URL('./checkpoint-observer.mjs', import.meta.url)));
  else if (modules.has(req.url.slice(1))) res.end(readFileSync(join(source, 'rora-frontend/src/platform', req.url.slice(1))));
  else { res.statusCode = 404; res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`, profile = mkdtempSync(join(tmpdir(), 'rora-c7-r2-measurement-'));
const result = { R, startedAtUtc: new Date().toISOString(), scope: 'Isolated synthetic localhost; no phone or production access', profile };
async function open() {
  child = spawn(chromium.executablePath(), ['--headless=new', '--no-first-run', '--disable-background-networking', '--disable-component-update', '--disable-extensions', '--disable-sync', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
  const endpoint = await new Promise((resolve, reject) => {
    let diagnostic = ''; const timer = setTimeout(() => reject(Error('Browser startup timeout')), 15000);
    child.once('error', reject); child.stderr.on('data', data => { diagnostic += data; const match = diagnostic.match(/DevTools listening on (ws:\/\/[^\s]+)/); if (match) { clearTimeout(timer); resolve(match[1]); } });
  });
  browser = await chromium.connectOverCDP(endpoint);
  const context = browser.contexts()[0]; await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage(); await page.goto(origin); await page.waitForFunction(() => Boolean(window.fixture)); return page;
}
async function terminate() {
  const pid = child.pid; assert.ok(Number.isInteger(pid) && pid > 0);
  const requestAtUtc = new Date().toISOString(), started = Date.now();
  if (process.platform === 'win32') execFileSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'pipe' });
  else process.kill(pid, 'SIGKILL');
  const exitAtUtc = new Date().toISOString(); await browser.close().catch(() => {}); browser = null; child = null;
  return { requestAtUtc, exitAtUtc, elapsedMs: Date.now() - started };
}
try {
  let page = await open(); result.browser = browser.version();
  let completed; const acknowledged = new Promise(resolve => { completed = resolve; });
  await page.exposeFunction('checkpointRecord', record => { completed({ record, controllerReceivedAtUtc: new Date().toISOString(), controllerEpochMs: Date.now() }); });
  await page.evaluate(() => {
    const { actions, observeCheckpoint } = window.fixture;
    window.observer = observeCheckpoint({ origin: location.origin, account: 1, scopePrefix: 'fixture', phase: 'pending', gate: true, emit: window.checkpointRecord });
    void actions.run(1, 'fixture', { kind: 'main_message', endpoint: '/synthetic-send', snapshot: { fields: { text: 'isolated caption' }, files: [{ digest: 'synthetic-file-digest' }] } }).catch(() => {});
  });
  const ack = await acknowledged;
  assert.equal(ack.record.outcome, 'complete'); assert.equal(ack.record.strict, true); assert.equal(ack.record.gated, true);
  result.checkpoint = ack; result.termination = await terminate(); result.ackToStopRequestMs = Date.parse(result.termination.requestAtUtc) - ack.controllerEpochMs;
  assert.equal(posts, 0);
  page = await open();
  result.recovered = await page.evaluate(async () => {
    const row = window.fixture.actions.get(1, 'fixture');
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(row.snapshot))))].map(v => v.toString(16).padStart(2, '0')).join('');
    return { id: row.id, state: row.state, attempts: row.attempts, snapshotSha256: digest };
  });
  assert.equal(result.recovered.id, ack.record.operationId); assert.equal(result.recovered.snapshotSha256, ack.record.snapshotSha256); assert.equal(result.recovered.attempts, 0);
  result.abort = await page.evaluate(async () => {
    const { store, observeCheckpoint } = window.fixture; let receive;
    const record = new Promise(resolve => { receive = resolve; });
    const observer = observeCheckpoint({ origin: location.origin, account: 1, scopePrefix: 'fixture', operationId: 'synthetic-r2-measurement', emit: receive });
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) { const request = original.apply(this, args); request.addEventListener('success', () => this.transaction.abort()); return request; };
    const row = store.get(1, 'action:fixture'); store.put(1, 'action:fixture', { ...row, state: 'remove_pending' }, 'action');
    const flushed = await store.flush(), observed = await record;
    IDBObjectStore.prototype.put = original; observer.stop(); return { flushed, observed };
  });
  assert.equal(result.abort.flushed, false); assert.equal(result.abort.observed.outcome, 'abort'); assert.ok(result.abort.observed.requestSuccessAt);
  await page.reload(); await page.waitForFunction(() => Boolean(window.fixture));
  result.deletion = await page.evaluate(async () => {
    const { actions, observeCheckpoint } = window.fixture; let receive;
    const deleted = new Promise(resolve => { receive = resolve; });
    const observer = observeCheckpoint({ origin: location.origin, account: 1, scopePrefix: 'fixture', operationId: 'synthetic-r2-measurement', phase: 'deleted', emit: record => { if(record.state === 'deleted') receive(record); } });
    const outcome = await actions.cancelOperation(1, 'fixture'), checkpoint = await deleted;
    observer.stop(); return { outcome: outcome.state, checkpoint, absent: actions.get(1, 'fixture') === null };
  });
  assert.equal(result.deletion.outcome, 'cancelled'); assert.equal(result.deletion.checkpoint.outcome, 'complete'); assert.equal(result.deletion.checkpoint.strict, true); assert.equal(result.deletion.absent, true);
  result.posts = posts; result.result = 'PASS';
} finally {
  if (child) await terminate(); await new Promise(resolve => server.close(resolve));
  result.finishedAtUtc = new Date().toISOString(); writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
}
process.stdout.write(JSON.stringify({ result: result.result, evidence: output }) + '\n');
