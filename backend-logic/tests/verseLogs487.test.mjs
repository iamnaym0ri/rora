// PS-FUNC-WEB-487 (round 2.2.7, android contract-request #2216): the Verse Logs post-outcome read.
// The REAL GET /verses/:id/admin/audit handler (getVerseOwnerAudit -> requireVerseOwner -> listOwnerAuditEvents), the
// REAL writer (recordVersePostOutcome) and in-memory tables with migration 46's once-only indexes modelled. A removal
// entry is written by the database (migration 46's trigger): here it is seeded as the exact row that trigger writes,
// and tests/versePostOutcomeOnce.pgproof.mjs proves the real trigger writes exactly that row. Proves: owner-only reads (members,
// another Verse's owner and a former owner are refused by the server), one entry per author operation and outcome,
// the keyset cursor across a created_at tie group while new entries arrive, and the honest unavailable state.
// Every fixture in docs/.../server/contracts/verse-post-outcome-log-2026-11-08.3.json `fixtures.owner` is checked
// against the real output; RORA_WRITE_VERSE_LOG_FIXTURES=1 rewrites only that key.
import { readFileSync, writeFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
const w = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/verse-logs-487.env"; process.env.SUPABASE_URL = "http://127.0.0.1:9";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture";
  return { db: null };
});
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => w.db.client.from(...a), rpc: (...a) => w.db.client.rpc(...a) }, query: () => { throw Error("unexpected SQL"); } }));
vi.mock("../shared/logger.js", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
import { createMemoryTables } from "./helpers/memoryTables.mjs";
import { ownerLogOnce, removedEntryRow } from "./helpers/ownerLogOnce.mjs";
import { VERSE_POST_OUTCOME_SUMMARIES, operationRef, recordVersePostOutcome } from "../verseArch/services/versePostOutcomeLog.js";
import { recordOwnerAuditEvent } from "../verseArch/controlPlane/ownerAuditService.js";
import { getVerseOwnerAudit } from "../verseArch/verseService.js";

const CONTRACT = new URL("../../docs/reports/platform-sweep-2026-10/server/contracts/verse-post-outcome-log-2026-11-08.3.json", import.meta.url);
const WRITE = process.env.RORA_WRITE_VERSE_LOG_FIXTURES === "1";
const produced = {};
const FORBIDDEN = /arachnid|photodna|known.?content|hash|sha|match|csam|classifier|score|reason|nudity|vision|caption/i;
const OP_A = "6f1d2c3b-4a59-4e6f-8a7b-9c0d1e2f3a4b", OP_B = "0b9a8c7d-6e5f-4a3b-9c2d-1e0f9a8b7c6d";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-08T12:00:00.000Z"));
  w.db = createMemoryTables({
    verses: [
      { verse_id: 77, owner_user_id: 30, status: "active" },
      { verse_id: 78, owner_user_id: 41, status: "active" },
      // Ownership moved from 30 to 99: 30 is a former owner.
      { verse_id: 79, owner_user_id: 99, status: "active" },
    ],
    verse_owner_audit_events: [],
    rora_posts: [
      { id: 501, verse_id: "77", user_id: 28, verse_subaccount_id: 13, metadata: {} },
      { id: 502, verse_id: "77", user_id: 30, verse_subaccount_id: 12, metadata: { showcase: { title: "w" } } },
    ],
  }, { triggers: { verse_owner_audit_events: ownerLogOnce } });
});

/** What migration 46's trigger does when post `id` becomes removed: insert its row; a repeat is refused by the index. */
async function databaseRemoves(id) {
  const post = w.db.tables.rora_posts.find((p) => p.id === id);
  const { error } = await w.db.client.from("verse_owner_audit_events").insert(removedEntryRow(post));
  return error?.code ?? "inserted";
}

async function audit(userId, verseId, query = {}) {
  const res = { statusCode: 200, locals: {}, status(n) { this.statusCode = n; return this; }, json(b) { this.body = b; return this; }, set() { return this; }, setHeader() {} };
  await getVerseOwnerAudit({ user: userId ? { id: userId } : undefined, params: { id: String(verseId) }, query,
    headers: { "x-request-id": "tr-fixture" }, get() { return undefined; } }, res);
  return res;
}
const keep = (name, req, res) => { produced[name] = { request: req, status: res.statusCode, body: res.body }; };

async function seedOutcomes() {
  await recordVersePostOutcome({ verseId: 77, userId: 30, personaId: 12, outcome: "refused", surface: "showcase_work", operation: OP_A });
  await recordVersePostOutcome({ verseId: 77, userId: 28, personaId: 13, outcome: "failed", surface: "post", operation: OP_B });
  await recordOwnerAuditEvent({ verseId: 77, actorUserId: 30, actionType: "owner.config.patched", summary: "Owner updated settings" });
  expect(await databaseRemoves(501)).toBe("inserted");
}

