/**
 * Real Main/Verse HTTP responses on an isolated current-schema clone. Only
 * requireAuth is doubled (synthetic cookie sessions); data, service and SSE
 * boundaries run normally. See helpers/messagesProofApp.mjs for egress rules.
 * RORA_PROOF_STATE=/absolute/state.json node --experimental-test-module-mocks
 *   --test tests/messagesReadPrivacy.pgproof.mjs
 * RORA_PROOF_EVIDENCE=/absolute/evidence.json records the sanitized results.
 */
import { test, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { rmSync, writeFileSync } from "node:fs";
import { startMessagesProofStack } from "./helpers/messagesProofStack.mjs";
import { mockRequireAuth, proofEnvironment, proofPeople, proofProvenance, startMessagesApp } from "./helpers/messagesProofApp.mjs";
import { loadSharedClient, forgetDevices } from "./helpers/sharedClient.mjs";
import { openMainConversation } from "./helpers/mainConversationHarness.mjs";

const commits = [
  "0dc91c9789c1ae19ef2646efbc5fe5866cf86870", // published Android checkpoint 5
  "a35102c0460cb6b635af0fd5f90d4d44f955f739", // published iOS checkpoint
];
const evidence = { ...proofProvenance(), cases: [], clients: [] };
let stack, app, people, clients, verseModel;
let sequence = 0;
const cases = (name, detail = {}) => evidence.cases.push({ name, ...detail });

before(async () => {
  stack = await startMessagesProofStack({ state: process.env.RORA_PROOF_STATE, database: "msg_read_privacy",
    migrations: ["TRACK_B_2026-10-03_message_commit_order.sql"] });
  await proofEnvironment(stack);
  mockRequireAuth(mock);
  const { default: verseRouter } = await import("../verseArch/verseController.js");
  verseModel = await import("../verseArch/verseModel.js");
  app = await startMessagesApp({ beforeRouters: (server) => server.use("/verses", verseRouter) });
  people = proofPeople(stack, { firstPerson: 9_470_001, firstThread: 9_470_001 });
  clients = await Promise.all(commits.map((commit) => loadSharedClient({ commit })));
  evidence.clients = clients.map((client) => ({ commit: client.commit, files: client.files }));
});

after(async () => {
  forgetDevices();
  app?.close();
  await stack?.stop();
  for (const client of clients || []) rmSync(client.dir, { recursive: true, force: true });
  if (process.env.RORA_PROOF_EVIDENCE) writeFileSync(process.env.RORA_PROOF_EVIDENCE, `${JSON.stringify(evidence, null, 2)}\n`);
});

async function device(userId, client = clients[0]) {
  const d = await client.device(`privacy${++sequence}`, { base: app.base, userId });
  await d.login();
  return d;
}

function privateMembers(rows, selfId, key) {
  assert.ok(rows.length >= 2);
  for (const row of rows) {
    const self = String(row[key]) === String(selfId);
    assert.equal(Object.hasOwn(row, "lastReadAt"), self, `${key}=${row[key]} read position disclosure`);
    assert.equal(Object.hasOwn(row, "last_read_at"), false);
    if (self) assert.ok(row.lastReadAt === null || typeof row.lastReadAt === "string", "requester's position remains available");
  }
}

for (const kind of ["dm", "group"]) {
  test(`Main ${kind}: list, full, older and since responses disclose only the requester position`, async () => {
    const users = [await people.person(`${kind}-owner`), await people.person(`${kind}-peer`)];
    if (kind === "group") users.push(await people.person("group-third"));
    const threadId = await people.thread(kind, users);
    const rows = await stack.query(`INSERT INTO main_messages(thread_id, sender_id, body, created_at)
      VALUES ($1,$2,'one',now()),($1,$2,'two',now()),($1,$2,'three',now())
      RETURNING id::text, created_at::text`, [threadId, users[1]]);
    const caller = await device(users[0]);
    const path = `/rora/main/messages/threads/${threadId}`;
    const rail = (await caller.http.get("/rora/main/messages/threads")).data.threads.find((t) => Number(t.id) === threadId);
    const full = (await caller.http.get(path, { params: { limit: 2 } })).data;
    const older = (await caller.http.get(path, { params: { before: full.pagination.nextBefore, limit: 2 } })).data;
    const since = (await caller.http.get(path, { params: { since: `${rows[0].created_at}|${rows[0].id}`, limit: 1 } })).data;
    for (const thread of [rail, full.thread, older.thread, since.thread]) {
      privateMembers(thread.participants, users[0], "userId");
      assert.ok(thread.participants.every((p) => p.joinedAt));
      if (kind === "group") assert.equal(thread.viewerRole, "owner");
    }
    assert.equal(rail.unreadCount, 3);
    assert.equal(full.pagination.hasMore, true);
    assert.equal(older.messages.length, 1);
    assert.equal(since.messages.length, 1);
    assert.equal(since.pagination.hasMore, true);
    assert.ok(since.pagination.nextSince.endsWith(`|${rows[1].id}`));
    const last = (await caller.http.get(path, { params: { since: since.pagination.nextSince } })).data;
    assert.deepEqual(last.messages.map((row) => String(row.id)), [rows[2].id]);
    const read = (await caller.http.post(`${path}/read`)).data;
    assert.equal(Object.hasOwn(read, "changed"), false, "unsafe read-echo flag must remain absent");
    const readRail = (await caller.http.get("/rora/main/messages/threads")).data.threads.find((t) => Number(t.id) === threadId);
    assert.equal(readRail.unreadCount, 0);
    for (const userId of users) {
      const peer = await device(userId);
      const result = (await peer.http.get(path)).data;
      privateMembers(result.thread.participants, userId, "userId");
    }
    const outsider = await device(await people.person(`${kind}-outsider`));
    assert.equal((await outsider.http.get(path, { validateStatus: () => true })).status, 404);
    cases(`main-${kind}`, { views: ["list", "full", "older", "since", "each-member"], ownReadPreserved: true, unreadBefore: 3, unreadAfter: 0, outsiderStatus: 404 });
  });
}

test("Verse DM: list/detail and all member aliases hide peers, including a null peer mark", async () => {
  const users = [await people.person("verse-owner"), await people.person("verse-peer"), await people.person("verse-third")];
  const subs = users.map((id) => id * 10);
  const threadId = randomUUID();
  for (const [index, userId] of users.entries()) {
    await stack.query("INSERT INTO verse_sub_accounts(id,user_id,versetype,profiledata,acc_settings) VALUES ($1,$2,'tech',$3,'{}')",
      [subs[index], userId, JSON.stringify({ name: `Persona ${index}`, username: `privacy-${userId}` })]);
  }
  await stack.query("INSERT INTO dm_threads(id,verse_type,is_group,title,created_by_subaccount_id) VALUES ($1,'tech',true,'Privacy proof',$2)", [threadId, subs[0]]);
  for (const [index, id] of subs.entries()) await stack.query("INSERT INTO dm_members(thread_id,subaccount_id,last_read_at) VALUES ($1,$2,$3)",
    [threadId, id, index === 2 ? null : `2026-10-01T00:0${index}:00Z`]);
  await stack.query("INSERT INTO dm_messages(thread_id,sender_subaccount_id,content) VALUES ($1,$2,'Verse hello')", [threadId, subs[1]]);
  const caller = await device(users[0]);
  const listed = (await caller.http.get("/verses/dm/threads", { params: { verseType: "tech" } })).data.threads.find((t) => t.id === threadId);
  const detail = (await caller.http.get("/verses/dm/messages", { params: { verseType: "tech", threadId } })).data;
  const direct = await verseModel.getDmThreadById({ threadId, verseType: "tech", selfSubAccId: String(subs[0]) });
  for (const thread of [listed, detail.thread, direct]) {
    privateMembers(thread.members, subs[0], "id");
    assert.equal(thread.unreadCount, 1);
    assert.equal(thread.others.length, 2);
    for (const peer of [thread.other, ...thread.others]) assert.equal(Object.hasOwn(peer, "lastReadAt"), false);
    assert.equal(Number(thread.createdBySubaccountId), subs[0]);
  }
  assert.equal(detail.messages.length, 1);
  // The fresh cache is another API consumer of the same model projection.
  const cache = (await stack.query("SELECT acc_settings FROM verse_sub_accounts WHERE id=$1", [subs[0]]))[0].acc_settings.dm_threads;
  privateMembers(cache[0].members, subs[0], "id");
  const unreadSelf = await verseModel.getDmThreadById({ threadId, verseType: "tech", selfSubAccId: subs[2] });
  privateMembers(unreadSelf.members, subs[2], "id");
  assert.equal(unreadSelf.members.find((m) => Number(m.id) === subs[2]).lastReadAt, null);
  cases("verse-dm", { views: ["list", "detail", "model-string-id", "fresh-cache"], aliases: ["members", "other", "others"], ownReadPreserved: true, unread: 1 });
});

test("Old Verse DM cache: own bootstrap, foreign-member rows, settings write answers and Main bridge never re-expose cached positions", async () => {
  const users = [await people.person("cache-owner"), await people.person("cache-peer")];
  const subs = users.map((id) => id * 10);
  const members = subs.map((id, index) => ({ id, userId: users[index], profiledata: { name: `Cached ${index}` }, lastReadAt: `2026-10-01T00:0${index}:00Z` }));
  const settings = { theme: "dark", dm_threads: [{ id: randomUUID(), members, other: members[1], others: [members[1]], unreadCount: 4 }] };
  for (const [index, userId] of users.entries()) {
    await stack.query("INSERT INTO verse_sub_accounts(id,user_id,versetype,profiledata,acc_settings) VALUES ($1,$2,'tech',$3,$4)",
      [subs[index], userId, JSON.stringify({ name: `Cached ${index}`, username: `cache-${userId}` }), settings]);
  }
  const clean = (row) => {
    assert.doesNotMatch(JSON.stringify(row.acc_settings.dm_threads), /lastReadAt|last_read_at/);
    assert.equal(row.acc_settings.theme, "dark");
    assert.equal(row.acc_settings.dm_threads[0].unreadCount, 4);
    assert.equal(row.acc_settings.dm_threads[0].members.length, 2);
  };
  // These are the same subaccount model paths used by runtime entry, profile /
  // social-operation responses and Main's Verse bridge. No refresh runs first.
  clean(await verseModel.fetchSubAccountUser(users[0], "tech"));
  clean(await verseModel.fetchSubAccountById({ subAccId: subs[1] }));
  for (const row of await verseModel.fetchSubAccountsByIds({ subAccIds: subs, verseType: "tech" })) clean(row);
  for (const row of await verseModel.searchSubAccounts({ verseType: "tech", query: "cache-" })) clean(row);
  const { findSubaccount } = await import("../roraArch/models/verseHubModel.js");
  clean(await findSubaccount(users[0], "tech"));
  // Reads only project; they do not overwrite settings in the database.
  assert.deepEqual((await stack.query("SELECT acc_settings FROM verse_sub_accounts WHERE id=$1", [subs[0]]))[0].acc_settings, settings);
  clean(await verseModel.updateAccSettingsForSubAccId(subs[0], settings));
  clean(await verseModel.updateAccSettingsForUserVerse(users[1], "tech", settings));
  assert.deepEqual((await stack.query("SELECT acc_settings FROM verse_sub_accounts WHERE id=$1", [subs[0]]))[0].acc_settings, settings);
  const { subAccCreation } = await import("../roraArch/models/identityModel.js");
  clean(await subAccCreation({ id: users[0] }, "tech"));

  // Self-Verse identity restore is a separate RPC return path; its older
  // settings must not bypass the same projection when Main returns a rejoin.
  const verseId = users[0];
  await stack.query("INSERT INTO verses(verse_id,owner_user_id,is_predefined,status,visibility,slug,compiled_payload,template_key) VALUES ($1,$2,false,'active','public',$3,'{}','aesthetic_club')",
    [verseId, users[0], `cache-proof-${verseId}`]);
  await stack.query("INSERT INTO verse_sub_accounts(id,user_id,verse_id,versetype,profiledata,acc_settings) VALUES ($1,$2,$3,'aesthetic_club','{}',$4)",
    [subs[0] + 1, users[0], verseId, settings]);
  await stack.query("INSERT INTO verse_memberships(verse_id,user_id,subaccount_id,role,status) VALUES ($1,$2,$3,'owner','active')", [verseId, users[0], subs[0] + 1]);
  const { resolveSelfVerseIdentity, createSelfVerseIdentity } = await import("../verseArch/selfVerse/selfVerseIdentity.js");
  clean(await resolveSelfVerseIdentity(users[0], verseId));
  clean(await createSelfVerseIdentity({ id: users[0] }, { verse_id: verseId, template_key: "aesthetic_club" }, "owner"));
  clean(await verseModel.fetchSubAccountUser(users[0], "aesthetic_club", verseId));
  const caller = await device(users[0]);
  const joined = await caller.http.post("/rora/main/verses/join", { verseId, verseType: "aesthetic_club" });
  assert.equal(joined.status, 200);
  assert.equal(joined.data.alreadyJoined, true);
  clean(joined.data.subaccount);
  cases("old-cache", { views: ["own-bootstrap", "foreign-subaccount", "member-batch", "search", "main-bridge", "settings-write-answers", "predefined-identity-return", "self-verse-identity-return", "http-already-joined"], readOnlyProjection: true, unread: 4 });
});

for (const index of [0, 1]) {
  test(`Published ${index === 0 ? "Android" : "iOS"} client: receive/edit/delete and content-free SSE remain compatible`, async () => {
    const users = [await people.person(`client${index}-viewer`), await people.person(`client${index}-peer`)];
    const threadId = await people.thread("dm", users);
    const viewer = await device(users[0], clients[index]);
    const peer = await device(users[1], clients[index]);
    const frames = [];
    const deliver = viewer.deliver;
    viewer.deliver = (frame) => { if (frame.event === "messages.thread.changed") frames.push(JSON.parse(frame.data)); return deliver(frame); };
    const ui = openMainConversation(viewer, { threadId });
    try {
      await ui.opened;
      await ui.idle();
      const sent = (await peer.http.post("/rora/main/messages/send", { threadId, text: "private proof hello" }, { headers: { "Idempotency-Key": randomUUID() } })).data.payload;
      await ui.waitFor(() => ui.view().some((m) => String(m.id) === String(sent.id)), "incoming message");
      await ui.idle();
      await peer.http.patch(`/rora/main/messages/${sent.id}`, { threadId, body: "private proof edited" });
      await ui.waitFor(() => ui.view().some((m) => m.body === "private proof edited"), "peer edit");
      await ui.idle();
      await peer.http.delete(`/rora/main/messages/${sent.id}`, { data: { threadId } });
      await ui.waitFor(() => ui.view().length === 0, "peer delete");
      await ui.idle();
      assert.ok(frames.length >= 3);
      for (const frame of frames) {
        assert.ok(frame.data == null || Object.keys(frame.data).length === 0, "thread frames remain content-free");
        assert.doesNotMatch(JSON.stringify(frame), /lastReadAt|last_read_at|private proof|senderId|userId/);
      }
      cases(`client-${index === 0 ? "android" : "ios"}`, { commit: commits[index], received: true, edited: true, deleted: true, contentFreeFrames: frames.length });
    } finally { ui.close(); }
  });
}
