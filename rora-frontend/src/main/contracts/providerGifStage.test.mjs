import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { providerGifAttachment, describeHubAttachment, sameHubAttachmentSource, HUB_PROVIDER_GIF_RELEASE } from '../messages/lib/hubProviderGif.js';
import { createReliableSendTransport } from '../../blocks/features/channel-hub/runtime/send/reliableSendTransport.js';
import { createReliableSendController } from '../../blocks/features/channel-hub/runtime/send/reliableSendController.js';
import { createComposingHubAttachments } from '../messages/lib/composingHubAttachments.js';
import { createRecoveryStore } from '../../platform/recoveryStore.js';
import { createSessionBoundary } from '../../platform/sessionBoundary.js';
import { sendNativeLookIntoReply } from '../messages/lib/lookIntoCommunication.js';

const fixtures = JSON.parse(readFileSync(new URL('../../../../docs/reports/platform-sweep-2026-10/android/evidence/release225-gif/walkthrough-225-fixtures.json', import.meta.url)));
const gif = fixtures.cases.find(row => row.id === 'gif-text-and-gif').request.gif;
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const target = { verseId: 99, roomId: 88, channelId: 77 }, scope = { accountId: 999, ...target };
const stageReceipt = input => ({ version: 1, actionKey: input.actionKey, target, ordinal: input.ordinal, stageId: id(2), status: 'verified',
  expiresAt: '2099-01-01T00:00:00Z', replayed: false, attachment: { name: 'canonical.gif', mimeType: 'image/gif', mediaClass: 'image', sizeBytes: 24 } });
const sendReceipt = action => ({ version: 1, actionKey: action.actionKey, messageId: id(3), target, status: 'created', replayed: false, retryable: false, createdAt: '2026-11-03T00:00:00Z' });
function harness({ enabled } = {}) {
  const calls = []; let failSend = false, stageError = null, badReceipt = false, unknown = false;
  const client = {
    async post(url, body) {
      calls.push({ url, body: structuredClone(body) });
      if (url.endsWith('/provider-gif')) {
        if (stageError) throw stageError;
        const receipt = stageReceipt(body); if (badReceipt) receipt.ordinal++;
        return { status: 200, data: receipt };
      }
      if (url.endsWith('/messages/send')) { if (failSend) throw Error('lost ACK'); return { data: sendReceipt(body) }; }
      assert.fail(`Unexpected route ${url}`);
    },
    async get(url) {
      calls.push({ read: url });
      return { data: { version: 1, contract: 'cs6-hub-receipt-2026-11-01.3', actionKey: id(1), state: unknown ? 'unknown' : 'committed', exactReplayAllowed: false,
        ...(unknown ? {} : { receipt: sendReceipt({ actionKey: id(1) }) }) } };
    },
  };
  const transport = createReliableSendTransport({ client, ...(enabled === undefined ? {} : { providerGifEnabled: () => enabled }) });
  let savedStages = null, durable = true, disk;
  const stages = { load: () => savedStages, save: (_, row) => { savedStages = structuredClone(row); return true; }, flush: async () => durable, remove: () => { savedStages = null; } };
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, value) => { disk = value; }, flush: async () => durable } });
  const boundary = createSessionBoundary(); boundary.reset(999);
  return { client, transport, calls, stages, boundary, store, lost: value => { failSend = value; }, failStage: value => { stageError = value; }, badReceipt: () => { badReceipt = true; },
    unknown: () => { unknown = true; }, diskFailure: () => { durable = false; },
    controller: () => createReliableSendController({ transport, stageStore: stages, uuidGenerator: () => id(1) }),
    composing: () => createComposingHubAttachments({ transport, store, boundary, uuid: () => id(1) }) };
}

test('published provider envelope retains nullable dimensions without bytes, clearance, or a client content hash', async () => {
  const picked = providerGifAttachment({ ...gif, width: null, height: null, clearance: 'approved', sha256: 'untrusted' });
  assert.equal(picked.gif.width, null); assert.equal(picked.gif.height, null);
  assert.equal(picked.kind, 'provider-gif'); assert.equal(picked.size, undefined);
  assert.equal(picked.gif.clearance, undefined); assert.equal(picked.gif.sha256, undefined);
  assert.deepEqual(await describeHubAttachment(picked), { kind: 'provider-gif', gif: picked.gif });
  assert.ok(sameHubAttachmentSource(await describeHubAttachment(picked), await describeHubAttachment(providerGifAttachment(gif))));
  assert.equal(sameHubAttachmentSource({ kind: 'provider-gif', gif }, {}), false);
  assert.equal(sameHubAttachmentSource({ kind: 'provider-gif', gif }, { kind: 'provider-gif', gif: { ...gif, providerId: 'different' } }), false);
  assert.throws(() => providerGifAttachment({ ...gif, provider: 'tenor' }));
});

test('combined provider route is enabled; explicit disabled transport never falls back to ordinary upload', async () => {
  assert.equal(HUB_PROVIDER_GIF_RELEASE.enabled, true);
  assert.equal(HUB_PROVIDER_GIF_RELEASE.contract, 'walkthrough-2026-11-04.17');
  const h = harness({ enabled: false });
  await assert.rejects(h.transport.stageAttachment({ actionKey: id(1), target, ordinal: 0, file: providerGifAttachment(gif) }), error => error.category === 'provider_gif_release_pending');
  assert.equal(h.calls.length, 0);
});

