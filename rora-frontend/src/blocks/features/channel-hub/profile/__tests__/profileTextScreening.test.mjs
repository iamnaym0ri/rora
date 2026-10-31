import test from 'node:test';
import assert from 'node:assert/strict';
import { createProfileTransport, PROFILE_FAILURE } from '../profileTransport.js';
import { createProfileController, PROFILE_STATE } from '../profileController.js';
const profile = { kind: 'channel_hub.member_profile', version: 1, verseId: 41, subaccountId: 7001,
  identity: { displayName: 'Fixture', avatarAvailability: 'absent', bannerAvailability: 'absent' },
  content: { bio: 'Original' }, membership: { membershipState: 'active' }, appearance: { appearanceSource: 'recipe_default' },
  viewer: { relationship: 'self', editableFields: ['content.bio'], availableActions: [{ id: 'profile.edit', label: 'Edit profile', severity: 'primary' }] },
  freshness: { generatedAt: '2026-10-30T00:00:00.000Z', profileRevision: 1 } };
async function harness(reply) {
  const calls = [];
  const transport = createProfileTransport({ get: async () => ({ status: 200, data: { profile } }),
    patch: async (...args) => { calls.push(args); return reply(...args); } });
  const controller = createProfileController({ transport });
  controller.open({ verseId: 41, subaccountId: 7001 });
  await new Promise(resolve => setImmediate(resolve)); controller.enterEdit();
  controller.setField('content.bio', 'zqxv-canary-profile');
  return { controller, calls };
}
for (const [status, code, message, link] of [
  [422, 'content_refused', "This message can't be sent", '/community-guidelines'],
  [503, 'text_screening_unavailable', "This can't be sent right now. Try again.", null],
]) test(`${code}: real transport/controller preserve draft, revision, identity and truthful feedback`, async () => {
  const h = await harness(() => { throw { response: { status, data: { code, guidelinesPath: 'https://untrusted.invalid', error: 'untrusted' } } }; });
  await h.controller.save();
  const s = h.controller.getSnapshot();
  assert.equal(s.state, PROFILE_STATE.SAVE_FAILED);
  assert.equal(s.draft['content.bio'], 'zqxv-canary-profile');
  assert.equal(s.view.content.bio, 'Original');
  assert.equal(s.saveError.message, message); assert.equal(s.saveError.guidelinesPath, link);
  await h.controller.save({ retry: true });
  assert.equal(h.calls[0][1].idempotencyKey, h.calls[1][1].idempotencyKey);
  assert.deepEqual(h.calls[0][1], h.calls[1][1]);
  h.controller.close();
});
test('202/malformed fulfilment does not clear the profile draft or claim saved', async () => {
  for (const reply of [{ status: 202, data: { ok: true, code: 'content_held', revision: 2 } },
    { status: 200, data: { ok: true } }, { status: 200, data: { ok: true, revision: '2' } }]) {
    const h = await harness(() => reply); await h.controller.save();
    const s = h.controller.getSnapshot();
    assert.equal(s.state, PROFILE_STATE.SAVE_FAILED); assert.equal(s.saveError.uncertain, true);
    assert.equal(s.draft['content.bio'], 'zqxv-canary-profile');
    h.controller.close();
  }
});
test('wrong status/code or already committed results never become a text refusal', async () => {
  for (const response of [{ status: 503, data: { code: 'content_refused' } }, { status: 422, data: { code: 'other' } },
    { status: 422, data: { code: 'content_refused', committed: true } }]) {
    const transport = createProfileTransport({ patch: async () => { throw { response }; } });
    const result = await transport.saveProfile({ verseId: 41 });
    assert.notEqual(result.failure, PROFILE_FAILURE.TEXT_SCREENING);
    if (response.data.committed) assert.equal(result.failure, PROFILE_FAILURE.MALFORMED);
  }
});
test('accepted normal and replay receipts still clear the draft', async () => {
  for (const replayed of [false, true]) {
    const h = await harness(() => ({ status: 200, data: { ok: true, revision: 2, replayed, profile: { ...profile, content: { bio: 'zqxv-canary-profile' } } } }));
    await h.controller.save();
    assert.deepEqual(h.controller.getSnapshot().draft, {});
    assert.equal(h.controller.getSnapshot().state, replayed ? PROFILE_STATE.SAVE_REPLAYED : PROFILE_STATE.SAVE_ACCEPTED);
    h.controller.close();
  }
});
