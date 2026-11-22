// REFINEMENT List 02 S4: unsending a message the recipient has not read drops their badge and inbox at once.
// Cause: the unread count is computed from the messages (main_thread_unread_counts_v1), and an unsend deletes the row,
// so /messages/unread-summary was already right; but the unsend rang only `messages.thread:<id>` (seen only with
// that thread open), never `messages.unread` or `inbox`, so the recipient's badge kept the old number.
// Real: the delete handler, the signal model's unsend ring, the emitters, the bus and the hub with fake connections.
// Mocked: the messaging model's seat and mutation reads, the participant read and the restrict read.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ outcome: "deleted", participants: [28, 30], restrictors: [], emits: [] }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../roraArch/models/messagingModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getThreadForUser: async (_userId, threadId) => ({ thread: { id: threadId, kind: "dm" }, messages: [] }),
  mutateOwnedMessage: async (args) => ({ outcome: h.outcome, result: { id: args.messageId, thread_id: args.threadId, attachments: [] } }),
}));
vi.mock("../roraArch/models/messageSignalModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  directRecipients: async (_threadId, senderUserId) => h.participants.filter((id) => id !== Number(senderUserId)),
}));
vi.mock("../roraArch/models/blockModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  filterRestrictorsOf: async (_userId, ids) => ids.filter((id) => h.restrictors.includes(Number(id))),
}));
vi.mock("../realtimeArch/realtimeBus.js", async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, emit: (payload) => { h.emits.push(payload); return real.emit(payload); } };
});

process.env.SUPABASE_URL ||= "http://127.0.0.1:1";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "synthetic-no-network";
process.env.RORA_REALTIME_ENABLED = "1";
delete process.env.REDIS_URL;
const { EVENT, FRAME } = await import("../realtimeArch/realtimeContract.js");
const hub = await import("../realtimeArch/realtimeHub.js");
const messaging = await import("../roraArch/services/messagingService.js");

const res = () => { const out = { statusCode: 200, body: undefined }; out.status = (c) => { out.statusCode = c; return out; }; out.json = (b) => { out.body = b; return out; }; out.set = () => out; return out; };
async function subscriber(userId) {
  const written = [];
  const { connection } = hub.openConnection({ userId, write: (frame, data) => { written.push([frame, data]); return true; }, close: () => {} });
  await hub.setSubscriptions(connection.id, ["messages.unread", "inbox"]);
  return () => written.filter(([f]) => f === FRAME.EVENT).map(([, d]) => d.event).sort();
}
async function unsend(senderId = 28) {
  const out = res();
  await messaging.deleteMessage({ user: { id: senderId }, params: { messageId: "9001" }, body: { threadId: "214" } }, out);
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
  return out;
}

beforeEach(() => { h.outcome = "deleted"; h.participants = [28, 30]; h.restrictors = []; h.emits = []; hub.__test.reset(); });

describe("unsend rings the recipient's unread count and inbox", () => {
  it("the recipient gets messages.unread.changed and inbox.changed; the sender gets neither", async () => {
    const recipient = await subscriber(30);
    const sender = await subscriber(28);
    const out = await unsend(28);
    expect(out.statusCode).toBe(200);
    expect(out.body).toMatchObject({ deleted: true, messageId: 9001 });
    expect(recipient()).toEqual([EVENT.INBOX_CHANGED, EVENT.MESSAGES_UNREAD_CHANGED].sort());
    expect(sender()).toEqual([]);
    // content-free doorbells, addressed to the recipient alone
    const rings = h.emits.filter((e) => e.event === EVENT.MESSAGES_UNREAD_CHANGED || e.event === EVENT.INBOX_CHANGED);
    expect(rings.map((e) => [e.event, e.audienceUserId, e.data ?? null])).toEqual([
      [EVENT.MESSAGES_UNREAD_CHANGED, 30, null],
      [EVENT.INBOX_CHANGED, 30, null],
    ]);
  });

  it("every other participant of a group is rung; a recipient who restricted the sender is not (as on send)", async () => {
    h.participants = [28, 30, 31, 32];
    h.restrictors = [32];
    await unsend(28);
    const audience = h.emits.filter((e) => e.event === EVENT.MESSAGES_UNREAD_CHANGED).map((e) => e.audienceUserId).sort();
    expect(audience).toEqual([30, 31]);
  });

  it("nothing rings when nothing was deleted", async () => {
    h.outcome = "not_found";
    const out = await unsend(28);
    expect(out.statusCode).toBe(404);
    expect(h.emits.filter((e) => e.event === EVENT.MESSAGES_UNREAD_CHANGED || e.event === EVENT.INBOX_CHANGED)).toEqual([]);
  });
});