test('native Hub stages provider metadata once; send keeps accompanying text and consumes the exact stage', async () => {
  const h = harness(), controller = h.controller(); controller.bindScope(scope, { canWrite: true });
  controller.setDraftText('[sweep-test] benign caption');
  await controller.selectAttachments([providerGifAttachment(gif)]);
  assert.equal(h.calls[0].url, '/verses/99/channel-hub/attachments/provider-gif');
  assert.equal(h.calls[0].body.actionKey, id(1)); assert.equal(h.calls[0].body.ordinal, 0);
  assert.equal(h.calls[0].body.gif.providerId, gif.providerId);
  assert.deepEqual(Object.keys(h.calls[0].body), ['version', 'actionKey', 'roomId', 'channelId', 'ordinal', 'gif']);
  await controller.send();
  assert.equal(h.calls.length, 2); assert.equal(h.calls[1].body.body, '[sweep-test] benign caption');
  assert.equal(h.calls[1].body.attachments[0].clientAttachmentId, id(2));
});

test('native Hub recovered stage receipt sends GIF-only without downloading, staging or replacing its identity', async () => {
  const h = harness(), first = h.controller(); first.bindScope(scope, { canWrite: true });
  await first.selectAttachments([providerGifAttachment(gif)]); first.dispose();
  const second = h.controller(); second.bindScope(scope, { canWrite: true }); await second.send();
  assert.equal(h.calls.length, 2); assert.equal(h.calls[1].body.body, '');
  assert.equal(h.calls[1].body.actionKey, id(1));
});

for (const status of [400, 403, 429, 503]) test(`provider admission ${status} cannot send or fall back; caption stays in draft`, async () => {
  const h = harness(); h.failStage({ response: { status, data: { code: status === 400 ? 'external_media_unverified' : 'provider_unavailable' } } });
  const c = h.controller(); c.bindScope(scope, { canWrite: true }); c.setDraftText('[sweep-test] kept');
  await c.selectAttachments([providerGifAttachment(gif)]); await c.send();
  assert.equal(h.calls.length, 1); assert.equal(c.getViewModel().draft.text, '[sweep-test] kept');
});

test('stage receipt scope mismatch is not deliverable', async () => {
  const h = harness(); h.badReceipt();
  const c = h.controller(); c.bindScope(scope, { canWrite: true });
  await c.selectAttachments([providerGifAttachment(gif)]); await c.send(); assert.equal(h.calls.length, 1);
});

test('provider stage waits for durable local identity before dispatch', async () => {
  const h = harness(); h.diskFailure();
  const c = h.controller(); c.bindScope(scope, { canWrite: true });
  await c.selectAttachments([providerGifAttachment(gif)]); assert.equal(h.calls.length, 0);
});

test('Look Into stage-on-pick reuses receipt after reload and freezes text plus provider selection on lost send', async () => {
  const h = harness(), files = [providerGifAttachment(gif)];
  await h.composing().select(999, 'fixture', target, files);
  h.lost(true);
  await assert.rejects(h.composing().send(999, 'fixture', target, { files, text: '[sweep-test] caption' }));
  await assert.rejects(h.composing().send(999, 'fixture', target, { files: [providerGifAttachment({ ...gif, providerId: 'different' })], text: '[sweep-test] caption' }));
  await assert.rejects(h.composing().send(999, 'fixture', target, { files, text: 'changed text' }));
  assert.equal(h.calls.length, 2);
  const receipt = await h.composing().send(999, 'fixture', target, { files, text: '[sweep-test] caption' });
  assert.equal(receipt.actionKey, id(1)); assert.equal(h.calls.length, 3); assert.ok(h.calls[2].read);
});

test('Look Into unknown outcome never stages or sends again, and account changes deny recovery', async () => {
  const h = harness(), files = [providerGifAttachment(gif)]; h.lost(true); h.unknown();
  const send = () => h.composing().send(999, 'fixture', target, { files, text: 'saved' });
  await assert.rejects(send()); await assert.rejects(send()); await assert.rejects(send());
  assert.equal(h.calls.filter(c => c.url).length, 2);
  h.boundary.reset(998); const count = h.calls.length; await assert.rejects(send()); assert.equal(h.calls.length, count);
});

test('legacy Look Into one-shot GIF lane cannot bypass durable recovery', async () => {
  const h = harness(); await assert.rejects(sendNativeLookIntoReply(h.client, { ...target, surfaceKind: 'channel' }, { gif }), /saved composer/);
  assert.equal(h.calls.length, 0);
});

test('ordinary image upload stays multipart on the ordinary route and has no provider exception', async () => {
  const calls = [];
  const transport = createReliableSendTransport({ client: { async post(url, body) { calls.push({ url, body }); return { data: stageReceipt({ actionKey: body.get('actionKey'), ordinal: Number(body.get('ordinal')) }) }; } } });
  const file = new File(['benign generated bytes'], 'shape.gif', { type: 'image/gif' });
  await transport.stageAttachment({ actionKey: id(1), target, ordinal: 0, file });
  assert.equal(calls[0].url, '/verses/99/channel-hub/attachments/stage'); assert.ok(calls[0].body instanceof FormData);
  assert.equal(calls[0].body.get('gif'), null); assert.equal(calls[0].body.get('attachment').name, 'shape.gif');
});