test("487: the owner reads the post outcomes (generic, no detection detail); kind=post_outcomes lists only them", async () => {
  await seedOutcomes();
  const all = await audit(30, 77);
  expect(all.statusCode).toBe(200);
  expect(all.body.audit.entries.map((e) => e.actionType)).toEqual(["verse.post.removed", "owner.config.patched", "verse.post.failed", "verse.post.refused"]);
  const res = await audit(30, 77, { kind: "post_outcomes", limit: "25" });
  expect(res.statusCode).toBe(200);
  const { entries } = res.body.audit;
  expect(entries.map((e) => [e.actionType, e.targetType, e.targetId, e.actorUserId, e.activity.kind])).toEqual([
    ["verse.post.removed", "post", "501", 28, "authored"],
    ["verse.post.failed", "post", null, 28, "authored"],
    ["verse.post.refused", "showcase_work", null, 30, "authored"]]);
  for (const e of entries) {
    expect(e.summary).toBe(VERSE_POST_OUTCOME_SUMMARIES[e.metadata.outcome]);
    expect(JSON.stringify({ s: e.summary, m: e.metadata })).not.toMatch(FORBIDDEN);
    expect(Object.keys(e.metadata).sort()).toEqual(e.metadata.operation ? ["contract", "operation", "outcome", "surface"] : ["contract", "outcome", "surface"]);
  }
  // The author's own keys never reach the owner: only an opaque reference.
  expect(JSON.stringify(res.body)).not.toContain(OP_A);
  expect(entries[2].metadata.operation).toMatch(/^op_[0-9a-f]{32}$/);
  expect(res.body.audit.nextCursor).toBeNull();
  keep("ownerReadPostOutcomes", "GET /verses/77/admin/audit?kind=post_outcomes&limit=25 (owner, account 30)", res);
});

test("487: a repeated outcome for one operation is one entry; another outcome, another author or an unkeyed attempt is its own", async () => {
  for (let i = 0; i < 3; i += 1) await recordVersePostOutcome({ verseId: 77, userId: 30, personaId: 12, outcome: "refused", surface: "showcase_work", operation: OP_A });
  await recordVersePostOutcome({ verseId: 77, userId: 30, personaId: 12, outcome: "refused", surface: "showcase_work", operation: OP_A.toUpperCase() });
  await recordVersePostOutcome({ verseId: 77, userId: 30, personaId: 12, outcome: "failed", surface: "post", operation: OP_A });
  await recordVersePostOutcome({ verseId: 77, userId: 28, personaId: 13, outcome: "refused", surface: "post", operation: OP_A });
  await recordVersePostOutcome({ verseId: 77, userId: 28, personaId: 13, outcome: "refused", surface: "post" });
  await recordVersePostOutcome({ verseId: 77, userId: 28, personaId: 13, outcome: "refused", surface: "post" });
  expect([await databaseRemoves(502), await databaseRemoves(502)]).toEqual(["inserted", "23505"]);
  const rows = w.db.tables.verse_owner_audit_events;
  expect(rows.map((r) => [r.action_type, r.actor_user_id, r.metadata.operation ? "keyed" : "unkeyed"])).toEqual([
    ["verse.post.refused", 30, "keyed"], ["verse.post.failed", 30, "keyed"], ["verse.post.refused", 28, "keyed"],
    ["verse.post.refused", 28, "unkeyed"], ["verse.post.refused", 28, "unkeyed"], ["verse.post.removed", 30, "unkeyed"]]);
  expect(operationRef(30, OP_A)).not.toBe(operationRef(28, OP_A));
  expect(operationRef(30, "short")).toBeNull();
  const res = await audit(30, 77, { kind: "post_outcomes" });
  expect(res.body.audit.count).toBe(6);
  keep("repeatedOutcomes", "GET /verses/77/admin/audit?kind=post_outcomes (after 3 identical keyed refusals, a case-changed key, a failed attempt of the same operation, another author's same key, 2 unkeyed refusals and 2 removal notes of one post)", res);
});

test("487: only the current owner reads; members, another Verse's owner, a former owner and the signed-out are refused", async () => {
  await seedOutcomes();
  const cases = [
    ["deniedMember", 28, 77, "account 28, a member of Verse 77"],
    ["deniedOtherVerseOwner", 41, 77, "account 41, owner of Verse 78"],
    ["deniedFormerOwner", 30, 79, "account 30, former owner of Verse 79"],
    ["deniedSignedOut", null, 77, "no session account"],
    ["unknownVerse", 30, 4040, "account 30, no such Verse"],
    ["invalidVerse", 30, "abc", "account 30, non-numeric id"],
  ];
  for (const [name, userId, verseId, who] of cases) {
    const res = await audit(userId, verseId, { kind: "post_outcomes" });
    expect(res.statusCode, name).not.toBe(200);
    expect(JSON.stringify(res.body)).not.toContain("verse.post");
    keep(name, `GET /verses/${verseId}/admin/audit?kind=post_outcomes (${who})`, res);
  }
  expect(produced.deniedMember.status).toBe(403);
  expect(produced.deniedMember.body.code).toBe("NOT_VERSE_OWNER");
  expect(produced.deniedOtherVerseOwner.body.code).toBe("NOT_VERSE_OWNER");
  expect(produced.deniedFormerOwner.body.code).toBe("NOT_VERSE_OWNER");
  expect(produced.deniedSignedOut.status).toBe(401);
  expect(produced.unknownVerse.status).toBe(404);
  expect(produced.invalidVerse.status).toBe(400);
  const empty = await audit(41, 78, { kind: "post_outcomes" });
  expect(empty.body.audit).toMatchObject({ available: true, entries: [], count: 0, nextCursor: null });
  keep("emptyList", "GET /verses/78/admin/audit?kind=post_outcomes (owner 41, nothing logged)", empty);
});

