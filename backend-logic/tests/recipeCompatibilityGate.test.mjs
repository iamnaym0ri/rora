import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInstalledClient, UNKNOWN_CLIENT } from '../roraArch/contracts/installedClient.js';
import { recipeCompatibilityGate, recipeWriteTarget, compatibilityFor, assertRecipeCompatibility, sendRecipeCompatibilityFailure } from '../verseArch/shared/recipeCompatibilityGate.js';
import { createChannelHubChatAuthority } from '../verseArch/services/channelHubChatAuthority.js';
const payload = { manifest: { recipe: { key: 'chat_community.channel_hub' } } };
const declared = caps => parseInstalledClient(`platform=ios; app=1; contract=1; caps=${caps}`);
const gate = recipeCompatibilityGate();
const scoped = (client, work, method = 'POST') => gate({ method, path: '/1/channel-hub/messages/send', installedClient: client }, {}, work);
function fixture({ member = true, privateRoom = false, admitted = false, posting = 'members', missing = false } = {}) {
  let metadataReads = 0;
  const verse = { verse_id: 1, owner_user_id: 10, status: 'active', is_predefined: false,
    get compiled_payload() { metadataReads++; return payload; } };
  const model = {
    async fetchVerseById() { return missing ? null : verse; },
    async getVerseChannelById() { return { id: 3, verse_id: 1, room_id: 2, status: 'active', read_policy: 'members', write_policy: posting, posting_mode: 'free' }; },
    async getVerseRoomById() { return { id: 2, verse_id: 1, status: 'active', is_private: privateRoom }; },
    async fetchActiveMembership() { return member ? { verse_id: 1, user_id: 11, role: 'member', subaccount_id: 4, status: 'active' } : null; },
    async isRoomMember() { return admitted; },
    async fetchSubAccountById() { return { id: 4, user_id: 11, verse_id: 1 }; },
  };
  const resolve = createChannelHubChatAuthority({ model });
  return { resolve: () => resolve({ requestVerseId: 1, actorUserId: 11, roomId: 2, channelId: 3, action: 'write' }), reads: () => metadataReads };
}
test('middleware never queries or responds before ordinary authentication', async () => {
  const response = { status: 401, error: 'Unauthorized' };
  const received = await scoped(declared(''), async () => response);
  assert.equal(received, response);
  assert.equal(received.compatibility, undefined);
});
test('real chat authority denies non-member, private room and write-policy failures before reading recipe metadata', async () => {
  for (const [options, status] of [[{ member: false }, 403], [{ privateRoom: true }, 404], [{ posting: 'owner' }, 403], [{ missing: true }, 404]]) {
    const f = fixture(options);
    await assert.rejects(scoped(declared(''), f.resolve), error => error.httpStatus === status && !error.compatibility);
    assert.equal(f.reads(), 0);
  }
});
test('supported authorized write reaches persistence; unsupported authorized write stops before it', async () => {
  for (const [caps, expected] of [['chat_community', 1], ['', 0], ['editorial_journal', 0]]) {
    const f = fixture(); let writes = 0; let failure;
    await scoped(declared(caps), async () => { try { await f.resolve(); writes++; } catch (error) { failure = error; } });
    assert.equal(writes, expected);
    if (!expected) {
      const res = { set() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
      assert.equal(sendRecipeCompatibilityFailure(res, failure), true);
      assert.equal(res.code, 409); assert.equal(res.body.compatibility.recipeKey, 'chat_community.channel_hub');
    }
  }
});
test('absent capabilities and reads retain ordinary behavior; request scopes cannot bleed across async requests', async () => {
  for (const client of [UNKNOWN_CLIENT, parseInstalledClient('platform=ios; app=1')]) await scoped(client, fixture().resolve);
  await scoped(declared(''), fixture().resolve, 'GET');
  const results = await Promise.allSettled([scoped(declared(''), async () => { await new Promise(r => setTimeout(r, 5)); await fixture().resolve(); }), scoped(declared('chat_community'), fixture().resolve)]);
  assert.deepEqual(results.map(r => r.status), ['rejected', 'fulfilled']);
  assert.doesNotThrow(() => assertRecipeCompatibility(payload));
});
test('persisted identities remain unchanged, predefined chat stays supported, safe methods and unrelated routes stay open', () => {
  assert.equal(compatibilityFor(declared(''), { manifest: { kind: 'predefined' } }).supported, true);
  assert.equal(compatibilityFor(declared('chat_community'), payload).supported, true);
  for (const family of ['reader', 'showcase', 'channel-hub', 'design-studio', 'config-core']) assert.equal(recipeWriteTarget('PATCH', `/8/${family}/x`), 8);
  for (const path of ['/chat/send', '/8/leave', '/enter/8']) assert.equal(recipeWriteTarget('POST', path), null);
});
