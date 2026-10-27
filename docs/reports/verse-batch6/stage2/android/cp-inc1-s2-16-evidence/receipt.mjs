import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readZip, entryBytes } from '../../../../../../rora-frontend/scripts/mobile/zipEntries.mjs';
const base = new URL('.', import.meta.url);
const read = name => JSON.parse(readFileSync(new URL(name, base), 'utf8').replace(/^\uFEFF/, ''));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const pre = read('pre-fixture.json'), post = read('final-ordinary.json'), status = read('final-status.json');
assert.deepEqual(pre.accountIds, ['30']); assert.deepEqual(post.accountIds, pre.accountIds);
assert.deepEqual(post.rows, pre.rows); assert.equal(post.journalHash, pre.journalHash);
assert.deepEqual(post.localStorage, pre.localStorage); assert.equal(post.route, pre.route);
for (const name of ['connect.sid','rora_push_install']) assert.equal(post.cookies.find(row => row.name === name)?.hash, pre.cookies.find(row => row.name === name)?.hash);
assert.equal(status.lock, null); assert.equal(status.forwards, null); assert.equal(status.screen.keyboardShown, false);
const artifacts = [];
for (const fixture of [false, true]) {
  const path = `C:/rw/verse-s2-out/${fixture ? 's2-cp-inc1-fixture.apk' : 's2-cp-inc1-s2-16.apk'}`;
  const bytes = readFileSync(path), entries = readZip(bytes);
  const config = JSON.parse(entryBytes(bytes, entries.find(e => e.name === 'assets/capacitor.config.json')));
  const js = entries.filter(e => e.name.startsWith('assets/public/') && e.name.endsWith('.js')).map(e => entryBytes(bytes, e).toString('utf8')).join('\n');
  assert.equal(config.server.hostname, fixture ? 'b6-reader-fixture.local' : 'localhost');
  assert.equal(js.includes('__CP02_FIXTURE__'), fixture);
  if (!fixture) { assert.ok(!js.includes('/__cp02/')); assert.ok(!js.includes('Load recovery example')); }
  artifacts.push({ path, sha256: sha(bytes), bytes: bytes.length, hostname: config.server.hostname,
    fixturePresent: fixture, publicFiles: entries.filter(e => e.name.startsWith('assets/public/') && !e.name.endsWith('/')).length });
}
assert.ok(readFileSync(new URL('installed-apk.txt', base), 'utf8').includes(artifacts[0].sha256));
assert.ok(readFileSync(new URL('signature.txt', base), 'utf8').includes('2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556'));
const actions = readFileSync(new URL('a16-actions.jsonl', base), 'utf8').trim().split('\n').map(JSON.parse);
const final = actions.filter(row => Array.isArray(row.value?.requests)).at(-1).value;
assert.deepEqual(final.operations, []); assert.deepEqual(final.blocked, []);
for (const [method,url,count] of [['post','/verses/71/rooms',1],['get','/verses/71/rooms',1],['patch','/__cp02/role',1],['get','/__cp02/role',1],['get','/verses/71/moderation/reports/1',3],['patch','/verses/71/moderation/reports/1',1],['patch','/verses/71/moderation/reports/7',1]]) {
  assert.equal(final.requests.filter(row => row.method === method && row.url === url).length,count);
}
assert.match(final.text, /Member persona/); assert.match(final.text, /Already resolved by someone else/);
const ordinary = readFileSync(new URL('ordinary-actions.jsonl',base),'utf8').trim().split('\n').map(JSON.parse);
const focus = ordinary.find(row => row.value?.field === 'rd-cinput').value;
assert.equal(focus.shadow,'none'); assert.equal(focus.outer,0); assert.ok(focus.rect.bottom < 832 - parseFloat(focus.cover));
const large = actions.find(row => row.value?.cover && row.value?.field?.height > 60).value;
assert.equal(large.outer,0); assert.ok(large.field.bottom < large.bottom);
writeFileSync(new URL('ordinary-layout-proof.json',base),JSON.stringify({ focus, navigation: ordinary.filter(row=>row.evidence?.startsWith('native')) },null,2));
const receipt = {
  source: 'b16802ddcc166d87b9437ee0cd01766fa0a7ca68', base: '715df451082f98d1df033a3bf9fcdecf742c5b4a', server: '55927c6af32018e247810784ec0489f082b8b906',
  sharedClientTree: execFileSync('git',['rev-parse','b16802ddc:rora-frontend/src'],{encoding:'utf8'}).trim(), artifacts,
  installed: { sha256: artifacts[0].sha256, lastUpdateTime: status.rora.lastUpdateTime, signingPreserved: true, fixtureAbsent: true },
  preservation: { accountIds:post.accountIds, journalHash:post.journalHash, rows:post.rows.length, localStorageCount:post.localStorage.length,
    localStorageEqual:true, sessionEqual:true, pushCookieEqual:true, route:post.route,
    cookieChanges:pre.cookies.filter(c=>!post.cookies.some(a=>a.host===c.host&&a.name===c.name&&a.hash===c.hash)).map(c=>({host:c.host,name:c.name})) },
  nativeProofs: { recovery: 'Real recipe mount: unknown survives hardware Back/re-entry; one POST then one GET; no resend; journal settled.',
    attribution: 'Actual moderation page: own exact decision, own different note, escalated different note; three exact reads, no report writes.',
    focus200: large, dirtyEdge: 'Native text HelperX; keyboard Back stays editor; edge Back prompts; Keep editing retains value.',
    namedReceipt: 'Lost role answer: one PATCH plus one GET; Saved. HelperX can manage shared resources. 3 people have this role.',
    reportContext: 'Correct report1: final conflict retains Member persona and labels Their note; no second decision. First report7 mismatch is a disclosed harness refusal.',
    ordinaryFocus: focus },
  fixtureRequests:final.requests, fixtureExternal:final.blocked, fixturePendingAtEnd:final.operations,
  screenshots: readdirSync(base).filter(n=>n.startsWith('a16-')&&n.endsWith('.png')).map(name=>({name,sha256:sha(readFileSync(new URL(name,base)))})),
  final: { keyboardShown:false, lock:null, forwards:null, route:post.route },
  limits: ['Android dev source only; not combined release R.', 'iPhone delta review and design gate pending.', '200% fixture CSS, not OS text scaling.', 'Raw ordinary screenshot and action log kept local; sanitized geometry published.']
};
writeFileSync(new URL('android-install-receipt.json',base),JSON.stringify(receipt,null,2)+'\n');
process.stdout.write(JSON.stringify({artifact:artifacts[0],preservation:'pass',nativeProofs:'pass',final:'phone released'})+'\n');
