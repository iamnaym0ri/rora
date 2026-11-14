// Release 2.2.19 (owner item 16): what another person shares is set from each fresh activity read, absent included.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyActivityRead, keepSharedConnectors } from '../../src/main/profileActivity/lib/activityOverrides.js';

const card = { cards: [{ connectorKey: 'discord', identity: { username: 'x' } }], unlockedTileKeys: [] };
const merged = (base, overrides) => ({ ...base, ...overrides }); // as ProfileActivityBar merges them

test('turning sharing off clears another person\'s card at the next read', () => {
  let overrides = applyActivityRead({}, { linkedConnectors: card, connectorActivity: { recentActivity: [{}] } }, { isSelf: false });
  assert.equal(merged({}, overrides).linkedConnectors, card);
  overrides = applyActivityRead(overrides, { verseActivity: { rows: [] } }, { isSelf: false });
  assert.equal(merged({}, overrides).linkedConnectors, null);
  assert.equal(merged({}, overrides).connectorActivity, null);
});

test('a cleared key overrides a stale base profile too', () => {
  const base = { linkedConnectors: card, connectorActivity: { recentActivity: [{}] } };
  const overrides = applyActivityRead({}, {}, { isSelf: false });
  assert.equal(merged(base, overrides).linkedConnectors, null);
});

test('turning it back on shows it at the next read', () => {
  const overrides = applyActivityRead({ linkedConnectors: null }, { linkedConnectors: card }, { isSelf: false });
  assert.equal(overrides.linkedConnectors, card);
});

test('your own profile is unchanged (its card comes from /connectors)', () => {
  const overrides = applyActivityRead({}, { linkedConnectors: card }, { isSelf: true });
  assert.equal('linkedConnectors' in overrides, false);
  assert.equal('connectorActivity' in overrides, false);
});

test('verse and friends activity still only replace when present', () => {
  const previous = { verseActivity: { a: 1 }, friendsActivity: { b: 2 } };
  const overrides = applyActivityRead(previous, { verseActivity: [], friendsActivity: null }, { isSelf: false });
  assert.deepEqual(overrides.verseActivity, { a: 1 });
  assert.deepEqual(overrides.friendsActivity, { b: 2 });
});

test('a reload of the same person keeps the last answer until the read answers (no "private" flash)', () => {
  assert.deepEqual(keepSharedConnectors({ linkedConnectors: card, verseActivity: { a: 1 } }, { isSelf: false }), { linkedConnectors: card });
  assert.deepEqual(keepSharedConnectors({ linkedConnectors: card }, { isSelf: true }), {});
  assert.deepEqual(keepSharedConnectors(null, { isSelf: false }), {});
});
