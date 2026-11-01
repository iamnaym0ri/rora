// Reviewer probe (server-review-client, 9259f5cc): a dispatched Hub send whose
// request never reached the server. Mocked transport only; no network.
const root = process.argv[2];
const { createReliableSendController, RELIABLE_SEND_PHASE } = await import(`${root}/rora-frontend/src/blocks/features/channel-hub/runtime/send/reliableSendController.js`);
const { ReliableSendTransportError } = await import(`${root}/rora-frontend/src/blocks/features/channel-hub/runtime/send/reliableSendTransport.js`);
const SCOPE = { accountId: 5, verseId: 41, roomId: 7, channelId: 9 };
const uuids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "66666666-6666-4666-8666-666666666666"];
let sends = 0, receipts = 0, t = Date.parse("2026-11-01T00:00:00Z");
const controller = createReliableSendController({
  transport: {
    async readReview() { return null; },
    async readReceipt(action) { receipts++; return { contract: "cs6-hub-receipt-2026-11-01.3", version: 1, actionKey: action.actionKey, state: "unknown", reason: "unproven_absence", exactReplayAllowed: false }; },
    async send() { sends++; throw new ReliableSendTransportError("network_ambiguous", { retryable: true, ambiguous: true }); },
  },
  uuidGenerator: () => uuids.shift(),
  clock: () => t,
});
controller.bindScope(SCOPE, { isOnline: true, canWrite: true });
controller.setDraftText("[sweep-test] first");
await controller.send();
const vm1 = controller.getViewModel();
await controller.retry(); await controller.checkReview();
t += 2 * 86400000; // two days later
await controller.retry(); await controller.checkReview();
controller.abandon();
controller.setDraftText("[sweep-test] second, a new message");
const second = await controller.send();
const vm = controller.getViewModel();
console.log(JSON.stringify({ sendsAfterFirst: 1, totalSends: sends, receiptReads: receipts,
  phaseAfterFirst: vm1.phase, phaseNow: vm.phase, savedPhase: vm.savedMessage?.phase ?? null,
  secondSendResult: second === null ? "null (refused)" : "accepted",
  draftText: vm.draft?.text, canWithdraw: vm.savedMessage?.canWithdraw ?? null, canRevise: vm.savedMessage?.canRevise ?? null,
  retryControl: vm.savedMessage?.retry ?? vm.retry ?? null }, null, 1));
