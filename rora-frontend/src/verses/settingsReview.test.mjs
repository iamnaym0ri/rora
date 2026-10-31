import test from 'node:test';
import assert from 'node:assert/strict';
import { settingsPatch, mergeSettingsPatch, settingsReviewScope, settingsKeptPatch,
  settingsHeldReceipt, settingsHeldItems, canonicalSettings, SETTINGS_OPERATION } from './settingsReview.js';
const scope = settingsReviewScope(9999, 'aesthetics');
const operation = { scope: SETTINGS_OPERATION, id: '10000000-0000-4000-8000-000000000001' };
const item = { ...scope, operation, heldId: '10000000-0000-4000-8000-000000000002', kind: 'edit', state: 'held', committed: null,
  text: 'zqxv-canary-hold', createdAt: '2026-10-30T00:00:00Z', heldFields: ['patch.profile.bio'], notApplied: [] };
const ack = { status: 202, data: { ...item, ok: true, held: true, code: 'content_held' } };
test('minimal patch retains clears, arrays, null and unrelated settings; never resends unchanged images', () => {
  const before = { profile: { bio: 'old', links: [{ url: 'https://example.invalid' }], pfp: '/private-image', banner: '' }, ui: { compactMode: true }, taste: { resetAt: 'old' } };
  const after = mergeSettingsPatch(before, { profile: { bio: '', links: [] }, ui: { compactMode: false }, taste: { resetAt: null } });
  assert.deepEqual(settingsPatch(before, after), { profile: { bio: '', links: [] }, ui: { compactMode: false }, taste: { resetAt: null } });
  assert.equal(before.profile.bio, 'old');
});
test('kept patch contains author fields and image clears but never image URLs', () => {
  assert.deepEqual(settingsKeptPatch({ profile: { bio: 'draft', pfp: 'https://fixture.invalid/signed?key=not-real', banner: '' } }),
    { patch: { profile: { bio: 'draft', banner: '' } }, omitted: ['profile.pfp'] });
});
test('held ACK uses exact target, operation, field receipt and original text', () => {
  assert.equal(settingsHeldReceipt(ack, scope, { profile: { bio: 'local canary' } }, operation).text, 'local canary');
  for (const change of [{ operation: { ...operation, id: '10000000-0000-4000-8000-000000000003' } },
    { target: { ...scope.target, id: '9998' } }, { context: { ...scope.context, verseType: 'other' } },
    { heldFields: ['patch.profile.displayName'] }, { notApplied: ['profile.pfp'] }, { committed: true }]) {
    assert.throws(() => settingsHeldReceipt({ ...ack, data: { ...ack.data, ...change } }, scope, { profile: { bio: 'draft' } }, operation));
  }
  assert.throws(() => settingsHeldReceipt(ack, scope, { profile: { bio: 'draft' }, ui: { compactMode: true } }, operation));
});
test('missing and malformed successes cannot silently apply the draft', () => {
  for (const response of [{ status: 202, data: {} }, { status: 200, data: { ok: true } }, { status: 200, data: { ok: true, held: true, settings: {} } }]) {
    assert.throws(() => settingsHeldReceipt(response, scope, { profile: { bio: 'draft' } }, operation));
    assert.throws(() => canonicalSettings(response));
  }
});
test('predefined identity cannot be confused with a self Verse, Reader or another context', () => {
  assert.equal(settingsReviewScope(null, 'aesthetics').target.id, 'predefined:aesthetics');
  assert.throws(() => settingsHeldItems({ ok: true, items: [item] }, settingsReviewScope(null, 'aesthetics')));
  assert.deepEqual(settingsHeldItems({ ok: true, items: [{ ...item, operation: { ...operation, scope: 'route:verse_profile PATCH /:id/reader/profiles/me' }, heldFields: ['bio'] }] }, scope), []);
  assert.throws(() => settingsHeldItems({ ok: true, items: [{ ...item, context: { verseId: '9998', verseType: 'aesthetics' } }] }, scope));
});
test('existing unkeyed settings-path holds remain readable without inferring operation identity', () => {
  const result = settingsHeldItems({ ok: true, items: [{ ...item, kind: 'create', operation: { scope: null, id: null }, heldFields: ['profile.bio'] }] }, scope);
  assert.equal(result.length, 1);
  assert.equal(result[0].operation, undefined);
  assert.deepEqual(result[0].heldFields, ['profile.bio']);
});
