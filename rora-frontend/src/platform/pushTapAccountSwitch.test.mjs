// Release 2.2.19k (contract S3 "Push"): a push for another account on this phone switches to that account first, then
// opens; a push without an account, or for the signed-in one, follows the rules it always has.
// Run: node --test src/platform/pushTapAccountSwitch.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { clearTapReplay, createTapJournal, handlePushTap, readTapPayload } from './pushTap.js';

const tag = 'a'.repeat(32), otherTag = 'b'.repeat(32);
const forRhea = { data: { v: '1', e: '777', a: otherTag, acct: { key: 'k_rhea', username: 'rhea' } } };
function fixture() {
  let raw = null, clock = 1_000_000, navigated = 0;
  const storage = { getItem: () => raw, setItem: (_key, value) => { raw = value; }, removeItem: () => { raw = null; } };
  const journal = () => createTapJournal({ storage: () => storage, now: () => clock });
  const switches = [];
  const deps = {
    attachmentTag: () => tag,
    refreshUser: async () => ({ id: 1, username: 'nova' }),
    resolveTap: async () => ({ destination: '/main/messages' }),
    navigate: async () => { navigated++; return true; },
    isOtherAccount: (account) => account.username !== 'nova',
    switchAccount: async (account, parsed) => { switches.push([account.key, parsed.eventRef]); return 'switching'; },
  };
  return { journal, deps, switches, navigated: () => navigated };
}

test('a push names its account; one without stays exactly as before', () => {
  assert.deepEqual(readTapPayload(forRhea.data).account, { key: 'k_rhea', username: 'rhea' });
  assert.equal(readTapPayload({ v: '1', e: '777', a: tag }).ok, true);
  assert.equal('account' in readTapPayload({ v: '1', e: '777', a: tag }), false);
  // FCM sends flat strings; APNs nests Rora's fields under `r`.
  assert.deepEqual(readTapPayload({ v: '1', e: '777', a: tag, acct: '{"key":"k_rhea","username":"rhea"}' }).account, { key: 'k_rhea', username: 'rhea' });
  assert.deepEqual(readTapPayload({ aps: {}, r: { v: '1', e: '777', a: tag, acct: { key: 'k_rhea', username: 'rhea' } } }).account, { key: 'k_rhea', username: 'rhea' });
});

test("another account's push switches to it and opens nothing here", async () => {
  clearTapReplay(); const f = fixture();
  assert.equal(await handlePushTap(forRhea, { ...f.deps, journal: f.journal() }), 'switching');
  assert.deepEqual(f.switches, [['k_rhea', '777']]);
  assert.equal(f.navigated(), 0, 'the item opens only after the switch, as the switched-to account');
});

test('a switch that is cancelled or refused opens nothing', async () => {
  for (const outcome of ['cancelled', 'switch_failed']) {
    clearTapReplay(); const f = fixture();
    assert.equal(await handlePushTap(forRhea, { ...f.deps, switchAccount: async () => outcome, journal: f.journal() }), outcome);
    assert.equal(f.navigated(), 0);
  }
});

test('the signed-in account named in the push opens as an ordinary tap', async () => {
  clearTapReplay(); const f = fixture();
  const forNova = { data: { v: '1', e: '778', a: tag, acct: { key: 'k_nova', username: 'nova' } } };
  assert.equal(await handlePushTap(forNova, { ...f.deps, journal: f.journal() }), 'navigated');
  assert.deepEqual(f.switches, []);
  // The server may say the account is this one after all: then it opens here, under the binding rules.
  clearTapReplay(); const g = fixture();
  const renamed = { data: { v: '1', e: '779', a: tag, acct: { key: 'k_nova', username: 'oldnova' } } };
  assert.equal(await handlePushTap(renamed, { ...g.deps, switchAccount: async () => 'same_account', journal: g.journal() }), 'navigated');
  assert.equal(g.navigated(), 1);
});

test('without a switch to run, another binding is still ignored', async () => {
  clearTapReplay(); const f = fixture();
  const { switchAccount: _unused, ...deps } = f.deps;
  assert.equal(await handlePushTap(forRhea, { ...deps, journal: f.journal() }), 'ignored_other_account');
  assert.equal(f.navigated(), 0);
});

test("a tap held while the session restores keeps its account, survives the binding check, and replays with it", async () => {
  clearTapReplay(); const f = fixture(); const store = f.journal();
  assert.equal(await handlePushTap(forRhea, { ...f.deps, attachmentTag: () => null, journal: store }), 'pending');
  store.retainTag(tag);
  const held = store.pending(tag);
  assert.equal(held.length, 1, "kept although it is another account's binding");
  assert.deepEqual(held[0].data.acct, { key: 'k_rhea', username: 'rhea' });
  assert.equal(await handlePushTap(held[0], { ...f.deps, journal: store }), 'switching');
  assert.deepEqual(f.switches, [['k_rhea', '777']]);
});

test('a held tap whose switch is cancelled or refused is not replayed on every resume', async () => {
  clearTapReplay(); const f = fixture(); const store = f.journal();
  assert.equal(await handlePushTap(forRhea, { ...f.deps, attachmentTag: () => null, journal: store }), 'pending');
  const [held] = store.pending(tag);
  assert.equal(await handlePushTap(held, { ...f.deps, switchAccount: async () => 'cancelled', journal: store }), 'cancelled');
  assert.equal(store.pending(tag).length, 0);
  // A tap that was never held leaves nothing behind.
  clearTapReplay(); const g = fixture(); const fresh = g.journal();
  assert.equal(await handlePushTap(forRhea, { ...g.deps, switchAccount: async () => 'switch_failed', journal: fresh }), 'switch_failed');
  assert.equal(fresh.get({ eventRef: '777', tag: otherTag }), undefined);
});
