import { beforeEach, expect, test, vi } from "vitest";
vi.mock("../shared/db.js", () => ({ supabase: {} }));
vi.mock("../shared/logger.js", () => ({ logger: { warn() {}, error() {}, info() {} } }));
import { actInboxV2, listInboxV2, unreadInboxV2 } from "../roraArch/services/inboxConversationService.js";

let now, snapshot, deps;
beforeEach(() => {
  process.env.SESSION_SECRET = "feed-batch1-isolated-inbox-secret";
  now = Date.parse("2026-10-12T00:00:00Z");
  snapshot = { maxEventId: "11", observedEventIds: ["10", "11"],
    events: [
      { id: 10, actor_id: 9, event_type: "post_commented", status: "unread", bucket: "content", created_at: "2026-10-12T00:00:00.000002Z" },
      { id: 11, actor_id: 9, event_type: "friend_request_received", status: "actionable", bucket: "requests", created_at: "2026-10-12T00:00:00.000001Z" },
    ],
    conversations: [{ thread_id: 50, kind: "dm", member_ids: [9], sender_ids: [9], activity_id: "21",
      activity_at: "2026-10-12T00:00:00.000003Z", unread_count: 2, read_through_id: "21" }],
  };
  deps = { snapshot: vi.fn(async () => structuredClone(snapshot)), filterEvents: async rows => rows,
    mutate: vi.fn(async () => {}), users: async () => [{ id: 9, username: "fixture" }],
    identityAllowed: async () => true, avatar: async () => null, now: () => now };
});
test("read-all binds unloaded/other-filter rows and observed thread watermark", async () => {
  const page = await listInboxV2(8, { filter: "content", limit: 1 }, deps);
  expect(page.events.map(r => r.id)).toEqual(["event:10"]);
  snapshot.conversations[0].read_through_id = "22"; // Arrival AFTER the rendered snapshot.
  snapshot.conversations[0].unread_count = 3;
  const response = await actInboxV2(8, "read-all", { snapshotToken: page.snapshotToken }, deps);
  expect(response).toEqual({ version: 2, account: 8, updated: true });
  expect(deps.mutate).toHaveBeenCalledExactlyOnceWith({ userId: 8, action: "read", eventMax: "11",
    itemIds: ["dm:50", "event:10", "event:11"], threads: { 50: "21" }, observedIds: ["10", "11"] });
});
test.each(["account", "expired", "forged-item"])("%s snapshot/action cannot mutate", async kind => {
  const page = await listInboxV2(8, {}, deps);
  if (kind === "expired") now += 15 * 60 * 1000;
  await expect(actInboxV2(kind === "account" ? 9 : 8, "dismiss", { snapshotToken: page.snapshotToken,
    itemIds: [kind === "forged-item" ? "dm:999" : "dm:50"] }, deps)).rejects.toBeDefined();
  expect(deps.mutate).not.toHaveBeenCalled();
});
test("dismiss deduplicates selected IDs and keeps the discriminated resource identity", async () => {
  const { snapshotToken } = await listInboxV2(8, {}, deps);
  await actInboxV2(8, "dismiss", { snapshotToken, itemIds: ["dm:50", "dm:50", "event:10"] }, deps);
  expect(deps.mutate.mock.calls[0][0]).toMatchObject({ action: "dismiss", itemIds: ["dm:50", "event:10"] });
});
test("failed presentation mutation never yields a successful acknowledgment", async () => {
  const { snapshotToken } = await listInboxV2(8, {}, deps);
  deps.mutate.mockRejectedValue({ code: "08006" });
  await expect(actInboxV2(8, "read-all", { snapshotToken }, deps)).rejects.toMatchObject({ code: "08006" });
});
test("pagination preserves microsecond order and cannot be reused for another filter/account", async () => {
  const first = await listInboxV2(8, { limit: 1 }, deps);
  expect(first.events[0].id).toBe("dm:50");
  const second = await listInboxV2(8, { limit: 1, cursor: first.nextCursor }, deps);
  expect(second.events[0].id).toBe("event:10");
  await expect(listInboxV2(9, { cursor: first.nextCursor }, deps)).rejects.toMatchObject({ code: "invalid_inbox_token" });
  await expect(listInboxV2(8, { filter: "unread", cursor: first.nextCursor }, deps)).rejects.toMatchObject({ code: "inbox_cursor_filter_changed" });
});
test("counts combine authorized activity and message units; refresh returns latest counts", async () => {
  expect((await listInboxV2(8, {}, deps)).counts).toEqual({ activity: 2, messages: 2, count: 4 });
  snapshot.events[0].status = "read"; snapshot.conversations[0].unread_count = 3;
  expect(await unreadInboxV2(8, deps)).toEqual({ version: 2, account: 8, activity: 1, messages: 3, count: 4 });
});
