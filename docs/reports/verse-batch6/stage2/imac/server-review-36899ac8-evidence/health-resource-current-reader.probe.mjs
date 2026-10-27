// Same failure assertion; bootstrap now calls the real coverage reader instead of manufacturing its old two-field result.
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

const { createMemoryTables } = await import("../../backend-logic/tests/helpers/memoryTables.mjs");

vi.mock("../../backend-logic/shared/db.js", () => ({
  supabase: { from: (...a) => mocks.memory.client.from(...a), rpc: (...a) => mocks.memory.client.rpc(...a) },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));
vi.mock("../../backend-logic/middlewares/requireAuth.js", () => ({
  default: (req, res, next) => {
    const id = Number(req.get("x-test-user"));
    if (!id) return res.status(401).json({ code: "UNAUTHENTICATED" });
    req.user = { id };
    return next();
  },
}));
vi.mock("../../backend-logic/mediaArch/mediaInvalidation.js", async (importOriginal) => ({
  ...(await importOriginal()),
  runMediaRemovalTask: vi.fn(async () => ({ completed: true })),
}));
vi.mock("../../backend-logic/verseArch/services/recipeInstanceService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getActiveRecipeInstanceForVerse: vi.fn(async () => mocks.instance),
}));
vi.mock("../../backend-logic/verseArch/operationalTelemetry/operationalTelemetryService.js", async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    operationalTelemetryService: { ...original.operationalTelemetryService, emit: vi.fn(async (event) => { mocks.emitted.push(event); return { ok: true }; }), refreshCurrentMetrics: vi.fn(async () => ({ ok: true })) },
  };
});

const service = await import("../../backend-logic/verseArch/resources/verseResourceService.js");
const { default: resourceRoutes } = await import("../../backend-logic/verseArch/resources/verseResourceRoutes.js");
const { readCanonicalMetricSnapshots } = await import("../../backend-logic/verseArch/operationalTelemetry/operationalMetricSources.js");
const { isRecipeRuntimePath } = await import("../../backend-logic/verseArch/operationalTelemetry/operationalTelemetryVocabulary.js");
const { observeCompletedVerseRequest } = await import("../../backend-logic/verseArch/operationalTelemetry/operationalTelemetryObserver.js");
const { summarizeHealth } = await import("../../backend-logic/verseArch/operationalTelemetry/operationalHealthDiagnostics.js");
const verseModel = await import("../../backend-logic/verseArch/verseModel.js");
const verseService = await import("../../backend-logic/verseArch/verseService.js");

const app = express();
app.use(express.json());
app.use("/verses", resourceRoutes);
app.get("/verses/settings", (await import("../../backend-logic/middlewares/requireAuth.js")).default, verseService.getVerseSettings);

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


const { evaluateHeartbeatCoverage } = await import("../../backend-logic/verseArch/platformHeartbeat/platformHeartbeatCoverage.js");
const { buildOperationalHealthDiagnostics } = await import("../../backend-logic/verseArch/operationalTelemetry/operationalHealthDiagnostics.js");

describe("Independent c00 delta boundaries", () => {
  test("a known check outside the selected window must not become never-checked", async () => {
    const now = new Date(FIXED);
    const last = "2026-10-25T11:00:00.000Z"; // 25 hours ago, retained but outside 24h.
    const earliestRetainedAt = "2026-10-01T00:00:00.000Z";
    const selected = evaluateHeartbeatCoverage({ slots: [], earliestRetainedAt,
      window: { key: "24h", from: "2026-10-25T12:00:00.000Z", to: FIXED } });
    const retained = evaluateHeartbeatCoverage({ slots: [last], earliestRetainedAt,
      window: { key: "retained_history", from: earliestRetainedAt, to: FIXED } });
    const { readHealthCoverage } = await import("../../backend-logic/verseArch/platformHeartbeat/platformHeartbeatReader.js");
    const coverage = await readHealthCoverage({
      selectedWindow: {key:"24h", from:"2026-10-25T12:00:00.000Z",to:FIXED},
      retainedWindow: {key:"retained_history",from:earliestRetainedAt,to:FIXED}, now,
      model:{readCoverageWindow:async()=>({ok:true,slots:[last],writersInWindow:1,earliestRetainedAt,readCoversFrom:null,truncated:false})}
    });
    const health = buildOperationalHealthDiagnostics({ now, window: "24h", vocabulary: { healthSignals: [] }, coverage });
    process.stdout.write(JSON.stringify({ case: "known retained heartbeat outside 24h", selected: { attestation: selected.attestation, lastTickAt: selected.lastTickAt }, retainedLast: retained.lastTickAt, summary: health.summary }) + "\n");
    expect(health.summary.verdict.state).toBe("unknown");
    expect(health.summary.monitoring.state).toBe("stale");
  });
  test("a fresh in-window check remains current", () => {
    const selected = evaluateHeartbeatCoverage({ slots: ["2026-10-26T11:55:00.000Z"], earliestRetainedAt: "2026-10-01T00:00:00.000Z",
      window: { key: "24h", from: "2026-10-25T12:00:00.000Z", to: FIXED } });
    const health = buildOperationalHealthDiagnostics({ now: new Date(FIXED), window: "24h", vocabulary: { healthSignals: [] }, coverage: { selected, retained: selected } });
    expect(health.summary.monitoring.state).toBe("current");
  });
  test("a held-upload read failure must be distinguishable from a successful empty result", async () => {
    const initial = await request(app).get(`/verses/${VERSE}/resources`).set(as(OWNER));
    expect(initial.body.pendingMine).toHaveLength(1);
    const originalFrom = mocks.memory.client.from;
    mocks.memory.client.from = (table) => {
      const q = originalFrom(table);
      if (table === "verse_resources") {
        const originalIn = q.in;
        q.in = (column, values) => {
          if (column === "moderation_status" && values.includes("removed")) throw new Error("fixture pending read unavailable");
          return originalIn(column, values);
        };
      }
      return q;
    };
    const failed = await request(app).get(`/verses/${VERSE}/resources`).set(as(OWNER));
    mocks.memory.client.from = originalFrom;
    const rows = mocks.memory.tables.verse_resources;
    rows.splice(rows.findIndex(r => r.id === uuid(8)), 1);
    const empty = await request(app).get(`/verses/${VERSE}/resources`).set(as(OWNER));
    process.stdout.write(JSON.stringify({ case: "held read failure", beforePending: initial.body.pendingMine.length, failedStatus: failed.status, failedPending: failed.body.pendingMine, emptyStatus: empty.status, emptyPending: empty.body.pendingMine, identicalBodies: JSON.stringify(failed.body) === JSON.stringify(empty.body), responseKeys: Object.keys(failed.body) }) + "\n");
    expect({ status: failed.status, body: failed.body }).not.toEqual({ status: empty.status, body: empty.body });
  });
});
