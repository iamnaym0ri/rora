// Pure contract/example and baseline-schema probes. No DB, HTTP, env-file or live user data.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sendMessageSchema } from '../../../../../../backend-logic/roraArch/schemas/sendMessageSchema.js';
import { sendLookIntoMessageSchema } from '../../../../../../backend-logic/roraArch/schemas/sendLookIntoMessageSchema.js';
import { createVerseCommentSchema } from '../../../../../../backend-logic/verseArch/schemas/createVerseCommentSchema.js';
import { channelHubSendIdempotencyRequestSchema } from '../../../../../../backend-logic/verseArch/channelHub/contracts/sendIdempotencySchemas.js';
import { channelHubAttachmentStageReceiptSchema } from '../../../../../../backend-logic/verseArch/channelHub/attachments/attachmentSchemas.js';

const read = name => JSON.parse(readFileSync(new URL(`../../contracts/${name}`, import.meta.url), 'utf8'));
const contract = read('walkthrough-225-contract.json');
const fixtures = read('walkthrough-225-fixtures.json');
assert.equal(contract.status, 'SERVER_SOURCE_READY_CLIENT_RELEASE_VERIFICATION_PENDING');
assert.equal(fixtures.evidenceClass, 'DESIRED_CONTRACT_EXAMPLES_NOT_IMPLEMENTATION_PROOFS');
assert.equal(fixtures.contractVersion, contract.version);
assert.equal(new Set(fixtures.cases.map(c => c.id)).size, fixtures.cases.length);
const byId = id => fixtures.cases.find(c => c.id === id);
let probes = 0;
function check(label, fn) { fn(); probes++; process.stdout.write(`PASS ${label}\n`); }

