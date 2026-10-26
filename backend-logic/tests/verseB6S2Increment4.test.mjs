/**
 * VERSE-B6S2 increment 4 (CP-06 / CP-07), server turn 29.
 *
 *   INSIGHTS (O15, LG-ALL-INS-01, LG-R/C-ANA-01) one telemetry read per recipe
 *            is what Insights (and, until O15 merges them, Analytics) renders.
 *            Fixtures come from the REAL metric sources and the REAL serializer
 *            (makeOperationalTelemetryService.read) over in-memory tables:
 *            Reader and Showcase count works, not "posts" (one number for one
 *            idea), call likes "Likes on works", and have no rooms, pins or
 *            channel requests; Channel Hub keeps them, with the channel-request
 *            gauge named for what it counts.
 *   SETUP    (LG-ALL-SETUP-02, S8) `recipeState.setup_summary` is the one true
 *            count for the owner: declared steps, the server's reading first,
 *            recorded completions only for a step nobody observes; `null`
 *            readings are unknown, never "to do"; nobody else gets a summary.
 *
 * Isolated: in-memory tables and an in-memory rollup store; nothing real read
 * or written. UPDATE_CONTRACT_FIXTURES=1 refreshes the fixtures.
 * Run: npx vitest run tests/verseB6S2Increment4.test.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6s2-inc4.env";
  process.env.SUPABASE_URL = "https://storage.b6s2-inc4.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6s2-inc4-not-a-real-key";
  return { memory: null, verse: null, instance: null };
});

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");

vi.mock("../shared/db.js", () => ({
  supabase: {
    from: (...args) => mocks.memory.client.from(...args),
    rpc: (...args) => mocks.memory.client.rpc(...args),
  },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));
vi.mock("../verseArch/verseModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchVerseById: vi.fn(async () => mocks.verse),
  fetchActiveMembership: vi.fn(async (_verseId, userId) => (Number(userId) === 8
    ? { verse_id: 41, user_id: 8, subaccount_id: 9108, status: "active", role: "mod" } : null)),
}));
vi.mock("../verseArch/services/recipeInstanceService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getActiveRecipeInstanceForVerse: vi.fn(async () => mocks.instance),
}));

const { makeOperationalTelemetryService } = await import("../verseArch/operationalTelemetry/operationalTelemetryService.js");
const { summarizeSetup } = await import("../verseArch/recipes/setupSummary.js");
const { getVerseRecipeStateHandler } = await import("../verseArch/verseService.js");

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtureDir = path.join(here, "..", "..", "shared", "contracts", "verseCommandPanel", "v1", "fixtures");
const require = createRequire(import.meta.url);
const tc = require("../verseArch/templateCompiler/index.cjs");
const FIXED = new Date("2026-10-26T12:00:00.000Z");
const INSTANCE = "11111111-1111-4111-8111-111111111111";

function checkFixture(name, value) {
  const text = `${JSON.stringify(value, null, 2)}\n`;
  const file = path.join(fixtureDir, `${name}.json`);
  if (process.env.UPDATE_CONTRACT_FIXTURES === "1") fs.writeFileSync(file, text);
  expect(fs.existsSync(file), `${name}.json is committed`).toBe(true);
  expect(fs.readFileSync(file, "utf8")).toBe(text);
}

// The in-memory rollup store, keyed on the real primary key (coordinates included).
function rollupStore() {
  const rollups = new Map();
  const key = (row) => [row.verse_id, row.recipe_instance_id, row.metric_key, row.bucket_kind, row.bucket_start,
    row.coordinate_kind ?? "verse", row.coordinate_key ?? "all"].join("|");
  return {
    async insertOperationalEvent() { return { ok: true, duplicate: false, event: null }; },
    async insertOperationalEvents(rows) { return { ok: true, events: rows }; },
    async listOperationalEvents() { return { ok: true, truncated: false, events: [] }; },
    async upsertOperationalRollup(row) { rollups.set(key(row), { created_at: FIXED.toISOString(), ...row }); return { ok: true, rollup: rollups.get(key(row)) }; },
    async upsertOperationalRollups(rows) { for (const row of rows) rollups.set(key(row), { created_at: FIXED.toISOString(), ...row }); return { ok: true, rollups: rows }; },
    async listOperationalRollups({ verseId, recipeInstanceId, metricFamilies = [] }) {
      return { ok: true, truncated: false, rollups: [...rollups.values()].filter((row) => Number(row.verse_id) === Number(verseId)
        && row.recipe_instance_id === recipeInstanceId && (metricFamilies.length === 0 || metricFamilies.includes(row.metric_family))) };
    },
    async pruneOperationalRetention() { return { ok: true, eventsDeleted: 0, rollupsDeleted: 0 }; },
    async deleteStaleCoordinateRollups({ verseId, recipeInstanceId, metricKey, coordinateKind, keepKeys, bucketKind }) {
      const keep = new Set(keepKeys);
      let deleted = 0;
      for (const [id, row] of [...rollups]) {
        if (Number(row.verse_id) === Number(verseId) && row.recipe_instance_id === recipeInstanceId && row.metric_key === metricKey
          && row.coordinate_kind === coordinateKind && row.bucket_kind === bucketKind && !keep.has(row.coordinate_key)) { rollups.delete(id); deleted += 1; }
      }
      return { ok: true, deleted };
    },
  };
}

const members = (verseId) => [
  { verse_id: verseId, user_id: 7, role: "owner", status: "active" },
  { verse_id: verseId, user_id: 8, role: "mod", status: "active" },
  { verse_id: verseId, user_id: 9, role: "member", status: "active" },
  { verse_id: verseId, user_id: 10, role: "member", status: "left" },
];
const SEED = {
  reader: {
    rora_posts: [
      { id: 501, verse_id: "61", metadata: { reader: { kind: "work", title: "Harbour papers", topicKey: "harbours" } }, like_count: 3, created_at: "2026-10-20T09:00:00Z" },
      { id: 502, verse_id: "61", metadata: { reader: { kind: "work", title: "Tide tables", topicKey: "tides" } }, like_count: 1, created_at: "2026-10-22T09:00:00Z" },
      { id: 503, verse_id: "61", metadata: { reader: { kind: "work", title: "Old draft", topicKey: "tides", archivedAt: "2026-10-23T09:00:00Z" } }, like_count: 0, created_at: "2026-10-18T09:00:00Z" },
    ],
    verse_moderation_reports: [{ id: 1, verse_id: 61, status: "open" }],
  },
  showcase_wall: {
    rora_posts: [
      { id: 601, verse_id: "62", metadata: { showcase: { kind: "work", title: "Blue study", series: "Studies" } }, like_count: 2, created_at: "2026-10-21T09:00:00Z" },
      { id: 602, verse_id: "62", metadata: { showcase: { kind: "work", title: "Red study", series: "Studies" } }, like_count: 4, created_at: "2026-10-24T09:00:00Z" },
    ],
    verse_moderation_reports: [],
  },
  channel_hub: {
    rora_posts: [],
    verse_chat_rooms: [{ id: 1, verse_id: 63, name: "Main", status: "active" }, { id: 2, verse_id: 63, name: "Old", status: "archived" }],
    verse_chat_channels: [{ id: 11, verse_id: 63, room_id: 1, name: "general" }, { id: 12, verse_id: 63, room_id: 1, name: "staff" }],
    verse_chat_messages: [
      { id: 1, room_id: 1, channel_id: 11, created_at: "2026-10-25T09:00:00Z" },
      { id: 2, room_id: 1, channel_id: 11, created_at: "2026-10-25T10:00:00Z" },
      { id: 3, room_id: 1, channel_id: 12, created_at: "2026-10-26T09:00:00Z" },
    ],
    verse_channel_pins: [{ id: 1, verse_id: 63, channel_id: 11 }],
    verse_channel_access_requests: [{ id: 1, verse_id: 63, channel_id: 12, status: "pending" }, { id: 2, verse_id: 63, channel_id: 12, status: "approved" }],
    verse_moderation_reports: [{ id: 2, verse_id: 63, status: "open" }, { id: 3, verse_id: 63, status: "resolved" }],
  },
};
const VERSE_ID = { reader: 61, showcase_wall: 62, channel_hub: 63 };

async function insights(recipeKey) {
  const verseId = VERSE_ID[recipeKey];
  mocks.memory = createMemoryTables({ verse_memberships: members(verseId), ...SEED[recipeKey] }, { rpc: { lifecycle_hidden_subjects: () => [] } });
  const service = makeOperationalTelemetryService({ model: rollupStore(), clock: () => FIXED,
    logger: { error() {}, warn() {}, info() {} } });
  return service.read({ verseId, recipeKey, recipeInstanceId: INSTANCE, scope: "analytics", window: "7d" });
}
const current = (telemetry) => Object.fromEntries(telemetry.rows
  .filter((row) => row.bucket.kind === "current" && row.sliced !== true)
  .map((row) => [row.metricKey, { label: row.label, value: row.values.value }]));

describe("INSIGHTS: one telemetry read per recipe, from the real serializer", () => {
  test("Reader: works (archived excluded) and topics; no 'Posts' beside them; likes are on works; no chat-space gauges", async () => {
    const telemetry = await insights("reader");
    const rows = current(telemetry);
    expect(rows["entity.works.count"]).toEqual({ label: "Works", value: { state: "ok", value: 2 } });
    expect(rows["platform.posts.total"].value).toEqual({ state: "not_applicable", reason: "recipe_declares_no_such_entity" });
    expect(rows["platform.posts.likes"]).toEqual({ label: "Likes on works", value: { state: "ok", value: 4 } });
    for (const key of ["platform.rooms.active", "platform.pins.total", "platform.access_requests.total", "platform.access_requests.pending"]) {
      expect(rows[key].value.state).toBe("not_applicable");
    }
    expect(rows["moderation.reports.actionable"].value).toEqual({ state: "ok", value: 1 });
    expect(rows["platform.members.active"].value).toEqual({ state: "ok", value: 3 });
    checkFixture("insights.reader", { contract: "C6-S2-INSIGHTS", case: "Insights for a Reader Verse: GET /verses/:id/operational-telemetry?scope=analytics&window=7d → telemetry (real metric sources and serializer). Render ok rows; hide not_applicable.", resultState: "confirmed", status: 200, body: { telemetry, traceId: "<trace id>" } });
  });

  test("Showcase: works and series; likes on works; no 'Posts'; no chat-space gauges", async () => {
    const telemetry = await insights("showcase_wall");
    const rows = current(telemetry);
    expect(rows["entity.works.count"].value).toEqual({ state: "ok", value: 2 });
    expect(rows["platform.posts.total"].value.state).toBe("not_applicable");
    expect(rows["platform.posts.likes"]).toEqual({ label: "Likes on works", value: { state: "ok", value: 6 } });
    expect(rows["platform.rooms.active"].value.state).toBe("not_applicable");
    checkFixture("insights.showcase", { contract: "C6-S2-INSIGHTS", case: "Insights for a Showcase Verse (same read).", resultState: "confirmed", status: 200, body: { telemetry, traceId: "<trace id>" } });
  });

  test("Channel Hub: rooms, channels, messages, pins and channel requests are real; the request gauge says what it counts", async () => {
    const telemetry = await insights("channel_hub");
    const rows = current(telemetry);
    expect(rows["platform.rooms.active"].value).toEqual({ state: "ok", value: 1 });
    expect(rows["platform.pins.total"].value).toEqual({ state: "ok", value: 1 });
    expect(rows["platform.access_requests.pending"]).toEqual({ label: "Channel requests waiting", value: { state: "ok", value: 1 } });
    expect(rows["platform.posts.total"]).toEqual({ label: "Posts", value: { state: "ok", value: 0 } });
    expect(rows["moderation.reports.actionable"].value).toEqual({ state: "ok", value: 1 });
    checkFixture("insights.channel-hub", { contract: "C6-S2-INSIGHTS", case: "Insights for a Channel Hub Verse (same read; per-channel slices are breakdowns, not metrics).", resultState: "confirmed", status: 200, body: { telemetry, traceId: "<trace id>" } });
  });
});

describe("SETUP: summarizeSetup is the one true count", () => {
  const declared = [{ key: "a", label: "Stored A" }, { key: "b", label: "Stored B" }, { key: "c", label: "Stored C" }, { key: "d", label: "Stored D" }];
  test("the reading decides; a step nobody observes falls back to its recorded completion; null is unknown", () => {
    const summary = summarizeSetup({
      declared,
      progress: [{ key: "a", done: true, label: "Current A", commandId: "x:a" }, { key: "b", done: false }, { key: "c", done: null }],
      recorded: [{ task_key: "d", completed_at: "2026-10-20T00:00:00Z" }, { task_key: "b", completed_at: "2026-10-20T00:00:00Z" }],
    });
    expect(summary).toMatchObject({ total: 4, done: 2, remaining: 1, unknown: 1 });
    expect(summary.steps.find((s) => s.key === "a")).toEqual({ key: "a", label: "Current A", commandId: "x:a", done: true, basis: "observed" });
    // A recorded click doesn't override the server's reading of the Verse.
    expect(summary.steps.find((s) => s.key === "b")).toMatchObject({ done: false, basis: "observed" });
    expect(summary.steps.find((s) => s.key === "d")).toMatchObject({ done: true, basis: "recorded", label: "Stored D" });
  });
  test("the old client count (rows without a done flag) was the number of FINISHED steps; the summary is not", () => {
    const recorded = [{ task_key: "a", completed_at: "t" }, { task_key: "b", completed_at: "t" }, { task_key: "c", completed_at: "t" }];
    expect(recorded.filter((t) => !t?.completed && !t?.done).length).toBe(3); // what "N remaining" showed
    expect(summarizeSetup({ declared, progress: [], recorded }).remaining).toBe(1);
  });
  test("no declared steps → null; duplicates count once", () => {
    expect(summarizeSetup({ declared: [], progress: [], recorded: [] })).toBeNull();
    expect(summarizeSetup({ declared: [{ key: "a" }, { key: "a" }], progress: [], recorded: [] }).total).toBe(1);
  });
});

describe("SETUP: recipeState.setup_summary (real handler)", () => {
  const compileHub = () => {
    const r = tc.resolveRecipeSelection({ archetype: "chat_community", recipe: "channel_hub" }).resolved;
    return tc.compileVersePayload("aesthetic_club", { tone: "expressive", privacy: "public", hero: { type: "palette", value: "#7c5cff" },
      name: "Night Switchboard", slug: "night-switchboard", archetype: r.archetype, recipe: r.recipe, variant: r.variant, mode: r.mode,
      recipeStarter: r.starter }, { verseId: 41 }).payload;
  };
  const response = () => {
    const res = { statusCode: 200, body: undefined, headers: {} };
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (body) => { res.body = body; return res; };
    res.set = (name, value) => { res.headers[String(name).toLowerCase()] = value; return res; };
    res.setHeader = res.set;
    return res;
  };
  const recipeState = async (userId) => {
    const res = response();
    await getVerseRecipeStateHandler({ user: { id: userId }, params: { id: "41" }, query: {}, headers: {}, get: () => undefined }, res);
    return { status: res.statusCode, state: res.body?.recipe_state };
  };
  beforeEach(() => {
    mocks.verse = { verse_id: 41, owner_user_id: 7, is_predefined: false, slug: "night-switchboard", compiled_payload: compileHub() };
    mocks.instance = null;
    mocks.memory = createMemoryTables({
      verse_setup_tasks: [{ verse_id: 41, user_id: 7, task_key: "copy-invite", completed_at: "2026-10-20T00:00:00Z" }],
      verse_memberships: [{ verse_id: 41, user_id: 8, subaccount_id: 9108, status: "active", role: "mod" }],
    }, { rpc: { lifecycle_hidden_subjects: () => [] } });
  });

  test("the owner gets total / done / remaining over the declared steps, with the recorded copy-invite counted", async () => {
    const { status, state } = await recipeState(7);
    const declared = mocks.verse.compiled_payload.manifest.recipe.firstRunTasks;
    expect(status).toBe(200);
    expect(declared.length).toBeGreaterThan(1);
    expect(state.setup_summary.total).toBe(declared.length);
    expect(state.setup_summary.done + state.setup_summary.remaining + state.setup_summary.unknown).toBe(declared.length);
    // Channel Hub's copy-invite leaves no trace on the Verse: its recorded completion counts.
    expect(state.setup_summary.steps.find((s) => s.key === "copy-invite")).toMatchObject({ done: true, basis: "recorded", commandId: "comms:invite" });
    expect(state.setup_summary.steps.filter((s) => s.basis === "observed").every((s) => s.done === false)).toBe(true);
    expect(state.setup_summary).toMatchObject({ total: 5, done: 1, remaining: 4, unknown: 0 });
  });

  test("a moderator gets no summary (null = not observed), not a list of 'to do'", async () => {
    const { status, state } = await recipeState(8);
    expect(status).toBe(200);
    expect(state.setup_summary).toBeNull();
    expect(state.setup_progress).toEqual([]);
  });
});
