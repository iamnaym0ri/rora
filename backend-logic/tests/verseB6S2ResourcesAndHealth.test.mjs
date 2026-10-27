/**
 * VERSE-B6S2 revision 2 turn 3 — CP-05 and CP-06 server halves.
 *
 *   PENDING-MINE (LG-ALL-res-04, L-9) the library's first page carries the
 *                caller's OWN uploads still being checked, with the owner's
 *                admission view; nobody else ever receives them.
 *   PAGING       (LG-ALL-res-01) the cursor walks every library row exactly once,
 *                search narrows it, and managed images never appear.
 *   SCOPES       (LG-ALL-res-08/10) attach, detach and create name the shelves
 *                they changed.
 *   N/A          (L-11, LG-ALL-HOME-01, LG-ALL-INS-01) rooms, pins and channel
 *                requests are `not_applicable` in Reader and Showcase.
 *   PUBLISH      (LG-ALL-DIAG-01) a Reader first publication through
 *                /aesthetic/posts/create is observed as "Publishing work".
 *   HEALTH       (LG-ALL-DIAG-02, O14) the Health summary never reads as fine
 *                while monitoring is stale.
 *   TERM-04      the legacy settings page's "No subaccount found for verseType".
 *
 * Isolated: real services over in-memory tables; doubles named per case.
 * Fixtures: UPDATE_CONTRACT_FIXTURES=1 refreshes shared/contracts/verseCommandPanel/v1/fixtures.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6s2-turn3.env";
  process.env.SUPABASE_URL = "https://storage.b6s2-turn3.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6s2-turn3-not-a-real-key";
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rora.test";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "b6s2-turn3-fixture";
  delete process.env.RORA_MEDIA_ADMISSION_MODE;
  return { memory: null, uuid: 0, emitted: [], instance: null };
});

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");

vi.mock("../shared/db.js", () => ({
  supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));
vi.mock("../middlewares/requireAuth.js", () => ({
  default: (req, res, next) => {
    const id = Number(req.get("x-test-user"));
    if (!id) return res.status(401).json({ code: "UNAUTHENTICATED" });
    req.user = { id };
    return next();
  },
}));
vi.mock("../mediaArch/mediaInvalidation.js", async (importOriginal) => ({
  ...(await importOriginal()),
  runMediaRemovalTask: vi.fn(async () => ({ completed: true })),
}));
vi.mock("../verseArch/services/recipeInstanceService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getActiveRecipeInstanceForVerse: vi.fn(async () => mocks.instance),
}));
vi.mock("../verseArch/operationalTelemetry/operationalTelemetryService.js", async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    operationalTelemetryService: { ...original.operationalTelemetryService, emit: vi.fn(async (event) => { mocks.emitted.push(event); return { ok: true }; }), refreshCurrentMetrics: vi.fn(async () => ({ ok: true })) },
  };
});

const service = await import("../verseArch/resources/verseResourceService.js");
const { default: resourceRoutes } = await import("../verseArch/resources/verseResourceRoutes.js");
const { readCanonicalMetricSnapshots } = await import("../verseArch/operationalTelemetry/operationalMetricSources.js");
const { isRecipeRuntimePath } = await import("../verseArch/operationalTelemetry/operationalTelemetryVocabulary.js");
const { observeCompletedVerseRequest } = await import("../verseArch/operationalTelemetry/operationalTelemetryObserver.js");
const { summarizeHealth, buildOperationalHealthDiagnostics } = await import("../verseArch/operationalTelemetry/operationalHealthDiagnostics.js");
const { readHealthCoverage } = await import("../verseArch/platformHeartbeat/platformHeartbeatReader.js");
const verseModel = await import("../verseArch/verseModel.js");
const verseService = await import("../verseArch/verseService.js");

const app = express();
app.use(express.json());
app.use("/verses", resourceRoutes);
app.get("/verses/settings", (await import("../middlewares/requireAuth.js")).default, verseService.getVerseSettings);

const VERSE = 91, OWNER = 7, MOD = 8, MEMBER = 9;
const FIXED = "2026-10-26T12:00:00.000Z";
const here = path.dirname(fileURLToPath(import.meta.url));
const fixtureDir = path.join(here, "..", "..", "shared", "contracts", "verseCommandPanel", "v1", "fixtures");
function checkFixture(name, value) {
  const text = `${JSON.stringify(JSON.parse(JSON.stringify(value, (k, v) => (k === "traceId" ? "<trace id>" : v))), null, 2)}\n`;
  const file = path.join(fixtureDir, `${name}.json`);
  if (process.env.UPDATE_CONTRACT_FIXTURES === "1") fs.writeFileSync(file, text);
  expect(fs.readFileSync(file, "utf8")).toBe(text);
}
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
function row(n, fields = {}) {
  return {
    id: uuid(n), verse_id: VERSE, recipe_instance_id: null, resource_type: "text", title: `Note ${n}`, description: null, url: null,
    storage_bucket: null, storage_object_key: null, storage_public_url: null, storage_access_mode: "public", mime_type: null,
    size_bytes: null, original_filename: null, checksum: null, created_by_user_id: OWNER, created_by_subaccount_id: 9701,
    visibility: "members", status: "active", moderation_status: "clean", metadata: { body: "b" },
    created_at: `2026-10-${String(10 + n).padStart(2, "0")}T09:00:00.000Z`, updated_at: "2026-10-20T09:00:00.000Z", archived_at: null, deleted_at: null, ...fields,
  };
}
const held = (n, user, fields = {}) => row(n, { resource_type: "pdf", title: `Held ${n}`, mime_type: "application/pdf", created_by_user_id: user,
  storage_bucket: "rora-resource-private", storage_object_key: `verse/91/resources/h${n}.pdf`, storage_access_mode: "private",
  moderation_status: "removed", metadata: { mediaAdmission: { state: "pending", since: "2026-10-25T09:00:00.000Z" } }, ...fields });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(FIXED), toFake: ["Date"] });
  mocks.uuid = 100; mocks.emitted = [];
  mocks.instance = { id: "instance-reader", status: "active", recipe_key: "reader", archetype_key: "editorial_journal" };
  mocks.memory = createMemoryTables({
    verses: [{ verse_id: VERSE, slug: "harbour-notes", template_key: "aesthetic_club", is_predefined: false, owner_user_id: OWNER,
      visibility: "public", status: "active", compiled_payload: {}, governance: null }],
    verse_memberships: [
      { id: 1, verse_id: VERSE, user_id: OWNER, role: "owner", subaccount_id: 9701, status: "active", metadata: {} },
      { id: 2, verse_id: VERSE, user_id: MOD, role: "mod", subaccount_id: 9702, status: "active", metadata: {} },
      { id: 3, verse_id: VERSE, user_id: MEMBER, role: "member", subaccount_id: 9703, status: "active", metadata: {} },
    ],
    verse_resources: [
      row(1, { title: "Visitor guide" }), row(2), row(3, { title: "House rules", description: "the guide to the house" }), row(4), row(5),
      row(6, { resource_type: "image", title: "Showcase work image", metadata: { authority: "gallery_showcase.work" },
        storage_bucket: "b", storage_object_key: "k6", storage_access_mode: "private" }),
      row(7, { resource_type: "image", title: "Verse hero image", metadata: { authority: "verse_creation_visual", visualSlot: "hero" },
        storage_bucket: "b", storage_object_key: "k7" }),
      held(8, OWNER), held(9, MOD),
    ],
    media_admissions: [
      { id: 1, subject_type: "verse_resource", subject_id: uuid(8), state: "awaiting_review", hold_reason: "unsupported_media_class",
        admitted_at: "2026-10-25T09:00:00.000Z", human_decision: null },
    ],
    verse_resource_links: [],
    verse_chat_rooms: [{ id: 1, verse_id: VERSE, status: "active" }],
    verse_chat_channels: [],
    verse_channel_pins: [{ id: 1, verse_id: VERSE, channel_id: 5 }],
    verse_channel_access_requests: [],
    verse_moderation_reports: [],
    rora_posts: [{ id: 501, verse_id: String(VERSE), metadata: { reader: { kind: "work", title: "W" } }, like_count: 2, created_at: "2026-10-20T00:00:00Z" }],
  }, {
    rpc: { lifecycle_hidden_subjects: () => [] },
    triggers: { verse_resources: (r) => { r.id = uuid(++mocks.uuid); r.created_at = FIXED; r.updated_at = FIXED; } },
  });
  service.__deps.resolveRecipeInstance = async () => null;
  service.__deps.recordAudit = async () => ({ ok: true });
  service.__deps.observeContentChange = () => {};
});
afterEach(() => { vi.useRealTimers(); });

const as = (user) => ({ "x-test-user": String(user) });

describe("PENDING-MINE: the caller's own uploads that are being checked", () => {
  test("the uploader's first page carries them, with the admission view; the list itself doesn't", async () => {
    const res = await request(app).get(`/verses/${VERSE}/resources`).set(as(OWNER));
    expect(res.status).toBe(200);
    expect(res.body.resources.map((r) => r.id)).not.toContain(uuid(8));
    expect(res.body.pendingMine).toEqual([expect.objectContaining({ id: uuid(8), moderationStatus: "pending",
      _moderation: { admission: { state: "awaiting_review", since: "2026-10-25T09:00:00.000Z", reasonCode: "unsupported_media_class" }, review: { stage: "human" } },
      admission: { state: "queued" } })]);
    checkFixture("resources.list.pending-mine", { contract: "C6-S2-RES-PENDING", case: "The owner's library: their own PDF waits for a person; a moderator's held upload is not theirs to see.", resultState: "confirmed", status: res.status, body: { pendingMine: res.body.pendingMine } });
  });

  test("another manager never receives someone else's held upload", async () => {
    const res = await request(app).get(`/verses/${VERSE}/resources`).set(as(OWNER));
    expect(res.body.pendingMine.map((r) => r.id)).not.toContain(uuid(9));
    const mod = await request(app).get(`/verses/${VERSE}/resources`).set(as(MOD));
    expect(mod.body.pendingMine.map((r) => r.id)).toEqual([uuid(9)]);
    expect(mod.body.pendingMine[0]._moderation).toBeUndefined();
    // SR-PENDINGMINE-ADMISSION-01: no admission record → its check hasn't started (not "unreadable").
    expect(mod.body.pendingMine[0].admission).toEqual({ state: "not_queued" });
  });
  test("SR-PENDINGMINE-ADMISSION-01: withdrawn by the Verse while held reads withdrawn", async () => {
    mocks.memory.tables.verse_resources.find((r) => r.id === uuid(9)).metadata = { mediaAdmission: { state: "withdrawn_by_verse", since: "2026-10-25T09:00:00.000Z" } };
    const mod = await request(app).get(`/verses/${VERSE}/resources`).set(as(MOD));
    expect(mod.body.pendingMine[0].admission).toEqual({ state: "withdrawn" });
  });

  test("a member with no uploads gets an empty list; later pages carry no pendingMine", async () => {
    const first = await request(app).get(`/verses/${VERSE}/resources?limit=2`).set(as(MEMBER));
    expect(first.body.pendingMine).toEqual([]);
    const next = await request(app).get(`/verses/${VERSE}/resources?limit=2&cursor=${encodeURIComponent(first.body.nextCursor)}`).set(as(MEMBER));
    expect(next.status).toBe(200);
    expect(next.body.pendingMine).toBeUndefined();
    expect(next.body.pendingMineState).toBeUndefined();
    expect(first.body.pendingMineState).toBe("ok");
  });

  // iMac SR-C00-04: the shelf read succeeds; only the held-upload read fails.
  const faultNthSelect = (table, n, error) => {
    let calls = 0;
    mocks.memory = createMemoryTables(mocks.memory.tables, {
      rpc: { lifecycle_hidden_subjects: () => [] },
      failures: { get [`${table}:select`]() { calls += 1; return calls === n ? error : undefined; } },
    });
  };
  test("SR-C00-04: a failed held-upload read → 200 with the shelf, pendingMine null and pendingMineState unavailable (not [])", async () => {
    faultNthSelect("verse_resources", 2, { code: "57014", message: "canceling statement due to statement timeout" });
    const res = await request(app).get(`/verses/${VERSE}/resources`).set(as(OWNER));
    expect(res.status).toBe(200);
    expect(res.body.resources.length).toBeGreaterThan(0); // the shelf read (the first) succeeded
    expect(res.body).toMatchObject({ pendingMine: null, pendingMineState: "unavailable" });
    checkFixture("resources.list.pending-unavailable", { contract: "C6-S2-RES-PENDING", case: "The shelf loads; the uploader's own held uploads couldn't be read: unavailable, never an empty list.", resultState: "partial", status: res.status, body: { pendingMine: res.body.pendingMine, pendingMineState: res.body.pendingMineState } });
    const ok = await request(app).get(`/verses/${VERSE}/resources`).set(as(MEMBER));
    expect(ok.body).toMatchObject({ pendingMine: [], pendingMineState: "ok" });
  });
  test("SR-C00-04: the uploads read but their review state didn't → partial, items without _moderation; nobody else's row", async () => {
    faultNthSelect("media_admissions", 1, { code: "57014", message: "timeout" });
    const res = await request(app).get(`/verses/${VERSE}/resources`).set(as(OWNER));
    expect(res.body.pendingMineState).toBe("partial");
    expect(res.body.pendingMine.map((r) => r.id)).toEqual([uuid(8)]);
    expect(res.body.pendingMine[0]._moderation).toBeUndefined();
    expect(res.body.pendingMine[0].admission).toBeUndefined(); // unreadable: no state is claimed
  });
});

describe("PAGING and search", () => {
  test("limit 2 walks all five library rows once; managed images never appear", async () => {
    const seen = [];
    let cursor = null;
    for (let i = 0; i < 6; i += 1) {
      const res = await request(app).get(`/verses/${VERSE}/resources?limit=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`).set(as(OWNER));
      expect(res.status).toBe(200);
      seen.push(...res.body.resources.map((r) => r.id));
      cursor = res.body.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toEqual([uuid(5), uuid(4), uuid(3), uuid(2), uuid(1)]);
  });

  test("search matches title or description, and the cursor stays bound to the search", async () => {
    const res = await request(app).get(`/verses/${VERSE}/resources?q=guide&limit=1`).set(as(OWNER));
    expect(res.body.resources.map((r) => r.id)).toEqual([uuid(3)]);
    const next = await request(app).get(`/verses/${VERSE}/resources?q=guide&limit=1&cursor=${encodeURIComponent(res.body.nextCursor)}`).set(as(OWNER));
    expect(next.body.resources.map((r) => r.id)).toEqual([uuid(1)]);
    const other = await request(app).get(`/verses/${VERSE}/resources?q=rules&limit=1&cursor=${encodeURIComponent(res.body.nextCursor)}`).set(as(OWNER));
    expect(other.status).toBe(422);
    checkFixture("resources.list.search-page", { contract: "C6-S2-RES-PAGING", case: "Search 'guide', one per page: the first page and its cursor; the cursor is refused with another search.", resultState: "confirmed", status: res.status,
      body: { ids: res.body.resources.map((r) => r.id), hasNext: Boolean(res.body.nextCursor), meta: res.body.meta }, otherSearchWithThisCursor: { status: other.status, code: other.body.code } });
  });
});

describe("SCOPES: writes name the shelves they changed", () => {
  test("attach, then detach, of the Verse library", async () => {
    const attached = await request(app).post(`/verses/${VERSE}/resources/${uuid(1)}/links`).set(as(OWNER)).send({ scope_type: "verse" });
    expect(attached.body.changedScopes).toEqual([{ scopeType: "verse", scopeId: null }]);
    const detached = await request(app).delete(`/verses/${VERSE}/resources/${uuid(1)}/links/${attached.body.link.id}`).set(as(OWNER));
    expect(detached.body.changedScopes).toEqual([{ scopeType: "verse", scopeId: null }]);
  });

  test("create with a placement names it; without one, none", async () => {
    const placed = await request(app).post(`/verses/${VERSE}/resources`).set(as(OWNER)).send({ resource_type: "text", title: "Welcome", metadata: { body: "hi" }, scope_type: "verse" });
    expect(placed.body.changedScopes).toEqual([{ scopeType: "verse", scopeId: null }]);
    const plain = await request(app).post(`/verses/${VERSE}/resources`).set(as(OWNER)).send({ resource_type: "text", title: "Note", metadata: { body: "hi" } });
    expect(plain.body.changedScopes).toEqual([]);
  });
});

describe("N/A: recipe-applicable platform metrics", () => {
  const byKey = (metrics) => Object.fromEntries(metrics.map((m) => [m.metricKey, m.envelope]));

  test.each([["reader"], ["showcase_wall"]])("%s: rooms, pins and channel requests are not_applicable; posts are counted as works (turn 29)", async (recipeKey) => {
    const metrics = byKey(await readCanonicalMetricSnapshots({ verseId: VERSE, recipeKey, recipeInstanceId: "i" }));
    for (const key of ["platform.rooms.active", "platform.pins.total", "platform.access_requests.total", "platform.access_requests.pending"]) {
      expect(metrics[key]).toEqual({ state: "not_applicable", reason: "recipe_declares_no_such_entity" });
    }
    // Turn 29 (LG-ALL-INS-01): every post here is a work; `entity.works.count` is the count.
    expect(metrics["platform.posts.total"]).toEqual({ state: "not_applicable", reason: "recipe_declares_no_such_entity" });
    expect(metrics["platform.posts.likes"]).toEqual({ state: "ok", value: 2 });
    expect(metrics["platform.members.active"]).toEqual({ state: "ok", value: 3 });
  });

  test("channel_hub keeps its rooms and pins", async () => {
    const metrics = byKey(await readCanonicalMetricSnapshots({ verseId: VERSE, recipeKey: "channel_hub", recipeInstanceId: "i" }));
    expect(metrics["platform.rooms.active"]).toEqual({ state: "ok", value: 1 });
    expect(metrics["platform.pins.total"]).toEqual({ state: "ok", value: 1 });
  });
});

describe("PUBLISH: a Reader first publication counts as Publishing work", () => {
  test("the create route is a Reader and Showcase runtime path", () => {
    expect(isRecipeRuntimePath("reader", "/verses/aesthetic/posts/create")).toBe(true);
    expect(isRecipeRuntimePath("showcase_wall", "/verses/aesthetic/posts/create")).toBe(true);
  });

  test("the observer records a publication-writes success for it", async () => {
    const req = { method: "POST", originalUrl: "/verses/aesthetic/posts/create", user: { id: OWNER }, body: { verseId: VERSE }, params: {}, query: {}, headers: {} };
    const result = await observeCompletedVerseRequest({ req, statusCode: 201, durationMs: 40 });
    expect(result).toEqual({ observed: true });
    expect(mocks.emitted).toEqual(expect.arrayContaining([
      expect.objectContaining({ eventName: "health.write", targetKey: "publication-writes", outcome: "succeeded", recipeKey: "reader" }),
    ]));
  });
});

describe("HEALTH: the summary never reads as fine while monitoring is stale", () => {
  const now = new Date(FIXED);
  const fresh = [{ freshness: "fresh", observedAt: "2026-10-26T11:58:00.000Z" }];
  test("stale monitoring → unknown, whatever the rules say", () => {
    const summary = summarizeHealth({ lastCheckInAt: "2026-10-25T12:00:00.000Z", coverageAttestation: "attested", probeSignals: [{ freshness: "stale", observedAt: "2026-09-26T11:00:00.000Z" }], claimStatus: "nothing_unusual", now });
    expect(summary.verdict.state).toBe("unknown");
    expect(summary.monitoring).toMatchObject({ state: "stale", staleForSeconds: 86400 });
    expect(summary.checks.state).toBe("stale");
    checkFixture("health.summary.stale", { contract: "C6-S2-HEALTH", case: "Monitoring last checked in 24 h ago and the checks are a month old: the verdict is unknown, not fine.", resultState: "confirmed", status: 200, body: { summary } });
  });
  test("current monitoring and nothing unusual → fine; a standing rule → attention", () => {
    const fine = summarizeHealth({ lastCheckInAt: "2026-10-26T11:57:00.000Z", coverageAttestation: "attested", probeSignals: fresh, claimStatus: "nothing_unusual", now });
    expect(fine.verdict.state).toBe("fine");
    expect(fine.monitoring.state).toBe("current");
    checkFixture("health.summary.fine", { contract: "C6-S2-HEALTH", case: "Monitoring current, checks fresh, no rule standing.", resultState: "confirmed", status: 200, body: { summary: fine } });
    expect(summarizeHealth({ lastCheckInAt: "2026-10-26T11:57:00.000Z", probeSignals: fresh, claimStatus: "claims", now }).verdict.state).toBe("attention");
  });
  test("never checked in, or unattested → unknown", () => {
    expect(summarizeHealth({ lastCheckInAt: null, coverageAttestation: "unattested", claimStatus: "nothing_unusual", now }).monitoring.state).toBe("unknown");
    expect(summarizeHealth({ lastCheckInAt: null, claimStatus: "nothing_unusual", now }).verdict.state).toBe("unknown");
  });
  // iMac SR-C00-03, through the REAL coverage reader and health builder (only
  // the heartbeat store is a double).
  const outageAt = new Date("2026-10-26T12:00:00.000Z");
  const healthFor = async (read) => {
    const coverage = await readHealthCoverage({
      selectedWindow: { key: "24h", from: "2026-10-25T12:00:00.000Z", to: outageAt.toISOString() },
      retainedWindow: { key: "retained_history", from: "2026-10-01T00:00:00.000Z", to: outageAt.toISOString() },
      now: outageAt,
      model: { readCoverageWindow: async () => read },
    });
    return { coverage, health: buildOperationalHealthDiagnostics({ rollups: [], vocabulary: { healthSignals: [] }, window: "24h", now: outageAt, coverage }) };
  };
  test("SR-C00-03: a 25-hour outage → stale with the known last check-in, never 'hasn't checked yet'", async () => {
    const { coverage, health } = await healthFor({ ok: true, slots: ["2026-10-25T11:00:00.000Z"], writersInWindow: 1, earliestRetainedAt: "2026-10-01T00:00:00.000Z", readCoversFrom: null, truncated: false });
    expect(coverage.selected.lastTickAt).toBeNull(); // the 24-hour window really is empty
    expect(health.coverage?.lastCheckInAt ?? health.summary.monitoring.lastCheckInAt).toBe("2026-10-25T11:00:00.000Z");
    expect(health.summary.monitoring).toMatchObject({ state: "stale", reason: "no_recent_check_in", lastCheckInAt: "2026-10-25T11:00:00.000Z", staleForSeconds: 90000, lastCheckInBefore: null });
    expect(health.summary.monitoring.text).not.toMatch(/hasn't checked/);
    expect(health.summary.verdict.state).toBe("unknown");
    checkFixture("health.summary.outage", { contract: "C6-S2-HEALTH", case: "Real reader + builder: the last check-in was 25 h ago, so the 24-hour window is empty; monitoring is stale with that time, the verdict unknown.", resultState: "confirmed", status: 200, body: { summary: health.summary } });
  });
  test("SR-C00-03: history older than the read → stale (lastCheckInBefore); no history → never; a failed read → unknown; a fresh tick → current", async () => {
    const older = (await healthFor({ ok: true, slots: [], writersInWindow: 0, earliestRetainedAt: "2026-08-01T00:00:00.000Z", readCoversFrom: null, truncated: false })).health.summary.monitoring;
    expect(older).toMatchObject({ state: "stale", reason: "no_recent_check_in", lastCheckInAt: null, staleForSeconds: null });
    expect(older.lastCheckInBefore).toEqual(expect.any(String));
    const none = (await healthFor({ ok: true, slots: [], writersInWindow: 0, earliestRetainedAt: null, readCoversFrom: null, truncated: false })).health.summary.monitoring;
    expect(none).toMatchObject({ state: "never", reason: "no_history" });
    const failed = (await healthFor({ ok: false, code: "HEARTBEAT_READ_FAILED" })).health.summary;
    expect(failed.monitoring).toMatchObject({ state: "unknown", reason: "read_failed", lastCheckInAt: null });
    expect(failed.verdict.state).toBe("unknown");
    const fresh = (await healthFor({ ok: true, slots: ["2026-10-26T11:55:00.000Z"], writersInWindow: 1, earliestRetainedAt: "2026-10-01T00:00:00.000Z", readCoversFrom: null, truncated: false })).health.summary.monitoring;
    expect(fresh).toMatchObject({ state: "current", reason: "checking_in", lastCheckInAt: "2026-10-26T11:55:00.000Z" });
  });
  test("signals carry the recipe's own words", () => {
    const summary = summarizeHealth({ lastCheckInAt: "2026-10-26T11:57:00.000Z", claimStatus: "nothing_unusual", now,
      healthSignals: [{ key: "publication-writes", label: "Publishing work", kind: "write" }],
      current: [{ key: "failed_writes", label: "Saves that failed", envelope: { state: "ok", value: 0 }, source: { metricKeys: ["health.publication-writes"] }, freshness: { freshness: "not_probed" } }] });
    expect(summary.signals).toEqual([{ key: "failed_writes", label: "Saves that failed", about: ["Publishing work"], state: "ok", freshness: "not_probed" }]);
  });
});

describe("TERM-04: the legacy settings page", () => {
  test("an owner of two Verses on one template, asked without a verseId → 404 No subaccount found for verseType", async () => {
    mocks.memory.tables.verse_sub_accounts = [
      { id: 9701, user_id: OWNER, versetype: "aesthetic_club", verse_id: VERSE, profiledata: {} },
      { id: 9801, user_id: OWNER, versetype: "aesthetic_club", verse_id: 92, profiledata: {} },
    ];
    expect(await verseModel.fetchSubAccountUser(OWNER, "aesthetic_club")).toBeNull();
    const res = await request(app).get("/verses/settings?verseType=aesthetic_club").set(as(OWNER));
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("No subaccount found for verseType");
  });
  test("control: with the Verse's id and an active membership, the subaccount resolves", async () => {
    mocks.memory.tables.verse_sub_accounts = [{ id: 9701, user_id: OWNER, versetype: "aesthetic_club", verse_id: VERSE, profiledata: {} }];
    const resolved = await verseModel.fetchSubAccountUser(OWNER, "aesthetic_club", VERSE);
    expect(resolved).toMatchObject({ id: 9701 });
  });
});
