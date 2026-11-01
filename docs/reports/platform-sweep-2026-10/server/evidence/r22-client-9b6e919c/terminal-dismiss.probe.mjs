// Reviewer probe (9b6e919c): terminal saved Hub records -> Dismiss -> NEW message. Mocked transports only.
const root = process.argv[2];
const { createReliableSendController } = await import(`${root}/rora-frontend/src/blocks/features/channel-hub/runtime/send/reliableSendController.js`);
const { ReliableSendTransportError } = await import(`${root}/rora-frontend/src/blocks/features/channel-hub/runtime/send/reliableSendTransport.js`);
const { createComposingHubAttachments } = await import(`${root}/rora-frontend/src/main/messages/lib/composingHubAttachments.js`);
const env = (a, state) => ({ contract: "cs6-hub-receipt-2026-11-01.3", version: 1, actionKey: a.actionKey, state, exactReplayAllowed: false });
const rcpt = (a) => ({ version: 1, actionKey: a.actionKey, status: "created", messageId: "33333333-3333-4333-8333-333333333333", createdAt: "2026-11-01T00:00:00.000Z", replayed: false, retryable: false, target: { ...a.target } });
const out = {};
{ // native committed_unavailable
  const uuids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"]; const keys = [];
  const c = createReliableSendController({ transport: { async readReview() { return null; }, async readReceipt(a) { return env(a, "committed_unavailable"); },
      async send(a) { keys.push(a.actionKey); if (keys.length === 1) throw new ReliableSendTransportError("network_ambiguous", { retryable: true, ambiguous: true }); return rcpt(a); } },
    uuidGenerator: () => uuids.shift() });
  c.bindScope({ accountId: 5, verseId: 41, roomId: 7, channelId: 9 }, { isOnline: true, canWrite: true });
  c.setDraftText("[sweep-test] first"); await c.send(); await c.checkReview();
  const vm = c.getViewModel(); const sendsBefore = keys.length;
  const dismissed = await c.dismissTerminal(); const sendsAfterDismiss = keys.length; const after = c.getViewModel();
  c.setDraftText("[sweep-test] second"); const second = await c.send();
  out.native_committed_unavailable = { phase: vm.phase, canDismiss: vm.savedMessage?.canDismiss, savedTextShown: vm.savedMessage?.text, dismissed, zeroSendsOnDismiss: sendsAfterDismiss === sendsBefore, draftAfter: after.draft?.text, notice: after.review?.notice ?? null, secondSend: second === null ? "refused" : "accepted", newKey: keys[1] && keys[1] !== keys[0] };
}
{ // native content_refused (definite refusal at send) -> Dismiss restores text
  const uuids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"]; const keys = [];
  const c = createReliableSendController({ transport: { async readReview() { return null; }, async readReceipt(a) { return env(a, "unknown"); },
      async send(a) { keys.push(a.actionKey); if (keys.length === 1) throw new ReliableSendTransportError("content_refused", { status: 422 }); return rcpt(a); } },
    uuidGenerator: () => uuids.shift() });
  c.bindScope({ accountId: 5, verseId: 41, roomId: 7, channelId: 9 }, { isOnline: true, canWrite: true });
  c.setDraftText("[sweep-test] refused text"); await c.send();
  const vm = c.getViewModel(); const dismissed = await c.dismissTerminal(); const after = c.getViewModel();
  const second = await c.send();
  out.native_content_refused = { phase: vm.phase, category: vm.failure?.category ?? null, canDismiss: vm.savedMessage?.canDismiss, canRevise: vm.savedMessage?.canRevise, dismissed, draftAfter: after.draft?.text, sends: keys.length, secondSend: second === null ? "refused" : "accepted", newKey: keys[1] && keys[1] !== keys[0] };
}
function lookInto({ sendError, receiptState = "committed_unavailable", stageRefuseFirst = false }) {
  const rows = new Map(); const store = { get: (a, k) => rows.get(`${a}|${k}`) ?? null, put: (a, k, v) => (rows.set(`${a}|${k}`, structuredClone(v)), true), flush: async () => true, removeAndFlush: async (a, k) => (rows.delete(`${a}|${k}`), true) };
  const boundary = { capture: () => 1, current: () => true, account: () => 5 }; const target = { verseId: 41, roomId: 7, channelId: 9 }; let n = 0; const keys = [];
  const transport = { async stageAttachment({ actionKey, ordinal, file }) { n++; if (stageRefuseFirst && n === 1) { const e = Error("refused"); e.category = "file_too_large_to_check"; throw e; }
      return { version: 1, actionKey, stageId: `00000000-0000-4000-8000-00000000000${n}`, target, ordinal, status: 'verified', expiresAt: '2099-01-01T00:00:00Z', replayed: false, attachment: { name: file.name, mimeType: file.type, mediaClass: 'image', sizeBytes: file.size } }; },
    async send(a) { keys.push(a.actionKey); if (keys.length === 1 && sendError) { const e = Error("x"); e.category = sendError; throw e; } return { version: 1, actionKey: a.actionKey, messageId: "33333333-3333-4333-8333-333333333333", target, status: 'created', replayed: false, retryable: false, createdAt: '2026-11-01T00:00:00Z' }; },
    async readReceipt(a) { return env(a, receiptState); } };
  const ids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "44444444-4444-4444-8444-444444444444"];
  return { hub: createComposingHubAttachments({ store, boundary, transport, uuid: () => ids.shift() }), keys, target, stages: () => n };
}
const png = (b) => new File([new Uint8Array([137, 80, 78, 71, b])], `shape-${b}.png`, { type: "image/png" });
for (const cat of ["committed_unavailable", "content_refused"]) { // Look Into terminal at send
  const L = lookInto({ sendError: cat }); const r = {}; let restored = null;
  try { await L.hub.send(5, "s", L.target, { files: [png(1)], text: "[sweep-test] first", replyToMessageId: null }); } catch (e) { r.first = e.message; }
  try { await L.hub.send(5, "s", L.target, { files: [png(2)], text: "[sweep-test] NEW", replyToMessageId: null }); r.newBeforeDismiss = "accepted"; } catch (e) { r.newBeforeDismiss = e.message; }
  const sendsBefore = L.keys.length;
  r.dismiss = await L.hub.dismissTerminal(5, "s", L.target, async d => { restored = d.text; return true; }); r.restored = restored; r.zeroSendsOnDismiss = L.keys.length === sendsBefore;
  const receipt = await L.hub.send(5, "s", L.target, { files: [png(2)], text: "[sweep-test] NEW", replyToMessageId: null });
  r.newAfterDismiss = receipt?.actionKey ? "accepted" : "?"; r.newKey = L.keys[1] !== L.keys[0];
  out[`lookInto_${cat}`] = r;
}
{ // Look Into: a refused PICK now makes the composing row terminal (pre-send)
  const L = lookInto({ stageRefuseFirst: true }); const r = {};
  try { await L.hub.select(5, "s", L.target, [png(1)]); } catch (e) { r.pick = e.category || e.message; }
  try { await L.hub.send(5, "s", L.target, { files: [png(2)], text: "[sweep-test] other file", replyToMessageId: null }); r.otherFileBeforeDismiss = "accepted"; } catch (e) { r.otherFileBeforeDismiss = e.message; }
  r.dismiss = await L.hub.dismissTerminal(5, "s", L.target, async () => true);
  const receipt = await L.hub.send(5, "s", L.target, { files: [png(2)], text: "[sweep-test] other file", replyToMessageId: null });
  r.otherFileAfterDismiss = receipt?.actionKey ? "accepted" : "?"; r.sends = L.keys.length;
  out.lookInto_refused_pick = r;
}
console.log(JSON.stringify(out, null, 1));