check('baseline Main text+GIF retains both fields (not a validation root cause)', () => {
  const request = byId('gif-text-and-gif').request;
  const parsed = sendMessageSchema.parse(request);
  assert.equal(parsed.text, request.text);
  assert.deepEqual(parsed.gif, request.gif);
});
check('baseline Look Into object and multipart JSON retain text+GIF identity', () => {
  const request = { ...byId('gif-text-and-gif').request, verseKey: 'aesthetic_club', verseId: 910020 };
  for (const gif of [request.gif, JSON.stringify(request.gif)]) {
    const parsed = sendLookIntoMessageSchema.parse({ ...request, gif });
    assert.equal(parsed.text, request.text);
    const normalized = typeof parsed.gif === 'string' ? JSON.parse(parsed.gif) : parsed.gif;
    assert.equal(normalized.providerId, request.gif.providerId);
    assert.equal(normalized.url, request.gif.url);
  }
});
check('baseline Hub rejects unknown GIF field; provider-stage contract preserves strict send', () => {
  const body = { version: 1, actionKey: '11111111-1111-4111-8111-111111111111',
    target: { verseId: 910020, roomId: 910010, channelId: 910011 },
    body: '[sweep-test] benign fixture', replyToMessageId: null, attachments: [] };
  assert.equal(channelHubSendIdempotencyRequestSchema.safeParse(body).success, true);
  assert.equal(channelHubSendIdempotencyRequestSchema.safeParse({ ...body, gif: byId('gif-only').request.gif }).success, false);
  const receipt = channelHubAttachmentStageReceiptSchema.parse(byId('hub-provider-stage').expected.receipt);
  assert.equal(channelHubSendIdempotencyRequestSchema.safeParse({ ...body, body: '', attachments: [
    { clientAttachmentId: receipt.stageId, name: receipt.attachment.name, mediaType: receipt.attachment.mimeType },
  ] }).success, true);
});
check('Verse comment has no picker route: withdrawn proposal must never be called', () => {
  assert.deepEqual(contract.gif.newCommentRoutes, []);
  assert.equal(contract.gif.releaseScope.comments.implement, false);
  const parsed = createVerseCommentSchema.parse({ verseType: 'aesthetic_club', ...byId('gif-text-and-gif').request });
  assert.equal(Object.hasOwn(parsed, 'gif'), false);
  assert.equal(createVerseCommentSchema.safeParse({ verseType: 'aesthetic_club', text: '', gif: byId('gif-only').request.gif }).success, false);
});
check('GIF fixture safety: failures never deliver; ordinary upload and text protections remain', () => {
  for (const c of fixtures.cases.filter(c => c.id.startsWith('gif-l1-'))) {
    assert.equal(c.expected.deliver, false);
    assert.equal(c.expected.l2Calls, 0);
    assert.equal(c.expected.l3Calls, 0);
  }
  for (const id of ['gif-wrong-id', 'gif-foreign-host', 'gif-unconfigured-provider', 'gif-text-refusal']) {
    assert.equal(byId(id).expected.messageWrites, 0);
  }
  assert.equal(byId('gif-ordinary-upload').expected.ordinaryAdmissionRequired, true);
  assert.equal(byId('hub-gif-plus-ordinary-carried-p3').expected.providerExemption, false);
  assert.equal(contract.gif.releaseScope.mixedHub.status, 'DEFERRED_P3');
});
check('visual examples use GIF/hero/black and never the background', () => {
  for (const c of fixtures.cases.filter(c => c.section === 'overviewVisual')) {
    assert.equal(c.expected.src, c.input.browseAnimationUrl || c.input.heroImageUrl);
    assert.notEqual(c.expected.src, c.input.backgroundImageUrl);
    assert.equal(c.expected.kind === 'black', c.expected.src === null);
  }
});
check('counts fixtures distinguish committed action/read failure and unreadable IDs', () => {
  assert.equal(byId('actor-counts').response.likeCount, byId('actor-counts').response.counts.likeCount);
  assert.equal(byId('committed-count-read-failed').response.committed, true);
  assert.equal(byId('committed-count-read-failed').expected.resend, false);
  assert.equal(byId('actor-like-count-read-failed').response.likeCount, null);
  assert.equal(byId('actor-like-count-read-failed').expected.resend, false);
  assert.equal(Object.hasOwn(byId('actor-counts-opaque').response, 'countsUnavailable'), false);
  assert.equal(byId('comment-status-fresh-counts').expected.additionalWrites, 0);
  for (const id of ['verse-like-count-failed', 'predefined-unlike-count-failed']) {
    assert.equal(byId(id).response.likeCount, null);
    assert.equal(byId(id).response.countsUnavailable, true);
    assert.equal(byId(id).expected.resend, false);
  }
  assert.equal(byId('verse-unlike-real-zero').response.likeCount, 0);
  assert.equal(Object.hasOwn(byId('verse-unlike-real-zero').response, 'countsUnavailable'), false);
  assert.equal(byId('predefined-like-write-failed').expected.claimCommitted, false);
  assert.equal(byId('predefined-like-cache-failed').expected.resend, false);
  assert.equal(contract.counts.verseLikeMutation.routes.length, 3);
  const entries = byId('batch-counts-private-or-missing').response.items;
  assert.equal(entries[1].counts, null);
  assert.deepEqual(Object.keys(entries[1]), Object.keys(entries[2]));
});
check('board totals and Verse-card read failures retain identity and unknown outcomes', () => {
  assert.equal(byId('board-preview-total').response.itemCount, 4);
  assert.equal(byId('board-preview-total').response.items.length, 1);
  assert.equal(byId('board-zero-preview').response.items.length, 0);
  assert.equal(byId('board-zero-preview').response.itemCount, 4);
  assert.equal(byId('board-scan-cap').response.itemCount, null);
  assert.equal(byId('board-scan-cap').expected.claimEndOfBoard, false);
  assert.equal(byId('board-private-persona-detail').expected.itemReads, 0);
  assert.equal(byId('board-save-summary-unavailable').response.ok, true);
  assert.equal(byId('board-save-summary-unavailable').expected.resend, false);
  assert.equal(byId('verse-card-snapshot-unavailable').response.status, 503);
  assert.equal(contract.counts.boardReadTotals.routes.length, 4);
});
check('whole-Verse metrics distinguish released scope, unavailable and real zero', () => {
  assert.equal(contract.counts.verseContentMetrics.routes.length, 2);
  assert.equal(byId('verse-content-public-scope').response.stats.likeCount, 2);
  assert.equal(byId('verse-content-public-unavailable').response.stats.likeCount, null);
  assert.equal(byId('verse-content-public-unavailable').expected.resend, false);
  assert.equal(byId('verse-content-real-zero').response.stats.likeCount, 0);
  assert.equal(byId('verse-content-owner-scope').response.metrics.posts.scope, 'released_readable');
  assert.equal(byId('verse-content-owner-unavailable').response.metrics.posts.available, false);
  assert.equal(byId('verse-content-owner-unavailable').response.metrics.members.available, true);
  assert.equal(byId('verse-content-bounded').expected.returnPartialTotal, false);
});
check('every disallowed crawler state has identical item-free metadata', () => {
  const expected = byId('crawler-private').expected;
  for (const state of contract.publicShare.genericFor) assert.deepEqual(byId(`crawler-${state}`).expected, expected);
});
check('unread totals and row sums agree; unavailable rail is not a fresh zero', () => {
  const f = byId('unread-exact');
  assert.equal(f.response.total, f.response.direct + f.response.lookInto);
  assert.equal(f.response.lookInto, f.rows.reduce((sum, row) => sum + row.unreadCount, 0));
  for (const row of f.rows) assert.equal(row.unreadCount, row.targets.reduce((sum, t) => sum + t.unreadCount, 0));
  assert.equal(byId('unread-rail-unavailable').expected.replaceLookIntoWithZero, false);
  const known = byId('unread-known-dm-and-channels');
  assert.equal(known.response.lookInto, known.input.lookIntoDm + known.input.listedHubChannelCounts.reduce((a, b) => a + b, 0));
  assert.equal(known.response.total, known.response.direct + known.response.lookInto);
  assert.equal(known.response.lookIntoScope, 'direct_messages_and_listed_channels');
  assert.equal(known.expected.nativeCountsIncluded, true);
  assert.equal(known.expected.nativeUnreadAvailable, true);
  assert.equal(byId('unread-work-discussion-not-measured').expected.provesRead, false);
  assert.equal(contract.unread.implementationCheckpoint.status, 'BOUNDED_KNOWN_SCOPE_IMPLEMENTED_REVIEW_RELEASE_PENDING');
});
check('save policy fixtures keep owner-only writes and stale revision refusal', () => {
  assert.equal(byId('save-nonowner').expected.status, 403);
  assert.equal(byId('save-conflict').expected.writes, 0);
  assert.equal(byId('save-reader-default').response.capabilities.canManageContentPolicy, false);
  assert.equal(byId('save-schema-unavailable').expected.showSave, false);
  assert.equal(byId('save-lost-response').expected.automaticReplay, false);
});
check('private/held work fixtures cannot share; canonical post ID retained', () => {
  const yes = byId('share-public-work').response;
  assert.equal(yes.id, yes.share.id);
  for (const c of fixtures.cases.filter(c => c.section === 'shareCapability' && c.id !== 'share-public-work')) {
    assert.equal(c.response.capabilities.canShare, false);
    assert.equal(c.response.share, null);
  }
});
check('Aesthetic refusal preserves existing rooms; calls remain transport-only', () => {
  assert.equal(byId('aesthetic-new-room').expected.writes, 0);
  assert.equal(byId('aesthetic-new-room').expected.existingRoomsPreserved, true);
  assert.equal(byId('aesthetic-tracker-write-failed').expected.freshSuccess, false);
  assert.equal(byId('aesthetic-tracker-read-failed').response.stale, true);
  assert.equal(byId('aesthetic-tracker-cas-lost').expected.writeAttempts, 1);
  assert.equal(contract.calls.mediaAccess, false);
  assert.equal(contract.calls.e2eeEnabled, false);
});
process.stdout.write(`${probes}/${probes} probes; ${fixtures.cases.length} synthetic examples. No implementation, physical or live pass claimed.\n`);
