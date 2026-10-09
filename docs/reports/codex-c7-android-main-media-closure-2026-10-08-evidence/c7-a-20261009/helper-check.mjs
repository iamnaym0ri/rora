import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { Device } from '../../phase8b-product-readiness-android-2026-10-05-evidence/scripts/mw-common.mjs';
const here = new URL('./', import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, here), 'utf8'));
const current = read('identity.json');
const installed = read('../install-r1/after-install.json');
assert.deepEqual(current.session, installed.session);
assert.equal(current.page.recovery.draftValuesSha256, installed.page.recovery.draftValuesSha256);
assert.equal(current.page.account.id, 30);
assert.equal(current.page.conversationOpen, false);
const dev = new Device({});
const fullOp = '12345678-1234-5678-9012-123456789012';
for (const [method, suffix] of [['GET', ''], ['POST', '/cancel']]) {
  await dev.onEvent({ method: 'Network.requestWillBeSent', params: { requestId: method, type: 'Fetch', request: { method, url: `https://api.rorasocial.com/rora/main/actions/main_message/${fullOp}${suffix}`, headers: {} } } });
}
assert.equal(dev.net.length, 2);
assert.ok(dev.net.every((entry) => entry.op === '12345678' && entry.path.includes('<operation>')));
assert.ok(!JSON.stringify(dev.net).includes(fullOp));
const out = { atUtc: new Date().toISOString(), result: 'PASS', checks: ['installed session unchanged', 'installed draft hashes unchanged', 'account 30 and conversation closed', 'operation and cancel request paths redact full ID while preserving prefix'], deviceAccessByThisCheck: false };
writeFileSync(new URL('helper-check.json', here), JSON.stringify(out, null, 2) + '\n');
process.stdout.write(JSON.stringify(out) + '\n');
