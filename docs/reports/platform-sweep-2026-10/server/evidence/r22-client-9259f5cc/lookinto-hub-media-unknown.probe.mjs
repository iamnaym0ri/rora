// Reviewer probe: Look Into Hub media send whose request never reached the server; then a NEW media message in the same thread.
const root = process.argv[2];
const { createComposingHubAttachments } = await import(`${root}/rora-frontend/src/main/messages/lib/composingHubAttachments.js`);
const rows = new Map();
const store = { get: (a, k) => rows.get(`${a}|${k}`) ?? null, put: (a, k, v) => (rows.set(`${a}|${k}`, structuredClone(v)), true), flush: async () => true, removeAndFlush: async (a, k) => (rows.delete(`${a}|${k}`), true) };
const boundary = { capture: () => 1, current: () => true, account: () => 5 };
let sends = 0, stages = 0;
const target = { verseId: 41, roomId: 7, channelId: 9 };
const transport = {
  async stageAttachment({ actionKey, ordinal, file }) { stages++;
    return { version: 1, actionKey, stageId: `00000000-0000-4000-8000-00000000000${stages}`, target, ordinal, status: 'verified', expiresAt: '2099-01-01T00:00:00Z', replayed: false,
      attachment: { name: file.name, mimeType: file.type, mediaClass: 'image', sizeBytes: file.size } }; },
  async send() { sends++; const e = Error("network"); e.category = "network_ambiguous"; e.ambiguous = true; throw e; },
  async readReceipt(a) { return { contract: "cs6-hub-receipt-2026-11-01.3", version: 1, actionKey: a.actionKey, state: "unknown", reason: "unproven_absence", exactReplayAllowed: false }; },
};
const ids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"];
const hub = createComposingHubAttachments({ store, boundary, transport, uuid: () => ids.shift() });
const png = (n) => new File([new Uint8Array([137, 80, 78, 71, n])], `shape-${n}.png`, { type: "image/png" });
const out = {};
try { await hub.send(5, "scope-a", target, { files: [png(1)], text: "[sweep-test] first", replyToMessageId: null }); } catch (e) { out.first = e.message; }
try { await hub.send(5, "scope-a", target, { files: [png(1)], text: "[sweep-test] first", replyToMessageId: null }); } catch (e) { out.checkAgain = e.message; }
try { await hub.send(5, "scope-a", target, { files: [png(2)], text: "[sweep-test] a NEW message", replyToMessageId: null }); out.newMessage = "accepted"; } catch (e) { out.newMessage = e.message; }
try { await hub.consumed(5, "scope-a"); out.consumed = "removed"; } catch (e) { out.consumed = e.message; }
console.log(JSON.stringify({ ...out, sends, stages, savedRows: rows.size }, null, 1));
