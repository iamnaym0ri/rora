// Reviewer probe (6ea5dd58): terminal Hub outcomes after a lost response, then a NEW message. Mocks only.
const root = process.argv[2];
const { createReliableSendController } = await import(`${root}/rora-frontend/src/blocks/features/channel-hub/runtime/send/reliableSendController.js`);
const { ReliableSendTransportError } = await import(`${root}/rora-frontend/src/blocks/features/channel-hub/runtime/send/reliableSendTransport.js`);
const { createComposingHubAttachments } = await import(`${root}/rora-frontend/src/main/messages/lib/composingHubAttachments.js`);
const env = (a, state) => ({ contract: "cs6-hub-receipt-2026-11-01.3", version: 1, actionKey: a.actionKey, state, exactReplayAllowed: false, ...(state === "unknown" ? { reason: "unproven_absence" } : {}) });
const out = {};
// 1. native Hub: unknown -> discard -> new send (fix check) and committed_unavailable -> new send
for (const final of ["unknown", "committed_unavailable", "refused"]) {
  const uuids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"]; let sends = 0;
  const c = createReliableSendController({
    transport: { async readReview() { return null; }, async readReceipt(a) { return env(a, final); },
      async send(a) { sends++; if (sends === 1) throw new ReliableSendTransportError("network_ambiguous", { retryable: true, ambiguous: true });
        return { version: 1, actionKey: a.actionKey, status: "created", messageId: "33333333-3333-4333-8333-333333333333", createdAt: "2026-11-01T00:00:00.000Z", replayed: false, retryable: false, target: { ...a.target } }; } },
    uuidGenerator: () => uuids.shift() });
  c.bindScope({ accountId: 5, verseId: 41, roomId: 7, channelId: 9 }, { isOnline: true, canWrite: true });
  c.setDraftText("[sweep-test] first"); await c.send(); await c.checkReview();
  const vm = c.getViewModel(); const discarded = vm.savedMessage?.canDiscardUnknown ? await c.discardUnknown() : "not offered";
  const after = c.getViewModel(); const draftAfterDiscard = after.draft?.text;
  c.setDraftText("[sweep-test] second"); const second = await c.send();
  out[`native_${final}`] = { phaseAfterCheck: vm.phase, failure: vm.failure?.category ?? vm.savedMessage?.failure ?? null, canDiscardUnknown: vm.savedMessage?.canDiscardUnknown, canRevise: vm.savedMessage?.canRevise, discarded, draftAfterDiscard, secondSend: second === null ? "refused" : "accepted", sends, keyOfSecond: second === null ? null : "new" };
}
// 2. Look Into Hub media: send answered 410 committed_unavailable, then a NEW media message
{
  const rows = new Map(); const store = { get: (a, k) => rows.get(`${a}|${k}`) ?? null, put: (a, k, v) => (rows.set(`${a}|${k}`, structuredClone(v)), true), flush: async () => true, removeAndFlush: async (a, k) => (rows.delete(`${a}|${k}`), true) };
  const boundary = { capture: () => 1, current: () => true, account: () => 5 }; const target = { verseId: 41, roomId: 7, channelId: 9 }; let n = 0, sends = 0;
  const transport = { async stageAttachment({ actionKey, ordinal, file }) { n++; return { version: 1, actionKey, stageId: `00000000-0000-4000-8000-00000000000${n}`, target, ordinal, status: 'verified', expiresAt: '2099-01-01T00:00:00Z', replayed: false, attachment: { name: file.name, mimeType: file.type, mediaClass: 'image', sizeBytes: file.size } }; },
    async send() { sends++; const e = Error("gone"); e.category = "committed_unavailable"; throw e; }, async readReceipt(a) { return env(a, "committed_unavailable"); } };
  const ids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
  const hub = createComposingHubAttachments({ store, boundary, transport, uuid: () => ids.shift() });
  const png = (b) => new File([new Uint8Array([137, 80, 78, 71, b])], `shape-${b}.png`, { type: "image/png" });
  const r = {};
  try { await hub.send(5, "s", target, { files: [png(1)], text: "[sweep-test] first", replyToMessageId: null }); } catch (e) { r.first = e.message; }
  const saved = hub.saved(5, "s", target); r.savedStopped = saved?.stopped ?? null; r.recoverySectionShown = Boolean(saved?.action && !saved.held && !saved.stopped);
  try { r.discard = await hub.discardUnknown(5, "s", target, async () => true); } catch (e) { r.discard = e.message; }
  try { await hub.send(5, "s", target, { files: [png(2)], text: "[sweep-test] a NEW message", replyToMessageId: null }); r.newMessage = "accepted"; } catch (e) { r.newMessage = e.message; }
  try { await hub.consumed(5, "s"); r.consumed = "removed"; } catch (e) { r.consumed = e.message; }
  r.sends = sends; out.lookInto_committed_unavailable = r;
}
console.log(JSON.stringify(out, null, 1));