test("487: the keyset cursor pages a created_at tie group exactly once, newest first, while a new entry arrives", async () => {
  const at = (s) => `2026-11-08T11:5${s}:00.000Z`;
  const row = (id, created_at, action = "verse.post.refused") => ({ id, verse_id: 77, actor_user_id: 28, actor_subaccount_id: 13, action_type: action,
    target_type: "post", target_id: null, summary: VERSE_POST_OUTCOME_SUMMARIES.refused, before_state: null, after_state: null, impact: null,
    metadata: { contract: "verse-post-outcome-log-2026-11-08.3", outcome: "refused", surface: "post" }, trace_id: null, created_at });
  // 2, 3 and 4 were written in one transaction (one instant); 6 is another kind of entry the filter leaves out.
  w.db.tables.verse_owner_audit_events.push(row(1, at(1)), row(2, at(5)), row(3, at(5)), row(4, at(5)), row(5, at(8)),
    row(6, at(9), "owner.config.patched"));
  const p1 = await audit(30, 77, { kind: "post_outcomes", limit: "2" });
  expect(p1.body.audit.entries.map((e) => e.id)).toEqual(["5", "4"]);
  keep("page1", "GET /verses/77/admin/audit?kind=post_outcomes&limit=2", p1);
  // A new outcome arrives between pages: it is newer, so it never shifts the pages that follow.
  w.db.tables.verse_owner_audit_events.push(row(7, "2026-11-08T12:00:00.000Z"));
  const p2 = await audit(30, 77, { kind: "post_outcomes", limit: "2", cursor: p1.body.audit.nextCursor });
  expect(p2.body.audit.entries.map((e) => e.id)).toEqual(["3", "2"]);
  keep("page2", "GET /verses/77/admin/audit?kind=post_outcomes&limit=2&cursor=<page1.nextCursor>", p2);
  const p3 = await audit(30, 77, { kind: "post_outcomes", limit: "2", cursor: p2.body.audit.nextCursor });
  expect(p3.body.audit.entries.map((e) => e.id)).toEqual(["1"]);
  expect(p3.body.audit.nextCursor).toBeNull();
  keep("page3", "GET /verses/77/admin/audit?kind=post_outcomes&limit=2&cursor=<page2.nextCursor>", p3);
  // Offset paging (legacy) is now stable inside the tie group too.
  const o = await audit(30, 77, { kind: "post_outcomes", limit: "3", offset: "1" });
  expect(o.body.audit.entries.map((e) => e.id)).toEqual(["5", "4", "3"]);
  for (const [name, query] of [["invalidCursor", { cursor: "bm90LWEtY3Vyc29y" }], ["invalidKind", { kind: "matches" }]]) {
    const bad = await audit(30, 77, query);
    expect(bad.statusCode).toBe(400);
    keep(name, `GET /verses/77/admin/audit?${new URLSearchParams(query)}`, bad);
  }
});

test("487: an unreadable log answers available:false (never an empty list); a failed write never throws", async () => {
  w.db = createMemoryTables({ verses: [{ verse_id: 77, owner_user_id: 30, status: "active" }], verse_owner_audit_events: [] },
    { failures: { "verse_owner_audit_events:select": { code: "XX000", message: "fixture read failure" } } });
  const res = await audit(30, 77, { kind: "post_outcomes" });
  expect(res.statusCode).toBe(200);
  expect(res.body.audit).toMatchObject({ available: false, entries: [] });
  keep("unavailable", "GET /verses/77/admin/audit?kind=post_outcomes (log read fails)", res);
  // A failed write (any error other than the once-only duplicate) is logged and answers null; the caller is never thrown at.
  w.db = createMemoryTables({ verse_owner_audit_events: [] }, { failures: { "verse_owner_audit_events:insert": { code: "XX000", message: "fixture write failure" } } });
  expect(await recordVersePostOutcome({ verseId: 77, userId: 30, outcome: "refused", operation: OP_A })).toBeNull();
});

test("the client contract fixtures (owner) are exactly what the handler answered", () => {
  const contract = JSON.parse(readFileSync(CONTRACT, "utf8"));
  if (WRITE) writeFileSync(CONTRACT, `${JSON.stringify({ ...contract, fixtures: { ...contract.fixtures, owner: produced } }, null, 2)}\n`);
  else expect(produced).toEqual(contract.fixtures.owner);
  expect(Object.keys(produced)).toHaveLength(15);
});
