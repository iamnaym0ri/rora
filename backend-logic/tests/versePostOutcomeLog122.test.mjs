// PS-FUNC-API-122 (round 2.2.7): Verse Logs entries for posts that were not published or were taken down, and
// PS-FUNC-API-120: a non-numeric feed-event post id answers 400 before any database work.
// Real modules; the database is an in-memory stand-in with migration 46's once-only indexes modelled (the real indexes
// and the removal trigger: tests/versePostOutcomeOnce.pgproof.mjs on PostgreSQL 17).
import { beforeEach, expect, test, vi } from "vitest";
const w = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/verse-log-122.env"; process.env.SUPABASE_URL = "http://127.0.0.1:9";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "fixture";
  return { db: null, inserts: [] };
});
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => w.db.client.from(...a), rpc: (...a) => w.db.client.rpc(...a) }, query: () => { throw Error("unexpected SQL"); } }));
vi.mock("../shared/logger.js", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
import { createMemoryTables } from "./helpers/memoryTables.mjs";
import { ownerLogOnce } from "./helpers/ownerLogOnce.mjs";
import { logger } from "../shared/logger.js";
import { VERSE_POST_OUTCOME_ACTIONS, VERSE_POST_OUTCOME_CONTRACT, VERSE_POST_OUTCOME_SUMMARIES,
  recordVersePostOutcome } from "../verseArch/services/versePostOutcomeLog.js";
import { listOwnerAuditEvents } from "../verseArch/controlPlane/ownerAuditService.js";
import { logFeedEvent } from "../verseArch/verseService.js";

const FORBIDDEN = /arachnid|photodna|known.?content|hash|sha|match|csam|classifier|score|reason|nudity|vision/i;

beforeEach(() => {
  w.db = createMemoryTables({
    verse_owner_audit_events: [],
    rora_posts: [
      { id: 501, verse_id: "77", user_id: 30, verse_subaccount_id: 12, metadata: { showcase: { title: "w" } } },
      { id: 502, verse_id: "77", user_id: 28, verse_subaccount_id: 13, metadata: {} },
      { id: 503, verse_id: "aesthetics", user_id: 28, verse_subaccount_id: 13, metadata: {} },
    ],
  }, { triggers: { verse_owner_audit_events: ownerLogOnce } });
  logger.error.mockClear();
});

test("122: each outcome class records one owner-log row with the generic wording, the author as actor and no detection detail", async () => {
  for (const outcome of ["refused", "removed", "failed"]) {
    const row = await recordVersePostOutcome({ verseId: 77, userId: 30, personaId: 12, postId: outcome === "removed" ? 501 : null, outcome, surface: "showcase_work", traceId: "t-1" });
    expect(row).toMatchObject({ verse_id: 77, actor_user_id: 30, actor_subaccount_id: 12, action_type: VERSE_POST_OUTCOME_ACTIONS[outcome],
      target_type: "showcase_work", summary: VERSE_POST_OUTCOME_SUMMARIES[outcome], metadata: { contract: VERSE_POST_OUTCOME_CONTRACT, outcome, surface: "showcase_work" } });
    expect(JSON.stringify({ summary: row.summary, metadata: row.metadata })).not.toMatch(FORBIDDEN);
  }
  const listed = await listOwnerAuditEvents({ verseId: 77 });
  expect(listed.available).toBe(true);
  expect(listed.entries.map((e) => [e.actionType, e.activity.kind, e.activity.actor.kind])).toEqual(expect.arrayContaining([
    ["verse.post.refused", "authored", "person"], ["verse.post.removed", "authored", "person"], ["verse.post.failed", "authored", "person"]]));
});

test("122: unknown outcomes, missing or non-numeric Verse ids are skipped; an unknown surface reads as a post", async () => {
  expect(await recordVersePostOutcome({ verseId: 77, outcome: "matched" })).toBeNull();
  expect(await recordVersePostOutcome({ verseId: null, outcome: "refused" })).toBeNull();
  expect(await recordVersePostOutcome({ verseId: "aesthetics", outcome: "refused" })).toBeNull();
  const row = await recordVersePostOutcome({ verseId: "77", outcome: "refused", surface: "anything" });
  expect(row.target_type).toBe("post");
  expect(w.db.tables.verse_owner_audit_events).toHaveLength(1);
});

test("767: a duplicate the once-only index refuses (23505) is the existing entry: null, one row, nothing logged as an error", async () => {
  const entry = { verseId: 77, userId: 30, personaId: 12, outcome: "refused", surface: "showcase_work", operation: "6f1d2c3b-4a59-4e6f-8a7b-9c0d1e2f3a4b" };
  expect((await recordVersePostOutcome(entry)).action_type).toBe("verse.post.refused");
  expect(await recordVersePostOutcome(entry)).toBeNull();
  expect(await recordVersePostOutcome({ ...entry, outcome: "failed" })).not.toBeNull();
  expect(w.db.tables.verse_owner_audit_events.map((r) => r.action_type)).toEqual(["verse.post.refused", "verse.post.failed"]);
  expect(logger.error).not.toHaveBeenCalled();
});

test("122: a failing owner-log write never throws into the caller", async () => {
  const record = async () => { throw new Error("log down"); };
  expect(await recordVersePostOutcome({ verseId: 77, outcome: "refused" }, { record })).toBeNull();
});

test("120: a local:<uuid> placeholder post id answers 400 Invalid postId before any database work; a numeric id passes the check", async () => {
  const call = async (postId) => {
    const res = { statusCode: 200, status(n) { this.statusCode = n; return this; }, json(b) { this.body = b; return this; }, set() { return this; } };
    await logFeedEvent({ headers: {}, user: { id: 30 }, body: { postId, eventType: "view", verseType: "aesthetics" }, verseCtx: { userId: 30, verseType: "aesthetics", verseId: 1 }, get() {} }, res);
    return res;
  };
  for (const bad of ["local:356a9f17-7982-47b5-8f01-6b271f1caf6b", "0", "-4", "12abc"]) {
    const r = await call(bad);
    expect([r.statusCode, r.body?.error], bad).toEqual([400, "Invalid postId"]);
  }
  // A numeric id passes the new check and reaches the next step (the persona lookup), which the fixture has none of.
  const ok = await call("123");
  expect(ok.statusCode).not.toBe(400);
});
