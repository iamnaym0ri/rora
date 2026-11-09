import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from './cpSourceHarness.mjs';
import * as packet from '../../src/main/contracts/contentPacket.js';
import { postMediaView } from '../../src/main/contracts/postAdmission.js';
import { canonicalAestheticPostId } from '../../src/verses/aestheticPhone/curatedPosts.js';
import { isLocalPostId } from '../../src/verses/postIdentity.js';
const phoneFeed = 'verses/aestheticPhone/AestheticPhoneFeed.jsx';
const phoneFocus = 'verses/aestheticPhone/AestheticPhonePostFocus.jsx';
const feed = 'blocks/features/feedBlock.jsx', focus = 'blocks/features/grunge/postFocusBlock.jsx';
const common = { ...packet, canonicalAestheticPostId, isLocalPostId, SEED_ASSET_CONTENT_ORIGIN: 'editorial_seed', RORA_EDITORIAL_NAME: 'Rora', RORA_EDITORIAL_USERNAME: 'rora',
  asText: value => String(value || '').trim() };
const helpers = (file, names, bindings = common) => Object.fromEntries(names.map(name => [name, sourceFunction(file, name, bindings)]));
const phoneFeedHelpers = helpers(phoneFeed, ['isSeedAsset', 'pickMediaUrl', 'pickAuthorSubaccountId']);
const phoneFocusHelpers = helpers(phoneFocus, ['isSeedAssetLikePost', 'extractSeedAssetId', 'extractMedia', 'extractHashtags']);
const feedHelpers = helpers(feed, ['isSeedAssetLikeItem', 'pickCoverUrl', 'pickSemanticField', 'collectSemanticMediaUrls']);
const cases = [
  ['phone feed', sourceFunction(phoneFeed, 'normalizeItem', { ...common, ...phoneFeedHelpers })],
  ['phone focus', sourceFunction(phoneFocus, 'normalizePost', { ...common, ...phoneFocusHelpers })],
  ['desktop feed', sourceFunction(feed, 'normalizeFeedItem', { ...common, ...feedHelpers, manifestRuntime: null, behavior: {} })],
  ['desktop focus', sourceFunction(focus, 'normalizePost', { ...common, ...helpers(focus, ['isSeedAssetLikePost'], { ...common, ...helpers(focus, ['extractSeedAssetId']) }) })],
];
for (const [name, normalize] of cases) {
  test(`${name}: row and packet decisions survive normalization with post/persona identity intact`, () => {
    const checking = { moderationState: 'soft_hidden', viewerVisibility: 'under_review_notice', review: { stage: 'automated' }, admission: { state: 'checking' } };
    for (const key of ['_moderation', 'moderation']) for (const decision of [checking, { ...checking, admission: { state: 'refused' } }, { ...checking, review: { stage: 'human' } }, null]) {
      const source = { id: 99, verse_subaccount_id: 9001, text_content: '[sweep-test] caption', author: { id: 9001, username: 'fixture' }, media: [{ url: '/local-colours', type: 'image' }], [key]: decision };
      const before = structuredClone(source), result = normalize(source);
      assert.deepEqual(postMediaView(result), postMediaView(source));
      assert.equal(String(result.id), '99');
      assert.equal(result.verseSubaccountId ?? result.subAccId, name === 'phone feed' ? '9001' : 9001);
      assert.deepEqual(source, before);
    }
  });
}
