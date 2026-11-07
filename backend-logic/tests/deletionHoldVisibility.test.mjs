// Round 2.2.6 S-08 (PS-LEGAL-API-DEL-HOLD): an account in a deletion hold (account_deletion_requests pending|purging)
// is hidden from everyone else: not found in people search, not opened as a profile (no Subaccounts/Verses counts),
// not sent a friend request, and its earlier request cannot be accepted. The person's own view is unchanged, a
// cancelled (restored) request hides nothing, and an unreadable hold fails closed. Synthetic accounts only.
import fs from "node:fs";
import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({ store: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock("../shared/supabaseAdmin.js", () => ({ supabaseAdmin: { from: (...a) => h.store.client.from(...a), rpc: (...a) => h.store.client.rpc(...a) } }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
const { pendingDeletionUserIds, isPendingDeletion } = await import("../roraArch/contracts/pendingDeletionVisibility.js");
const { canViewUserProfile, UNAVAILABLE_VISIBILITY } = await import("../roraArch/contracts/profileVisibility.js");
const identity = await import("../roraArch/services/identityService.js");
const social = await import("../roraArch/services/socialService.js");

const ADULT = "1990-01-01";
const VIEWER = 30, HELD = 71, PURGING = 72, RESTORED = 73, OPEN = 74;
const down = { code: "08006", message: "connection lost" };

function seed(failures = {}) {
  h.store = createMemoryTables({
    rora: [VIEWER, HELD, PURGING, RESTORED, OPEN].map((id) => ({ id, username: `fixture_hold_${id}`, name: `Fixture ${id}`, birth_date: ADULT })),
    account_deletion_requests: [
      { id: 1, user_id: HELD, cleanup_user_id: HELD, status: "pending" },
      { id: 2, user_id: PURGING, cleanup_user_id: PURGING, status: "purging" },
      { id: 3, user_id: RESTORED, cleanup_user_id: RESTORED, status: "cancelled" },
    ],
    rora_main_settings: [], user_profiles: [VIEWER, HELD, PURGING, RESTORED, OPEN].map((id) => ({ user_id: id, profile_picture: null, privacy_settings: {} })), friends: [], user_blocks: [], account_deactivation_requests: [],
    notifications: [{ id: 9, user_id: VIEWER, sender_id: HELD, type: "friend_request", friend_status: "pending" }],
    account_age_signals: [], parent_link_controls: [],
  }, { rpc: { account_content_hidden_v1: async () => false }, failures });
}
beforeEach(() => seed());

function app(handler, method = "get", userId = VIEWER) {
  const a = express();
  a.use(express.json());
  a.use((req, _res, next) => { req.user = { id: userId, username: `fixture_hold_${userId}` }; next(); });
  a[method]("/x", handler);
  return a;
}

describe("the hold read", () => {
  test("pending and purging are held; cancelled and no request are not; an unreadable read throws", async () => {
    expect([...(await pendingDeletionUserIds([HELD, PURGING, RESTORED, OPEN, HELD, "x", -1]))].sort()).toEqual([HELD, PURGING]);
    expect(await isPendingDeletion(OPEN)).toBe(false);
    expect((await pendingDeletionUserIds([])).size).toBe(0);
    seed({ account_deletion_requests: down });
    await expect(isPendingDeletion(HELD)).rejects.toMatchObject({ code: "08006" });
  });
});

describe("profile authority (every profile route asks canViewUserProfile)", () => {
  test("another viewer gets unavailable for a held account, whatever its visibility; the person themself still sees it", async () => {
    expect(await canViewUserProfile(VIEWER, HELD)).toEqual({ allowed: false, visibility: UNAVAILABLE_VISIBILITY });
    expect(await canViewUserProfile(VIEWER, PURGING)).toEqual({ allowed: false, visibility: UNAVAILABLE_VISIBILITY });
    expect(await canViewUserProfile(HELD, HELD)).toEqual({ allowed: true, visibility: "self" });
    expect((await canViewUserProfile(VIEWER, RESTORED)).allowed).toBe(true);
    expect((await canViewUserProfile(VIEWER, OPEN)).allowed).toBe(true);
  });
  test("an unreadable hold denies (strict callers get the error)", async () => {
    seed({ account_deletion_requests: down });
    expect(await canViewUserProfile(VIEWER, OPEN)).toEqual({ allowed: false, visibility: "unknown" });
    await expect(canViewUserProfile(VIEWER, OPEN, {}, { strict: true })).rejects.toMatchObject({ code: "08006" });
  });
});

describe("people search and lookup", () => {
  test("search drops held accounts and keeps open and restored ones; unreadable holds answer an empty list", async () => {
    const ok = await request(app(identity.searchUsers)).get("/x?q=fixture_hold");
    expect(ok.status).toBe(200);
    expect(ok.body.users.map((u) => u.id).sort()).toEqual([VIEWER, RESTORED, OPEN].sort());
    seed({ account_deletion_requests: down });
    const failed = await request(app(identity.searchUsers)).get("/x?q=fixture_hold");
    expect([failed.status, failed.body.users]).toEqual([200, []]);
  });
  test("the held person's own search still finds themself (their own view is unchanged)", async () => {
    const own = await request(app(identity.searchUsers, "get", HELD)).get("/x?q=fixture_hold");
    expect(own.body.users.map((u) => u.id)).toContain(HELD);
  });
  test("/pullUser answers a held account like an unknown one (no counts, no profile)", async () => {
    const held = await request(app(identity.searchUser, "post")).post("/x").send({ identifier: `fixture_hold_${HELD}` });
    expect([held.status, held.body]).toEqual([404, { message: "User Not Found" }]);
    const open = await request(app(identity.searchUser, "post")).post("/x").send({ identifier: `fixture_hold_${OPEN}` });
    expect(open.status).toBe(200);
  });
  test("PS-SEC-API-762: an unreadable hold refuses /pullUser (503, no account fields); the owner's own lookup and a restored account are unchanged", async () => {
    // The iMac's #2152 fixture, now asserting the corrected outcome.
    seed({ account_deletion_requests: down });
    for (const target of [HELD, OPEN]) {
      const res = await request(app(identity.searchUser, "post")).post("/x").send({ identifier: `fixture_hold_${target}` });
      expect([res.status, res.body]).toEqual([503, { message: "Unable to look up this user right now." }]);
    }
    const self = await request(app(identity.searchUser, "post", HELD)).post("/x").send({ identifier: `fixture_hold_${HELD}` });
    expect(self.status).toBe(200); expect(self.body.fUser.id).toBe(HELD);
    seed();
    const restored = await request(app(identity.searchUser, "post")).post("/x").send({ identifier: `fixture_hold_${RESTORED}` });
    expect(restored.status).toBe(200); expect(restored.body.fUser.redacted).toBe(false);
  });
});

describe("friend requests", () => {
  test("a request to a held account answers like an unknown receiver and writes nothing", async () => {
    const before = h.store.tables.notifications.length;
    const res = await request(app(social.notifications, "post")).post("/x")
      .send({ notification: { reciver: `fixture_hold_${HELD}`, type: "friend_request" } });
    expect([res.status, res.body]).toEqual([404, { message: "Receiver not found." }]);
    expect(h.store.tables.notifications.length).toBe(before);
  });
  test("an unreadable hold refuses the request with the existing permission answer", async () => {
    seed({ account_deletion_requests: down });
    const res = await request(app(social.notifications, "post")).post("/x")
      .send({ notification: { reciver: `fixture_hold_${OPEN}`, type: "friend_request" } });
    expect([res.status, res.body.code]).toEqual([403, "block_check_unavailable"]);
  });
  test("a held account's earlier request cannot be accepted; the stored request is kept for a restore", async () => {
    const res = await request(app(social.newFriend, "post")).post("/x").send({ friendU: `fixture_hold_${HELD}` });
    expect([res.status, res.body]).toEqual([404, { message: "Friend not found." }]);
    expect(h.store.tables.friends.length).toBe(0);
    expect(h.store.tables.notifications.find((n) => n.id === 9).friend_status).toBe("pending");
  });
});

test("the consumers are wired (source)", () => {
  const src = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  expect(src("roraArch/contracts/profileVisibility.js")).toMatch(/if \(await isPendingDeletion\(targetUserId\)\) return \{ allowed: false, visibility: UNAVAILABLE_VISIBILITY \}/);
  expect(src("roraArch/services/identityService.js")).toMatch(/!heldIds\.has\(Number\(candidate\.id\)\)/);
  expect(src("roraArch/services/socialService.js").match(/isPendingDeletion\(/g)).toHaveLength(2);
});
