import test from "node:test";
import assert from "node:assert/strict";
import { createInboxApi } from "../inbox/inboxApi.js";

/**
 * Inbox requests against the published v2 routes
 * (backend-logic/roraArch/mainController.js: GET /inbox/v2, GET /inbox/v2/unread-count,
 * POST /inbox/v2/{ack,read,read-all,dismiss}), and the legacy routes a server
 * without v2 (404) still answers.
 *
 * Run: node --test src/main/contracts/inboxApi.test.mjs
 */

function fakeHttp(routes) {
  const calls = [];
  const answer = async (method, url, payload) => {
    calls.push({ method, url, payload });
    const handler = routes[`${method} ${url}`];
    if (!handler) {
      const err = new Error("Not found");
      err.response = { status: 404, data: { error: "Not found" } };
      throw err;
    }
    return { data: await handler(payload) };
  };
  return {
    calls,
    get: (url, options = {}) => answer("GET", url, options.params),
    post: (url, body) => answer("POST", url, body),
  };
}

const v2List = { version: 2, account: 30, events: [{ id: "dm:12", itemKind: "conversation", conversation: { id: "12", kind: "dm" } }],
  counts: { activity: 0, messages: 3, count: 3 }, hasMore: false, nextCursor: null, snapshotToken: "tok.sig" };

test("v2: the list, its cursor and its filter go to /inbox/v2; the answer is checked against the account", async () => {
  const http = fakeHttp({ "GET /rora/main/inbox/v2": () => v2List });
  const api = createInboxApi(http, { account: 30 });
  const page = await api.list({ filter: "unread", cursor: "cur.sig", limit: 50 });
  assert.deepEqual(http.calls[0], { method: "GET", url: "/rora/main/inbox/v2", payload: { filter: "unread", limit: 50, cursor: "cur.sig" } });
  assert.deepEqual([page.stale, page.mode, page.snapshotToken, page.rows.length], [false, "v2", "tok.sig", 1]);
  const other = createInboxApi(http, { account: 28 });
  assert.equal((await other.list({})).stale, true, "an answer for account 30 never reaches account 28");
});

test("v2: counts come from /inbox/v2/unread-count, for this account only", async () => {
  const http = fakeHttp({ "GET /rora/main/inbox/v2/unread-count": () => ({ version: 2, account: 30, activity: 2, messages: 10, count: 12 }) });
  assert.deepEqual(await createInboxApi(http, { account: 30 }).counts(), { stale: false, counts: { activity: 2, messages: 10, count: 12 } });
  assert.deepEqual(await createInboxApi(http, { account: 31 }).counts(), { stale: true, counts: null });
});

test("v2: actions carry the snapshot token and the row ids; Mark all read carries only the token", async () => {
  const ok = () => ({ version: 2, account: 30, updated: true });
  const http = fakeHttp({
    "POST /rora/main/inbox/v2/ack": ok, "POST /rora/main/inbox/v2/read": ok,
    "POST /rora/main/inbox/v2/dismiss": ok, "POST /rora/main/inbox/v2/read-all": ok,
  });
  const api = createInboxApi(http, { account: 30 });
  const rows = [{ id: "dm:12" }, { id: "event:77", eventId: 77 }];
  await api.act("ack", { snapshotToken: "t1", rows: [rows[0]] });
  await api.act("read", { snapshotToken: "t1", rows });
  await api.act("dismiss", { snapshotToken: "t1", rows: [rows[1]] });
  await api.act("read-all", { snapshotToken: "t1", rows });
  assert.deepEqual(http.calls.map(({ url, payload }) => [url, payload]), [
    ["/rora/main/inbox/v2/ack", { snapshotToken: "t1", itemIds: ["dm:12"] }],
    ["/rora/main/inbox/v2/read", { snapshotToken: "t1", itemIds: ["dm:12", "event:77"] }],
    ["/rora/main/inbox/v2/dismiss", { snapshotToken: "t1", itemIds: ["event:77"] }],
    ["/rora/main/inbox/v2/read-all", { snapshotToken: "t1" }],
  ]);
  await assert.rejects(api.act("delete", { snapshotToken: "t1", rows }), /unknown inbox action/);
});

test("v2 errors reach the caller (an expired token is the hook's to renew, never retried here)", async () => {
  const http = fakeHttp({
    "POST /rora/main/inbox/v2/read": () => { const err = new Error("expired"); err.response = { status: 409, data: { code: "inbox_snapshot_expired" } }; throw err; },
  });
  const api = createInboxApi(http, { account: 30 });
  await assert.rejects(api.act("read", { snapshotToken: "old", rows: [{ id: "dm:12" }] }), (err) => err.response.status === 409);
  assert.equal(http.calls.length, 1);
  assert.equal(api.mode, "v2", "only a missing route switches to legacy");
});

test("a server without v2 (404): the legacy routes, from the top, with their event-only meanings", async () => {
  const legacyEvents = { events: [{ id: 9, event_type: "post_liked", status: "unread" }], hasMore: true, nextCursor: "2026-10-05T10:00:00.000Z" };
  const http = fakeHttp({
    "GET /rora/main/inbox": () => legacyEvents,
    "GET /rora/main/inbox/unread-count": () => ({ count: 4 }),
    "POST /rora/main/inbox/read": () => ({ ok: true }),
    "POST /rora/main/inbox/read-all": () => ({ ok: true }),
    "POST /rora/main/inbox/dismiss": () => ({ ok: true }),
    "POST /rora/main/inbox/dismiss-batch": () => ({ ok: true }),
  });
  const api = createInboxApi(http, { account: 30 });
  const page = await api.list({ filter: "all", cursor: "v2cursor.sig", limit: 50 });
  assert.equal(api.mode, "legacy");
  assert.deepEqual(http.calls.map((call) => [call.url, call.payload]), [
    ["/rora/main/inbox/v2", { filter: "all", limit: 50, cursor: "v2cursor.sig" }],
    ["/rora/main/inbox", { filter: "all", limit: 50 }],
  ], "a v2 cursor is not handed to the legacy route");
  assert.deepEqual(page.rows.map((row) => row.id), ["event:9"]);
  // Later legacy pages keep their own cursor.
  await api.list({ filter: "all", cursor: page.nextCursor, limit: 50 });
  assert.deepEqual(http.calls.at(-1), { method: "GET", url: "/rora/main/inbox", payload: { filter: "all", limit: 50, cursor: "2026-10-05T10:00:00.000Z" } });
  assert.deepEqual(await api.counts(), { stale: false, counts: { activity: 4, messages: 0, count: 4 } });

  http.calls.length = 0;
  await api.act("ack", { rows: [{ id: "event:9", eventId: 9 }] });
  await api.act("dismiss", { rows: [{ id: "event:9", eventId: 9 }] });
  await api.act("dismiss", { rows: [{ id: "event:9", eventId: 9 }, { id: "event:10" }] });
  await api.act("read-all", { rows: [] });
  assert.deepEqual(http.calls.map(({ url, payload }) => [url, payload]), [
    ["/rora/main/inbox/read", { eventId: 9 }],
    ["/rora/main/inbox/dismiss", { eventId: 9 }],
    ["/rora/main/inbox/dismiss-batch", { eventIds: [9, 10] }],
    ["/rora/main/inbox/read-all", undefined],
  ]);
});

test("an answer is never accepted without an account to check it against", async () => {
  const http = fakeHttp({ "GET /rora/main/inbox/v2": () => v2List });
  const api = createInboxApi(http, { account: null });
  const page = await api.list({});
  assert.equal(page.stale, true, "an answer is never shown without an account to check it against");
});
