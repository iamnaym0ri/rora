// Reviewer probe: the network fails once (request never reached the server), then works.
const root = process.argv[2];
const { createReliableSendController } = await import(`${root}/rora-frontend/src/blocks/features/channel-hub/runtime/send/reliableSendController.js`);
const { ReliableSendTransportError } = await import(`${root}/rora-frontend/src/blocks/features/channel-hub/runtime/send/reliableSendTransport.js`);
const SCOPE = { accountId: 5, verseId: 41, roomId: 7, channelId: 9 };
const uuids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
let sends = 0; const server = new Map();
const receipt = (a) => ({ version: 1, actionKey: a.actionKey, status: "created", messageId: "33333333-3333-4333-8333-333333333333", createdAt: "2026-11-01T00:00:00.000Z", replayed: false, retryable: false, target: { ...a.target } });
const controller = createReliableSendController({
  transport: {
    async readReview() { return null; },
    async readReceipt(a) { return server.has(a.actionKey) ? { contract: "cs6-hub-receipt-2026-11-01.3", version: 1, actionKey: a.actionKey, state: "committed", receipt: { ...server.get(a.actionKey), status: "duplicate", replayed: true }, exactReplayAllowed: false }
      : { contract: "cs6-hub-receipt-2026-11-01.3", version: 1, actionKey: a.actionKey, state: "unknown", reason: "unproven_absence", exactReplayAllowed: false }; },
    async send(a) { sends++; if (sends === 1) throw new ReliableSendTransportError("network_ambiguous", { retryable: true, ambiguous: true }); const r = receipt(a); server.set(a.actionKey, r); return r; },
  },
  uuidGenerator: () => uuids.shift(),
});
controller.bindScope(SCOPE, { isOnline: true, canWrite: true });
controller.setDraftText("[sweep-test] first");
await controller.send();
await controller.retry(); await controller.checkReview(); await controller.retry();
controller.setDraftText("[sweep-test] second");
const second = await controller.send();
console.log(JSON.stringify({ tree: process.argv[3], sends, delivered: server.size, phase: controller.getViewModel().phase, secondSend: second === null ? "refused" : "accepted" }));
