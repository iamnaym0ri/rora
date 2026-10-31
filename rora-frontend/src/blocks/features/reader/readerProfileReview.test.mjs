import test from 'node:test';
import assert from 'node:assert/strict';
import { READER_PROFILE_OPERATION, readerProfileScope, readerProfileHeldReceipt, readerProfileHeldItems, readerProfileCanonical, readerProfileKeptDraft, readerProfileUnsentFailure } from './readerProfileReview.js';
const scope = readerProfileScope(9999), operation = { scope: READER_PROFILE_OPERATION, id: 'ad23275c-bab4-47d6-bfd1-09633081e7b3' };
const payload = { displayName: 'Fixture', bio: 'zqxv-canary-hold', links: [], avatar: null };
const wire = { ok: true, code: 'content_held', held: true, state: 'held', heldId: 'cda79743-53ac-4fe3-b3c7-b7c9919191a7', ...scope,
  operation, heldFields: ['displayName', 'bio', 'links'], notApplied: ['avatar'], deliveryUnconfirmed: false };
const ack = data => readerProfileHeldReceipt({ status: 202, data: { ...wire, ...data } }, 9999, payload, operation);
test('only pinned pre-write validation/rate refusal allows an explicit corrected save', () => {
  for (const [status, code] of [[400, 'READER_PROFILE_INVALID'], [429, 'RATE_LIMITED']]) assert(readerProfileUnsentFailure({ response: { status, data: { code } } }));
  for (const response of [{ status: 400, data: { code: 'unknown' } }, { status: 503, data: { code: 'READER_PROFILE_INVALID' } },
    { status: 400, data: { code: 'READER_PROFILE_INVALID', heldId: wire.heldId } }, { status: 429, data: { code: 'RATE_LIMITED', committed: true } }])
    assert.equal(readerProfileUnsentFailure({ response }), null);
});
test('Reader holds every sent text field, including clears, and excludes even an avatar clear', () => {
  const item = ack();
  assert.deepEqual(item.heldFields, ['displayName', 'bio', 'links']); assert.deepEqual(item.notApplied, ['avatar']); assert.equal(item.kind, 'edit');
  assert.deepEqual(readerProfileHeldItems({ ok: true, items: [item] }, scope, payload), [item]);
  assert.deepEqual(ack({ deliveryUnconfirmed: true }).deliveryUnconfirmed, true);
  assert.equal(readerProfileHeldReceipt({ status: 200, data: { profile: {} } }, 9999, payload, operation), null);
});
test('wrong namespace, place, operation, missing clears or unsupported fields cannot clear the draft', () => {
  for (const change of [{ operation: { ...operation, scope: 'route:verse_profile PATCH /settings' } }, { operation: { ...operation, id: crypto.randomUUID() } },
    { target: { ...scope.target, id: '9998' } }, { context: { verseId: '9998' } }, { heldFields: ['bio'] }, { notApplied: [] },
    { notApplied: ['avatar', 'avatar'] }, { heldFields: ['bio', 'avatar'] }, { code: 'held_text_released' }, { kind: 'create' }]) assert.throws(() => ack(change));
  assert.throws(() => readerProfileHeldReceipt({ status: 200, data: wire }, 9999, payload, operation));
  assert.throws(() => readerProfileHeldReceipt({ status: 202, data: {} }, 9999, payload, operation));
});
test('Reader list isolates settings holds and retains legacy unkeyed Reader metadata', () => {
  const item = ack();
  const other = { ...item, heldId: crypto.randomUUID(), operation: { scope: 'route:verse_profile PATCH /settings', id: crypto.randomUUID() }, heldFields: ['profile.bio'] };
  assert.deepEqual(readerProfileHeldItems({ ok: true, items: [other, item] }, scope), [item]);
  const legacy = { ...item, operation: { scope: null, id: null }, operationId: null };
  assert.equal(readerProfileHeldItems({ ok: true, items: [legacy] }, scope).length, 1);
  for (const change of [{ kind: 'create' }, { heldFields: [] }, { notApplied: ['secret'] }, { context: { verseId: '9998' } }])
    assert.throws(() => readerProfileHeldItems({ ok: true, items: [{ ...item, ...change }] }, scope));
});
test('canonical proof needs the requested persona; recovery stores only author input and stable media IDs', () => {
  const profile = { subaccountId: '9997', displayName: 'Fixture', bio: '', links: [] };
  assert.equal(readerProfileCanonical({ profile }, 9997), profile);
  for (const p of [null, {}, { ...profile, subaccountId: '9996' }, { ...profile, bio: null }, { ...profile, links: null }]) assert.throws(() => readerProfileCanonical({ profile: p }, 9997));
  const kept = readerProfileKeptDraft({ ...payload, avatar: { resourceId: 'synthetic', renditionKey: 'avatar.sq', src: 'https://signed.invalid/value' }, avatarChanged: true,
    savedWorks: ['not-the-draft'], token: 'fixture-only', stagedAvatarResourceId: 'synthetic' });
  assert.deepEqual(kept.avatar, { resourceId: 'synthetic', renditionKey: 'avatar.sq' });
  assert.equal(JSON.stringify(kept).includes('signed.invalid'), false); assert.equal(kept.savedWorks, undefined); assert.equal(kept.token, undefined);
});
