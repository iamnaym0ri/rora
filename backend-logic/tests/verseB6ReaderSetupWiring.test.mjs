/**
 * VERSE-B6 B6-1.17 / 1.19 — Command Panel setup wiring and identity repairs.
 *
 *   L1   every Reader and Showcase setup step names the Command Panel row it
 *        opens — in the compiler catalog (new Verses) and in the server's
 *        read-time projection (existing Verses), and the two agree.
 *   L2   Reader setup progress is derived by the server from the Verse itself,
 *        once, for both the archive and the Command Panel; SR6-05: from
 *        qualifying rows (archived excluded in the query, removed excluded per
 *        page), and an unreachable answer is `done: null`, never false.
 *   L3   "Share Reader" completes from a persisted record, not a page flag.
 *   L8   a cleared archive description stays cleared; an archive that never
 *        set one keeps today's fallback.
 *   L11  "Choose topics" says what the Reader actually does.
 *   SC-2 Showcase "Add a material" completes from real Resource rows
 *        (`moderation_status`), not only from a camelCase stand-in.
 *   F1   the Reader's official title follows Main's display-name rule.
 *   F4   the archive share link is the canonical public link, never a
 *        WebView origin.
 *
 * Isolated: in-memory tables, doubled models; no network, nothing real written.
 * Run: npx vitest run tests/verseB6ReaderSetupWiring.test.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6-setup-wiring.env";
  process.env.SUPABASE_URL = "https://storage.b6-setup.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6-setup-tests-not-a-real-key";
  process.env.PUBLIC_SITE_URL = "https://rorasocial.example";
  return { memory: null, verse: null, resources: [], removedIds: new Set(), shareFails: false, shareDenied: new Set() };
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
  fetchActiveMembership: vi.fn(async (_verseId, userId) => ({ verse_id: 41, user_id: Number(userId),
    subaccount_id: Number(userId) === 7 ? 9101 : 9102, status: "active", role: Number(userId) === 7 ? "owner" : "member" })),
}));
vi.mock("../verseArch/services/recipeInstanceService.js", async (importOriginal) => ({
  ...(await importOriginal()),
  getActiveRecipeInstanceForVerse: vi.fn(async () => ({ id: "fixture-instance", status: "active", recipe_key: "reader", archetype_key: "editorial_journal" })),
}));
vi.mock("../verseArch/resources/verseResourceModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  // Real row shape: snake_case, as `listResourcesForVerse` returns it.
  listResourcesForVerse: vi.fn(async () => mocks.resources),
}));
vi.mock("../moderationArch/moderationHooks.js", async (importOriginal) => ({
  ...(await importOriginal()),
  filterPosts: vi.fn(async (rows) => rows.map((row) => (mocks.removedIds.has(String(row.id))
    ? { ...row, _moderation: { moderationState: "removed" } } : row))),
}));

// W24: actual runtime/projection pipeline; only external authority I/O is doubled.
vi.mock("../shareArch/shareService.js", () => ({ requirePublicPreviewVerse: async () => {
  if (mocks.shareFails) throw new Error("isolated public authority unavailable");
} }));
vi.mock("../roraArch/services/mainPostAccess.js", async (original) => ({ ...(await original()),
  visiblePostReferences: async ids => new Map(mocks.memory.tables.rora_posts
    .filter(row => ids.includes(Number(row.id)) && row.visibility === "public" && !mocks.shareDenied.has(String(row.id)))
    .map(row => [String(row.id), row])),
}));
vi.mock("../verseArch/shared/verseContentSubstrate.js", async original => ({ ...(await original()),
  fetchAuthorizedSelfVersePost: async ({ postId, verseId }) => mocks.memory.tables.rora_posts.find(row => Number(row.id) === postId && Number(row.verse_id) === verseId) || null,
}));

const reader = await import("../verseArch/recipes/readerRuntimeService.js");
const showcase = await import("../verseArch/recipes/showcaseRuntimeService.js");
const { verseDisplayName } = await import("../roraArch/contracts/verseDisplayName.js");
const require = createRequire(import.meta.url);
const { compileVersePayload, validateCompiledPayload } = require("../verseArch/templateCompiler/index.cjs");
const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.join(here, rel), "utf8");

const READER_TASKS = [
  { key: "add-archive-description", label: "Add archive description", hint: "h", intent: "OPEN_READER_ARCHIVE_SETTINGS", done: false },
  { key: "choose-topics", label: "Choose topics", hint: "Start with a few categories so the archive feels organized.", intent: "OPEN_READER_TOPICS", done: false },
  { key: "publish-first-work", label: "Publish first work", hint: "h", intent: "OPEN_READER_WORK_COMPOSER", done: false },
  { key: "add-first-reference", label: "Add first reference", hint: "h", intent: "OPEN_RESOURCE_CREATE", done: false },
  { key: "feature-work", label: "Feature an important work", hint: "h", intent: "OPEN_READER_FEATURE_PICKER", done: false },
  { key: "share-reader", label: "Share Reader", hint: "h", intent: "OPEN_SHARE_SHEET", done: false },
];

function readerVerse({ subtitle = "", name = "Harbour Notes", tasks = READER_TASKS } = {}) {
  return {
    verse_id: 41, owner_user_id: 7, visibility: "public", status: "active", is_predefined: false, slug: "harbour-notes",
    compiled_payload: {
      name,
      routes: { feed: { features: [{ type: "readerArchive", props: { ui: { subtitle } } }] } },
      manifest: { verseType: "editorial_journal", recipe: { key: "reader", firstRunTasks: tasks } },
    },
  };
}
const workRow = (id, reader, extra = {}) => ({ id, user_id: 7, verse_type: "self_verse", verse_id: "41", visibility: "public",
  metadata: { reader: { kind: "work", title: `Work ${id}`, featured: false, ...reader } }, updated_at: `2026-10-${String(10 + (id % 10)).padStart(2, "0")}T00:00:00Z`, ...extra });

beforeEach(() => {
  mocks.verse = readerVerse();
  mocks.resources = [];
  mocks.removedIds = new Set();
  mocks.shareFails = false; mocks.shareDenied = new Set();
  mocks.memory = createMemoryTables({
    rora_posts: [], saved_content: [],
    verse_setup_tasks: [],
    verse_sub_accounts: [
      { id: 9101, user_id: 7, verse_id: 41, profiledata: { displayName: "Curator" }, deactivated_at: null, purged_at: null },
      { id: 9102, user_id: 8, verse_id: 41, profiledata: {}, deactivated_at: null, purged_at: null },
    ],
  }, { rpc: { reader_discussion_previews_v1: () => [] } });
});

describe("L1/L11/SC-1: setup steps name their Command Panel rows", () => {
  const catalog = read("../verseArch/templateCompiler/diversityCatalog.cjs");
  const starterTasks = (intentPrefix) => [...catalog.matchAll(/\{ key: '([^']+)'[^\n]*intent: '([^']+)'[^\n]*done: false \}/g)]
    .map((m) => ({ line: m[0], key: m[1], intent: m[2] }))
    .filter((task) => intentPrefix(task));

  test("every Reader starter task in the catalog carries the server's commandId", () => {
    const tasks = starterTasks((t) => Object.prototype.hasOwnProperty.call(reader.READER_SETUP_TASK_COMMANDS, t.key)
      && !t.intent.startsWith("SHOWCASE_") && (t.intent.startsWith("OPEN_READER") || ["add-first-reference", "share-reader"].includes(t.key)));
    expect(tasks).toHaveLength(18); // three Reader starters x six steps
    for (const task of tasks) {
      expect(task.line).toContain(`commandId: '${reader.READER_SETUP_TASK_COMMANDS[task.key]}'`);
    }
  });

  test("every Showcase starter task in the catalog carries the server's commandId", () => {
    const tasks = starterTasks((t) => t.intent.startsWith("SHOWCASE_"));
    expect(tasks).toHaveLength(21); // three Showcase starters x seven steps
    for (const task of tasks) {
      expect(task.line).toContain(`commandId: '${showcase.SHOWCASE_SETUP_TASK_COMMANDS[task.key]}'`);
    }
  });

  test("the compiler carries commandId into a new Reader's firstRunTasks", () => {
    const result = compileVersePayload("aesthetic_club", {
      name: "Reader Wiring", slug: "reader-wiring", tone: "intimate", privacy: "public", hero: { type: "palette", value: "#c2a35e" },
      archetype: "editorial_journal", recipe: "reader", variant: "research_archive", recipeStarter: "research_archive",
    }, { verseId: 2711 });
    expect(result.valid).toBe(true);
    const tasks = result.payload.manifest.recipe.firstRunTasks;
    expect(Object.fromEntries(tasks.map((t) => [t.key, t.commandId]))).toEqual(reader.READER_SETUP_TASK_COMMANDS);
    expect(tasks.find((t) => t.key === "choose-topics")).toMatchObject(reader.READER_SETUP_TASK_COPY["choose-topics"]);
  });

  test("an already-compiled Verse gets current copy and commandIds at read time, without a data rewrite", () => {
    const rows = reader.deriveReaderSetup({ tasks: READER_TASKS, archiveDescription: "", works: [], resources: [], persistedKeys: [] });
    expect(rows.map((r) => r.commandId)).toEqual(READER_TASKS.map((t) => reader.READER_SETUP_TASK_COMMANDS[t.key]));
    expect(rows.find((r) => r.key === "choose-topics")).toMatchObject({ label: "Give a work a topic" });
    expect(READER_TASKS[1].label).toBe("Choose topics"); // the stored manifest is untouched
  });
});

describe("L2/L3: Reader setup is the server's reading of the Verse", () => {
  test("derivation: works, topics, featuring and clean references complete steps; the stored row shape counts", () => {
    const done = (input) => Object.fromEntries(reader.deriveReaderSetup({ tasks: READER_TASKS, ...input }).map((r) => [r.key, r.done]));
    expect(done({ archiveDescription: " ", works: [], resources: [], persistedKeys: [] })).toEqual({
      "add-archive-description": false, "choose-topics": false, "publish-first-work": false,
      "add-first-reference": false, "feature-work": false, "share-reader": false,
    });
    expect(done({
      archiveDescription: "Papers on harbours.",
      works: [{ reader: { topicKey: "papers", featured: true } }],
      resources: [{ status: "active", moderation_status: "clean" }],
      persistedKeys: ["share-reader"],
    })).toEqual({
      "add-archive-description": true, "choose-topics": true, "publish-first-work": true,
      "add-first-reference": true, "feature-work": true, "share-reader": true,
    });
    // An archived work finishes nothing; a held or archived Resource finishes nothing.
    expect(done({ archiveDescription: "", works: [{ reader: { topicKey: "x", featured: true, archivedAt: "2026-10-01" } }],
      resources: [{ status: "active", moderation_status: "pending" }, { status: "archived", moderation_status: "clean" }], persistedKeys: [] }))
      .toMatchObject({ "choose-topics": false, "publish-first-work": false, "feature-work": false, "add-first-reference": false });
  });

  test("readerSetupProgress reads the owner's own Verse (works, featured, references, persisted share)", async () => {
    mocks.memory.tables.rora_posts.push(
      workRow(1, { topicKey: "papers" }),
      workRow(2, { featured: true }),
      workRow(3, { featured: true, archivedAt: "2026-10-02T00:00:00Z" }),
    );
    mocks.memory.tables.verse_setup_tasks.push({ verse_id: 41, user_id: 7, task_key: "share-reader", completed_at: "2026-10-20T00:00:00Z" });
    mocks.resources = [{ id: "r1", status: "active", moderation_status: "clean" }];
    const rows = await reader.readerSetupProgress({ verseId: 41, userId: 7 });
    expect(Object.fromEntries(rows.map((r) => [r.key, r.done]))).toEqual({
      "add-archive-description": false, "choose-topics": true, "publish-first-work": true,
      "add-first-reference": true, "feature-work": true, "share-reader": true,
    });
    expect(rows.every((r) => typeof r.commandId === "string")).toBe(true);
  });

  test("a removed work does not finish a step", async () => {
    mocks.memory.tables.rora_posts.push(workRow(5, { topicKey: "papers", featured: true }));
    mocks.removedIds = new Set(["5"]);
    const rows = await reader.readerSetupProgress({ verseId: 41, userId: 7 });
    expect(Object.fromEntries(rows.map((r) => [r.key, r.done]))).toMatchObject({
      "choose-topics": false, "publish-first-work": false, "feature-work": false,
    });
  });

  // SR6-05: existence is read from qualifying rows, never from a bounded sample.
  const progress = async () => Object.fromEntries((await reader.readerSetupProgress({ verseId: 41, userId: 7 })).map((r) => [r.key, r.done]));
  const archived = (id, extra = {}) => workRow(id, { archivedAt: "2026-10-03T00:00:00Z", ...extra }, { updated_at: "2026-10-30T00:00:00Z" });

  test("SR6-05 (the iMac's repro): 200 recently updated archived works don't hide an older active work with a topic", async () => {
    for (let id = 100; id < 300; id += 1) mocks.memory.tables.rora_posts.push(archived(id, { topicKey: "old" }));
    mocks.memory.tables.rora_posts.push(workRow(7, { topicKey: "papers" }, { updated_at: "2026-01-01T00:00:00Z" }));
    expect(await progress()).toMatchObject({ "publish-first-work": true, "choose-topics": true, "feature-work": false });
  });
  test("SR6-05: a qualifying work deep in the archive is found past the first page", async () => {
    for (let id = 100; id < 220; id += 1) mocks.memory.tables.rora_posts.push(workRow(id, { topicKey: "" }, { updated_at: "2026-10-29T00:00:00Z" }));
    mocks.memory.tables.rora_posts.push(workRow(8, { topicKey: "papers", featured: true }, { updated_at: "2026-01-01T00:00:00Z" }));
    expect(await progress()).toMatchObject({ "publish-first-work": true, "choose-topics": true, "feature-work": true });
  });
  test("SR6-05: an empty topic key is not a topic", async () => {
    mocks.memory.tables.rora_posts.push(workRow(9, { topicKey: "" }));
    expect(await progress()).toMatchObject({ "publish-first-work": true, "choose-topics": false });
  });
  test("SR6-05 (old five-row featured probe): removed featured works don't hide a valid older one", async () => {
    // 200 newer archived works fill any bounded "latest works" window.
    for (let id = 300; id < 500; id += 1) mocks.memory.tables.rora_posts.push(archived(id));
    for (let id = 100; id < 160; id += 1) {
      mocks.memory.tables.rora_posts.push(workRow(id, { featured: true }, { updated_at: "2026-10-29T00:00:00Z" }));
      mocks.removedIds.add(String(id));
    }
    mocks.memory.tables.rora_posts.push(workRow(10, { featured: true }, { updated_at: "2026-01-01T00:00:00Z" }));
    expect(await progress()).toMatchObject({ "feature-work": true });
    mocks.removedIds.add("10");
    expect(await progress()).toMatchObject({ "feature-work": false, "publish-first-work": false });
  });
  test("SR6-05: if the answer can't be reached, the step is unknown (null), not a definite false", async () => {
    // 1001 candidate works, every one removed: past the 20 × 50 bound.
    for (let id = 100; id < 1101; id += 1) {
      mocks.memory.tables.rora_posts.push(workRow(id, {}, { updated_at: "2026-10-29T00:00:00Z" }));
      mocks.removedIds.add(String(id));
    }
    const rows = await reader.readerSetupProgress({ verseId: 41, userId: 7 });
    expect(rows.find((r) => r.key === "publish-first-work")).toEqual({ key: "publish-first-work", done: null, commandId: "reader:new-work" });
    // Still answered exactly: nothing removed carries a topic or a feature.
    expect(Object.fromEntries(rows.map((r) => [r.key, r.done]))).toMatchObject({ "choose-topics": false, "feature-work": false });
    const owner = await reader.getReaderRuntimeProjection({ verseId: 41, userId: 7 });
    expect(owner.setup.find((r) => r.key === "publish-first-work").done).toBeNull();
  });
  test("SR6-05: a failed reference or setup-record read is unknown, not \"not done\"", async () => {
    const { listResourcesForVerse } = await import("../verseArch/resources/verseResourceModel.js");
    listResourcesForVerse.mockImplementationOnce(async () => { throw new Error("isolated resource read failure"); });
    mocks.memory = createMemoryTables({ rora_posts: [], verse_setup_tasks: [], verse_sub_accounts: mocks.memory.tables.verse_sub_accounts },
      { failures: { "verse_setup_tasks:select": { code: "57014", message: "statement timeout" } } });
    expect(await progress()).toMatchObject({ "add-first-reference": null, "share-reader": null, "publish-first-work": false });
  });
  test("SR6-05: the derivation keeps an unknown fact unknown", () => {
    const rows = reader.deriveReaderSetup({ tasks: READER_TASKS, archiveDescription: "", works: [], resources: [], persistedKeys: [],
      facts: { hasActiveWork: null, hasTopic: false, hasFeatured: true } });
    expect(Object.fromEntries(rows.map((r) => [r.key, r.done]))).toMatchObject({
      "publish-first-work": null, "choose-topics": false, "feature-work": true });
  });

  test("a member gets no setup progress", async () => {
    expect(await reader.readerSetupProgress({ verseId: 41, userId: 8 })).toEqual([]);
  });

  test("the runtime projection carries the same setup for the owner and none for a member", async () => {
    mocks.memory.tables.rora_posts.push(workRow(1, { topicKey: "papers" }));
    const owner = await reader.getReaderRuntimeProjection({ verseId: 41, userId: 7 });
    expect(owner.setup.find((r) => r.key === "publish-first-work")).toMatchObject({ done: true, commandId: "reader:new-work" });
    const member = await reader.getReaderRuntimeProjection({ verseId: 41, userId: 8 });
    expect(member.setup).toEqual([]);
  });

  test("recipe-state routes Reader and Showcase owners to their own observer; other recipes keep Channel Hub's", () => {
    const service = read("../verseArch/verseService.js");
    const start = service.indexOf("export async function getVerseRecipeStateHandler");
    const body = service.slice(start, service.indexOf("\nexport async function", start + 10));
    expect(body).toMatch(/setupRecipeKey === "reader" \|\| setupRecipeKey === "showcase_wall"/);
    expect(body).toMatch(/await readerSetupProgress\(\{ verseId, userId \}\)/);
    expect(body).toMatch(/await showcaseSetupProgress\(\{ verseId, userId \}\)/);
    expect(body).toMatch(/\} else \{\s*out\.setup_progress = deriveChannelHubSetupProgress\(/);
  });
});

describe("SC-2: Showcase materials complete from real Resource rows", () => {
  const TASKS = [{ key: "add-first-material" }, { key: "share-showcase" }];
  test("a stored (snake_case) clean active Resource completes 'Add a material'", () => {
    const rows = showcase.deriveShowcaseSetup({ tasks: TASKS, statement: "", summary: null, works: [],
      resources: [{ status: "active", moderation_status: "clean" }], persistedKeys: [] });
    expect(rows.find((r) => r.key === "add-first-material")).toMatchObject({ done: true, commandId: "showcase:add-material" });
  });
  test("a held or archived stored Resource does not", () => {
    const rows = showcase.deriveShowcaseSetup({ tasks: TASKS, statement: "", summary: null, works: [],
      resources: [{ status: "active", moderation_status: "pending" }, { status: "archived", moderation_status: "clean" }], persistedKeys: [] });
    expect(rows.find((r) => r.key === "add-first-material").done).toBe(false);
  });
});

describe("L8: the archive's own description", () => {
  const base = {
    name: "Reader Description", slug: "reader-description", tone: "intimate", privacy: "public",
    hero: { type: "palette", value: "#c2a35e" }, archetype: "editorial_journal", recipe: "reader",
    variant: "research_archive", recipeStarter: "research_archive",
  };
  const subtitleOf = (cfg) => {
    const result = compileVersePayload("aesthetic_club", { ...base, ...cfg }, { verseId: 2712 });
    expect(result.valid).toBe(true);
    const validated = validateCompiledPayload("aesthetic_club", result.payload);
    const feature = (validated.payload.routes.feed.features || []).find((f) => f.type === "readerArchive");
    return feature.props.ui.subtitle;
  };
  test("an archive that never set one keeps today's fallback (no existing Verse changes)", () => {
    expect(subtitleOf({ tagline: "", description: "The Verse description." })).toBe("The Verse description.");
    expect(subtitleOf({ tagline: "A tagline", description: "The Verse description." })).toBe("A tagline");
  });
  test("an explicitly cleared archive description stays empty", () => {
    expect(subtitleOf({ tagline: "", description: "The Verse description.", reader: { displayName: "Archive", description: "" } })).toBe("");
  });
  test("a saved archive description wins over the Verse tagline", () => {
    expect(subtitleOf({ tagline: "A tagline", reader: { displayName: "Archive", description: "  Papers on harbours.  " } })).toBe("Papers on harbours.");
  });
  test("the archive display name and description are screened like other public Verse text", () => {
    const service = read("../verseArch/verseService.js");
    expect(service).toMatch(/for \(const field of \["displayName", "description"\]\) \{\s*if \(Object\.prototype\.hasOwnProperty\.call\(incomingConfig\.reader, field\)\) \{\s*moderationFields\.push\(`reader\.\$\{field\}`\);/);
  });
});

describe("F1/F3/F4: one display name; a canonical archive link", () => {
  test("the display-name rule: compiled name, builder name, readable slug, then 'Verse'", () => {
    expect(verseDisplayName({ compiled_payload: { name: "Harbour Notes" }, slug: "harbour-notes" })).toBe("Harbour Notes");
    expect(verseDisplayName({ compiled_payload: {}, builder_config: { name: "Builder Name" }, slug: "x" })).toBe("Builder Name");
    expect(verseDisplayName({ compiled_payload: {}, slug: "harbour-notes" })).toBe("Harbour Notes");
    expect(verseDisplayName({})).toBe("Verse");
  });
  test("the Reader's official title follows it (no 'Reader Archive' stand-in)", async () => {
    mocks.verse = readerVerse({ name: "" });
    mocks.verse.builder_config = { name: "Builder Harbour" };
    const runtime = await reader.getReaderRuntimeProjection({ verseId: 41, userId: 8 });
    expect(runtime.identity.verseTitle).toBe("Builder Harbour");
  });
  test("the archive share link is the canonical public /s/verse link", async () => {
    const runtime = await reader.getReaderRuntimeProjection({ verseId: 41, userId: 8 });
    expect(runtime.share).toEqual({
      archiveUrl: "https://rorasocial.example/s/verse/41/harbour-notes",
      archivePath: "/s/verse/41/harbour-notes",
    });
  });
  test("the invite notification names the Verse by the same rule", () => {
    expect(read("../verseArch/verseService.js")).toMatch(/const verseName = verseDisplayName\(verse\);/);
  });
  test("Main's membership payload uses the same, single rule", () => {
    const membership = read("../roraArch/services/verseMembershipPayloadService.js");
    expect(membership).toMatch(/import \{ verseDisplayName \} from "\.\.\/contracts\/verseDisplayName\.js";/);
    expect(membership).not.toMatch(/function verseDisplayName\(/);
  });
});

// VERSE-B6 E-CREATE-RECOVERY-01: the runtime read tells the client this backend
// honours create keys (C6-OP.1). The deployed pre-B6 API has no `operations`
// field, so a client resends a create only after reading exactly `true` here.
describe("E-CREATE-RECOVERY-01: the Reader runtime carries the keyed-create signal", () => {
  test("owner and member runtimes both say keyedCreateReplay: true, from the replay module itself", async () => {
    const { CREATE_OPERATION_SIGNAL } = await import("../verseArch/recipes/readerCreateReplay.js");
    expect(CREATE_OPERATION_SIGNAL).toEqual({ keyedCreateReplay: true });
    expect(Object.isFrozen(CREATE_OPERATION_SIGNAL)).toBe(true);
    const owner = await reader.getReaderRuntimeProjection({ verseId: 41, userId: 7 });
    const member = await reader.getReaderRuntimeProjection({ verseId: 41, userId: 8 });
    expect(owner.operations).toEqual({ keyedCreateReplay: true });
    expect(member.operations).toEqual({ keyedCreateReplay: true });
    // A projection copy: a caller cannot mutate the shared constant.
    owner.operations.keyedCreateReplay = false;
    expect(CREATE_OPERATION_SIGNAL.keyedCreateReplay).toBe(true);
  });
  test("the keyed create path the flag promises is the one the create handler runs", () => {
    const service = read("../verseArch/verseService.js");
    expect(service).toMatch(/readerCreateOperation\(/);
    expect(service).toMatch(/recoverReaderCreate\(/);
  });
});


describe("W24 Reader share capabilities use public authority without hiding owned content", () => {
  test.each(["private", "invite_only"])("%s parent: owner still reads, no archive share", async visibility => {
    mocks.verse.visibility = visibility;
    const runtime = await reader.getReaderRuntimeProjection({ verseId: 41, userId: 7 });
    expect(runtime.capabilities.canShare).toBe(false); expect(runtime.share).toBeNull();
  });
  test("authority dependency failure disables share without failing runtime", async () => {
    mocks.shareFails = true;
    expect((await reader.getReaderRuntimeProjection({ verseId: 41, userId: 7 })).capabilities.canShare).toBe(false);
  });
  test("list, detail and saved carry identical per-work decisions; public parent does not promote members/private works", async () => {
    mocks.memory.tables.rora_posts.push(workRow(501, {}), workRow(502, {}, { visibility: "members" }), workRow(503, {}, { visibility: "private" }),
      workRow(504, {}, { _moderation: { moderationState: "soft_hidden", viewerVisibility: "own_content" } }));
    mocks.shareDenied.add("504");
    mocks.memory.tables.saved_content.push(...[501, 502, 503, 504].map(id => ({ id, user_id: 7, content_id: String(id), content_type: "reader_work", source_verse_key: "verse:41", saved_at: "2026-11-04" })));
    const list = await reader.listReaderWorks({ verseId: 41, userId: 7 });
    const saved = await reader.listReaderSavedWorks({ verseId: 41, userId: 7 });
    expect(list.works).toHaveLength(4); expect(saved.works).toHaveLength(4);
    for (const id of [501, 502, 503, 504]) {
      const detail = await reader.getReaderWorkProjection({ verseId: 41, userId: 7, workId: id });
      for (const projected of [detail, list.works.find(w => w.id === String(id)), saved.works.find(w => w.id === String(id))]) {
        expect(projected.capabilities.canShare).toBe(id === 501);
        expect(projected.reader.title).toBe(`Work ${id}`);
        expect(projected.share).toEqual(id === 501 ? { type: "verse-post", id: "501", url: "https://rorasocial.example/s/verse-post/501/work" } : null);
      }
    }
  });
  test("mutation projection never invents public authority from a raw write echo", () => {
    const result = reader.projectReaderWork(workRow(501, {}));
    expect(result.capabilities.canShare).toBe(false); expect(result.share).toBeNull();
    expect(result.reader.title).toBe("Work 501");
  });
});
