// Reviewer probe (6ea5dd58): Look Into Hub media unknown -> user Discard -> a NEW media message uses a NEW key. Mocks only.
const root = process.argv[2];
const { createComposingHubAttachments } = await import(`${root}/rora-frontend/src/main/messages/lib/composingHubAttachments.js`);
const rows = new Map(); const store = { get: (a, k) => rows.get(`${a}|${k}`) ?? null, put: (a, k, v) => (rows.set(`${a}|${k}`, structuredClone(v)), true), flush: async () => true, removeAndFlush: async (a, k) => (rows.delete(`${a}|${k}`), true) };
const boundary = { capture: () => 1, current: () => true, account: () => 5 }; const target = { verseId: 41, roomId: 7, channelId: 9 };
let n = 0; const sent = []; let restored = null;
const transport = { async stageAttachment({ actionKey, ordinal, file }) { n++; return { version: 1, actionKey, stageId: `00000000-0000-4000-8000-00000000000${n}`, target, ordinal, status: 'verified', expiresAt: '2099-01-01T00:00:00Z', replayed: false, attachment: { name: file.name, mimeType: file.type, mediaClass: 'image', sizeBytes: file.size } }; },
  async send(a) { sent.push(a.actionKey); if (sent.length === 1) { const e = Error("network"); e.category = "network_ambiguous"; throw e; }
    return { version: 1, actionKey: a.actionKey, messageId: "33333333-3333-4333-8333-333333333333", target, status: 'created', replayed: false, retryable: false, createdAt: '2026-11-01T00:00:00Z' }; },
  async readReceipt(a) { return { contract: "cs6-hub-receipt-2026-11-01.3", version: 1, actionKey: a.actionKey, state: "unknown", reason: "unproven_absence", exactReplayAllowed: false }; } };
const ids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
const hub = createComposingHubAttachments({ store, boundary, transport, uuid: () => ids.shift() });
const png = (b) => new File([new Uint8Array([137, 80, 78, 71, b])], `shape-${b}.png`, { type: "image/png" });
const r = {};
try { await hub.send(5, "s", target, { files: [png(1)], text: "[sweep-test] first", replyToMessageId: null }); } catch (e) { r.first = e.message; }
r.sendsBeforeChoice = sent.length;
r.discard = await hub.discardUnknown(5, "s", target, async d => { restored = d.text; return true; });
r.restoredText = restored; r.sendsAfterDiscard = sent.length; r.rowAfterDiscard = hub.saved(5, "s", target) ? "present" : "removed";
const receipt = await hub.send(5, "s", target, { files: [png(2)], text: "[sweep-test] first", replyToMessageId: null });
r.newSendKey = receipt.actionKey; r.keys = sent; r.newKeyDiffers = sent[0] !== sent[1]; r.stagesTotal = n;
console.log(JSON.stringify(r, null, 1));
