// CROSS-VERSE RESOURCE PACKS — XR-R1 Backend Contract Test
// ----------------------------------------------------------------------------
// Backend-only contract for the official link/text Resource Pack import layer
// (parking2 §21). Drives the resource-pack service orchestration against the
// same in-memory fake supabase client used by the Resource Core contracts
// (injected via the `db = supabase` seam). The recipe-instance resolver +
// owner-audit writer on the REUSED Resource Core service are overridden via its
// `__deps` seam, and the resource-pack recipe-identity resolver is overridden via
// the pack service `__deps` seam, so the run is deterministic and network-free.
//
// Proves: registry validates, item/type/key rules reject bad packs, compatibility
// filters by recipe, placement intents resolve (verse.library / open_hours.main /
// hearth.main) and warn when unresolvable (active_cadence / channel.default),
// manager-only import, unknown/version-mismatch rejection, duplicate completed
// import blocked, failed run does not block retry, imported rows are LOCAL with
// provenance + correct scopes, imported resources report + remove/restore
// normally, and library_only places into the Verse Library only.

process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";

const registry = await import("../verseArch/resourcePacks/resourcePackRegistry.js");
const schemas = await import("../verseArch/resourcePacks/resourcePackSchemas.js");
const resolver = await import("../verseArch/resourcePacks/resourcePackPlacementResolver.js");
const packService = await import("../verseArch/resourcePacks/resourcePackService.js");
const resourceService = await import("../verseArch/resources/verseResourceService.js");
const { verseModerationReportCreateSchema } = await import("../verseArch/schemas/verseModerationReportCreateSchema.js");

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}
async function assertAsync(label, fn) {
  try { assert(label, await fn()); }
  catch (err) { failed += 1; failures.push(`✗ ${label} — threw: ${err?.message || err}`); }
}

// ─── In-memory fake supabase client (mirrors hybridClubResourceAdaptersContract) ─
function makeMemoryDb(seed = {}) {
  const tables = {};
  for (const [k, v] of Object.entries(seed)) tables[k] = v.map((r) => ({ ...r }));
  const ensure = (t) => (tables[t] ||= []);
  let counter = 0;

  class Query {
    constructor(table) {
      this.table = table; this.filters = []; this.orFilter = null;
      this._action = "select"; this._payload = null; this._head = false;
      this._order = []; this._limit = null;
    }
    select(_cols, opts) { if (opts && opts.head) this._head = true; return this; }
    insert(rows) { this._action = "insert"; this._payload = Array.isArray(rows) ? rows : [rows]; return this; }
    update(patch) { this._action = "update"; this._payload = patch; return this; }
    delete() { this._action = "delete"; return this; }
    eq(col, val) { this.filters.push({ type: "eq", col, val }); return this; }
    in(col, vals) { this.filters.push({ type: "in", col, vals }); return this; }
    is(col, val) { this.filters.push({ type: "is", col, val }); return this; }
    // VERSE-B6S2 CP-03: the library list's managed-image exclusion,
    // .not("metadata", "cs", '{"authority":"…"}') (PostgREST not.cs).
    not(col, op, val) {
      if (op !== "cs") throw new Error(`fake db: unsupported not(${op})`);
      this.filters.push({ type: "notcs", col, val: typeof val === "string" ? JSON.parse(val) : val });
      return this;
    }
    or(str) { this.orFilter = str; return this; }
    ilike() { return this; }
    order(col, opts) { this._order.push({ col, asc: !opts || opts.ascending !== false }); return this; }
    limit(n) { this._limit = n; return this; }
    _match(row) {
      for (const f of this.filters) {
        if (f.type === "eq") { if (String(row[f.col]) !== String(f.val)) return false; }
        else if (f.type === "in") { if (!f.vals.map(String).includes(String(row[f.col]))) return false; }
        else if (f.type === "is") { if (f.val === null && row[f.col] != null) return false; }
        else if (f.type === "notcs") {
          const actual = row[f.col];
          if (actual && typeof actual === "object"
            && Object.entries(f.val).every(([key, value]) => actual[key] === value)) return false;
        }
      }
      return true;
    }
    _run() {
      const t = ensure(this.table);
      if (this._action === "insert") {
        const nowIso = new Date().toISOString();
        const inserted = this._payload.map((r) => ({ created_at: nowIso, updated_at: nowIso, metadata: {}, ...r, id: r.id || `${this.table}-${++counter}` }));
        t.push(...inserted.map((r) => ({ ...r })));
        return { rows: inserted };
      }
      let matched = t.filter((r) => this._match(r));
      if (this._action === "update") { for (const r of matched) Object.assign(r, this._payload); return { rows: matched.map((r) => ({ ...r })) }; }
      if (this._action === "delete") { const ids = new Set(matched.map((r) => r.id)); tables[this.table] = t.filter((r) => !ids.has(r.id)); return { rows: matched.map((r) => ({ ...r })) }; }
      for (const o of [...this._order].reverse()) {
        matched.sort((a, b) => { const av = a[o.col], bv = b[o.col]; if (av === bv) return 0; const cmp = av > bv ? 1 : -1; return o.asc ? cmp : -cmp; });
      }
      if (this._limit != null) matched = matched.slice(0, this._limit);
      return { rows: matched.map((r) => ({ ...r })), count: matched.length };
    }
    maybeSingle() { const { rows } = this._run(); return Promise.resolve({ data: rows[0] ?? null, error: null }); }
    single() { const { rows } = this._run(); if (!rows[0]) return Promise.resolve({ data: null, error: { code: "PGRST116", message: "no rows" } }); return Promise.resolve({ data: rows[0], error: null }); }
    then(resolve, reject) { const { rows, count } = this._run(); const result = this._head ? { data: null, error: null, count: count ?? rows.length } : { data: rows, error: null, count }; return Promise.resolve(result).then(resolve, reject); }
  }
  return { rpc: async (name) => { if (name !== "lifecycle_hidden_subjects") throw new Error("unexpected RPC"); return { data: [], error: null }; }, from: (t) => new Query(t), _tables: tables };
}

// Recipe identity per verse (overrides the pack service's resolver seam).
const RECIPE_BY_VERSE = {
  100: { archetypeKey: "hybrid_club", recipeKey: "open_hours" },
  300: { archetypeKey: "hybrid_club", recipeKey: "hearth" },
  400: { archetypeKey: null, recipeKey: "channel_hub" },
  500: { archetypeKey: null, recipeKey: null }, // generic verse
  600: { archetypeKey: "editorial_journal", recipeKey: "reader" },
};

function seedWorld({ withCadence = true, withChannel = true } = {}) {
  return makeMemoryDb({
    verses: [
      { verse_id: 100, slug: "oh", visibility: "private", owner_user_id: 10 },
      { verse_id: 300, slug: "hearth", visibility: "private", owner_user_id: 30 },
      { verse_id: 400, slug: "channels", visibility: "private", owner_user_id: 40 },
      { verse_id: 500, slug: "generic", visibility: "private", owner_user_id: 50 },
      { verse_id: 600, slug: "reader", visibility: "private", owner_user_id: 60 },
    ],
    verse_memberships: [
      { id: 1, verse_id: 100, user_id: 10, role: "owner", subaccount_id: 1000, status: "active" },
      { id: 2, verse_id: 100, user_id: 11, role: "member", subaccount_id: 1001, status: "active" },
      { id: 3, verse_id: 300, user_id: 30, role: "owner", subaccount_id: 3000, status: "active" },
      { id: 4, verse_id: 400, user_id: 40, role: "owner", subaccount_id: 4000, status: "active" },
      { id: 5, verse_id: 500, user_id: 50, role: "owner", subaccount_id: 5000, status: "active" },
      { id: 6, verse_id: 600, user_id: 60, role: "owner", subaccount_id: 6000, status: "active" },
    ],
    verse_cadences: withCadence ? [{ id: "cad-1", verse_id: 100, status: "active" }] : [],
    verse_chat_channels: withChannel ? [{ id: "ch-1", verse_id: 400, slug: "general", name: "General", status: "active", sort_index: 0, created_at: "2026-01-01" }] : [],
    verse_resources: [],
    verse_resource_links: [],
    verse_resource_import_runs: [],
  });
}

// Deterministic, network-free Resource Core reuse.
resourceService.__deps.resolveRecipeInstance = async () => null;
const auditLog = [];
resourceService.__deps.recordAudit = async (ev) => { auditLog.push(ev); return { id: `audit-${auditLog.length}` }; };
packService.__deps.resolveRecipeIdentity = async (verseId) => RECIPE_BY_VERSE[Number(verseId)] || { archetypeKey: null, recipeKey: null };

// Fake storage seam so file-backed pack items (XR-R2) never touch the network.
// Honors the visibility-driven access mode the way the real upload does.
let uploadCount = 0;
resourceService.__deps.uploadResourceObject = async ({ file, accessMode = "private", verseId = null }) => {
  uploadCount += 1;
  const mode = accessMode === "public" ? "public" : "private";
  return {
    storage_bucket: mode === "public" ? "rora-media" : "rora-resource-private",
    storage_object_key: `verse/${verseId}/resources/imports/fake-${uploadCount}-${file.originalname}`,
    storage_public_url: mode === "public" ? `https://pub.example/${uploadCount}` : null,
    storage_access_mode: mode,
    mime_type: file?.mimetype || null,
    size_bytes: Number.isFinite(file?.size) ? file.size : null,
    original_filename: file?.originalname || null,
  };
};

const OWNER_OH = { verseId: 100, userId: 10 };
const MEMBER_OH = { verseId: 100, userId: 11 };
const OWNER_HEARTH = { verseId: 300, userId: 30 };
const OWNER_CHANNEL = { verseId: 400, userId: 40 };
const OWNER_GENERIC = { verseId: 500, userId: 50 };
const OWNER_READER = { verseId: 600, userId: 60 };

// ════════════════════════════════════════════════════════════════════════════
// Registry + schema validation
// ════════════════════════════════════════════════════════════════════════════
assert("[registry] loads + validates 8 official packs", registry.listPacks().length === 8);
assert("[registry] getPack resolves an active pack by slug", registry.getPack("open-hours-host-kit")?.version === "1.0.0");
assert("[registry] getPack resolves Discovery Loop starter kit", registry.getPack("discovery-loop-starter-kit")?.version === "1.0.0");
assert("[registry] getPack resolves Reader starter kit", registry.getPack("reader-reference-starter-kit")?.version === "1.0.0");
assert("[registry] getPack resolves Showcase Wall starter kit", registry.getPack("showcase-wall-starter-kit")?.version === "1.0.0");
assert("[registry] Showcase Wall starter kit is text-only + verse.library-only", (() => {
  const pack = registry.getPack("showcase-wall-starter-kit");
  if (!pack || pack.items.length !== 7) return false;
  return pack.items.every((it) => it.resourceType === "text"
    && Array.isArray(it.placements) && it.placements.length === 1
    && it.placements[0].intent === "verse.library");
})());
assert("[registry] getPack resolves Collection Atlas starter kit", registry.getPack("collection-atlas-starter-kit")?.version === "1.0.0");
assert("[registry] Collection Atlas starter kit is text-only + verse.library-only + owner_only", (() => {
  const pack = registry.getPack("collection-atlas-starter-kit");
  if (!pack || pack.items.length !== 7) return false;
  return pack.items.every((it) => it.resourceType === "text"
    && it.visibility === "owner_only"
    && Array.isArray(it.placements) && it.placements.length === 1
    && it.placements[0].intent === "verse.library");
})());
assert("[registry] Collection Atlas starter kit targets boards_collections / collection_atlas", (() => {
  const pack = registry.getPack("collection-atlas-starter-kit");
  return pack?.compatibleArchetypes?.includes("boards_collections")
    && pack?.compatibleRecipeKeys?.includes("collection_atlas");
})());
assert("[registry] Collection Atlas starter kit carries the required item keys", (() => {
  const pack = registry.getPack("collection-atlas-starter-kit");
  const keys = new Set((pack?.items || []).map((it) => it.key));
  return ["atlas-brief-template", "section-plan-template", "source-log-template",
    "credit-rights-checklist", "first-entry-checklist", "saved-import-notes"].every((k) => keys.has(k));
})());
assert("[registry] getPack rejects a version mismatch", registry.getPack("open-hours-host-kit", "9.9.9") === null);
assert("[registry] every pack has at least one item", registry.listPacks().every((p) => p.items.length >= 1));

assert("[schema] duplicate item keys rejected", schemas.validatePackDefinition({
  slug: "dup", version: "1.0.0", title: "Dup", description: "x", status: "active", sourceType: "official",
  compatibleArchetypes: [], compatibleRecipeKeys: ["*"],
  items: [
    { key: "a", resourceType: "text", title: "A", body: "b", visibility: "members", placements: [{ intent: "verse.library" }] },
    { key: "a", resourceType: "text", title: "A2", body: "b2", visibility: "members", placements: [{ intent: "verse.library" }] },
  ],
}).ok === false);

assert("[schema] file item WITHOUT an asset rejected (XR-R2 requires asset)", schemas.validatePackDefinition({
  slug: "file-pack", version: "1.0.0", title: "Files", description: "x", status: "active", sourceType: "official",
  compatibleArchetypes: [], compatibleRecipeKeys: ["*"],
  items: [{ key: "f", resourceType: "file", title: "F", visibility: "members", placements: [{ intent: "verse.library" }] }],
}).ok === false);

assert("[schema] file item WITH a valid asset accepted (XR-R2)", schemas.validatePackDefinition({
  slug: "file-pack", version: "1.0.0", title: "Files", description: "x", status: "active", sourceType: "official",
  compatibleArchetypes: [], compatibleRecipeKeys: ["*"],
  items: [{ key: "f", resourceType: "file", title: "F", visibility: "members",
    asset: { source: "repo", path: "generic/1.0.0/owner-onboarding-checklist.md", filename: "owner-onboarding-checklist.md", mimeType: "text/markdown" },
    placements: [{ intent: "verse.library" }] }],
}).ok === true);

assert("[schema] file item asset path traversal rejected", schemas.validatePackDefinition({
  slug: "trav", version: "1.0.0", title: "T", description: "x", status: "active", sourceType: "official",
  compatibleArchetypes: [], compatibleRecipeKeys: ["*"],
  items: [{ key: "f", resourceType: "file", title: "F", visibility: "members",
    asset: { source: "repo", path: "../../secrets/passwd", filename: "passwd", mimeType: "text/markdown" },
    placements: [{ intent: "verse.library" }] }],
}).ok === false);

assert("[schema] mismatched resourceType/mimeType rejected", schemas.validatePackDefinition({
  slug: "mm", version: "1.0.0", title: "M", description: "x", status: "active", sourceType: "official",
  compatibleArchetypes: [], compatibleRecipeKeys: ["*"],
  items: [{ key: "f", resourceType: "image", title: "F", visibility: "members",
    asset: { source: "repo", path: "x/1.0.0/a.pdf", filename: "a.pdf", mimeType: "application/pdf" },
    placements: [{ intent: "verse.library" }] }],
}).ok === false);

assert("[schema] link item carrying an asset rejected (mismatched shape)", schemas.validatePackDefinition({
  slug: "la", version: "1.0.0", title: "L", description: "x", status: "active", sourceType: "official",
  compatibleArchetypes: [], compatibleRecipeKeys: ["*"],
  items: [{ key: "l", resourceType: "link", title: "L", url: "https://x.test", visibility: "members",
    asset: { source: "repo", path: "a/1.0.0/a.md", filename: "a.md", mimeType: "text/markdown" },
    placements: [{ intent: "verse.library" }] }],
}).ok === false);

assert("[schema] text item without body rejected", schemas.validatePackDefinition({
  slug: "t", version: "1.0.0", title: "T", description: "x", status: "active", sourceType: "official",
  compatibleArchetypes: [], compatibleRecipeKeys: ["*"],
  items: [{ key: "t", resourceType: "text", title: "T", visibility: "members", placements: [{ intent: "verse.library" }] }],
}).ok === false);

assert("[schema] unknown placement intent rejected", schemas.validatePackDefinition({
  slug: "p", version: "1.0.0", title: "P", description: "x", status: "active", sourceType: "official",
  compatibleArchetypes: [], compatibleRecipeKeys: ["*"],
  items: [{ key: "p", resourceType: "link", title: "P", url: "https://x.test", visibility: "members", placements: [{ intent: "gallery.wall" }] }],
}).ok === false);

assert("[schema] channel.named:<slug> is a recognized intent", schemas.isKnownPlacementIntent("channel.named:general") === true
  && schemas.isKnownPlacementIntent("channel.named:") === false);

// ════════════════════════════════════════════════════════════════════════════
// Compatibility policy (pure)
// ════════════════════════════════════════════════════════════════════════════
// VERSE-B6S2 O10 (SR-PACK-GENERIC-01): the Verse Starter Kit names a chat
// community's features, so it is Channel Hub's; every recipe keeps a kit.
assert("[compat] the Verse Starter Kit is Channel Hub's: compatible with channel_hub only (O10)",
  resolver.evaluatePackCompatibility(registry.getPack("verse-starter-kit"), { archetypeKey: "chat_community", recipeKey: "channel_hub" }).compatible === true
  && resolver.evaluatePackCompatibility(registry.getPack("verse-starter-kit"), { archetypeKey: null, recipeKey: "channel_hub" }).compatible === true
  && ["reader", "showcase_wall", "hearth", "open_hours", "collection_atlas", "discovery_loop"].every((recipeKey) =>
    resolver.evaluatePackCompatibility(registry.getPack("verse-starter-kit"), { recipeKey }).compatible === false)
  && resolver.evaluatePackCompatibility(registry.getPack("verse-starter-kit"), { recipeKey: null }).compatible === false);
assert("[compat] O10 condition: every supported recipe keeps at least one compatible pack",
  [["editorial_journal", "reader"], ["gallery_showcase", "showcase_wall"], ["chat_community", "channel_hub"], ["hybrid_club", "hearth"],
    ["hybrid_club", "open_hours"], ["boards_collections", "collection_atlas"], ["media_social", "discovery_loop"]]
    .every(([archetypeKey, recipeKey]) => registry.listPacks().some((pack) => pack.status === "active"
      && resolver.evaluatePackCompatibility(pack, { archetypeKey, recipeKey }).compatible)));
assert("[compat] open_hours pack compatible with open_hours verse", resolver.evaluatePackCompatibility(registry.getPack("open-hours-host-kit"), { archetypeKey: "hybrid_club", recipeKey: "open_hours" }).compatible === true);
assert("[compat] open_hours pack INCOMPATIBLE with hearth verse", resolver.evaluatePackCompatibility(registry.getPack("open-hours-host-kit"), { archetypeKey: "hybrid_club", recipeKey: "hearth" }).compatible === false);
assert("[compat] reader pack compatible with editorial_journal.reader", resolver.evaluatePackCompatibility(registry.getPack("reader-reference-starter-kit"), { archetypeKey: "editorial_journal", recipeKey: "reader" }).compatible === true);
assert("[compat] reader pack INCOMPATIBLE with open_hours", resolver.evaluatePackCompatibility(registry.getPack("reader-reference-starter-kit"), { archetypeKey: "hybrid_club", recipeKey: "open_hours" }).compatible === false);
assert("[compat] showcase pack compatible with gallery_showcase.showcase_wall", resolver.evaluatePackCompatibility(registry.getPack("showcase-wall-starter-kit"), { archetypeKey: "gallery_showcase", recipeKey: "showcase_wall" }).compatible === true);
assert("[compat] showcase pack INCOMPATIBLE with reader", resolver.evaluatePackCompatibility(registry.getPack("showcase-wall-starter-kit"), { archetypeKey: "editorial_journal", recipeKey: "reader" }).compatible === false);
assert("[compat] collection atlas pack compatible with boards_collections.collection_atlas", resolver.evaluatePackCompatibility(registry.getPack("collection-atlas-starter-kit"), { archetypeKey: "boards_collections", recipeKey: "collection_atlas" }).compatible === true);
assert("[compat] collection atlas pack INCOMPATIBLE with showcase_wall", resolver.evaluatePackCompatibility(registry.getPack("collection-atlas-starter-kit"), { archetypeKey: "gallery_showcase", recipeKey: "showcase_wall" }).compatible === false);

// ════════════════════════════════════════════════════════════════════════════
// List
// ════════════════════════════════════════════════════════════════════════════
// VERSE-B6S2 owner O10 (compatible packs only): the list offers only the packs
// made for this recipe (or recipe-neutral ones) and counts the rest. Before O10
// it listed every pack and marked the mismatching ones incompatible.
await assertAsync("[list] manager lists only compatible packs (O10); the others are counted, never offered", async () => {
  const db = seedWorld();
  const r = await packService.listResourcePacks(OWNER_OH, db);
  if (!r.ok) return false;
  const oh = r.packs.find((p) => p.slug === "open-hours-host-kit");
  const hearth = r.packs.find((p) => p.slug === "hearth-room-starter-kit");
  const generic = r.packs.find((p) => p.slug === "verse-starter-kit");
  return oh.compatible === true && hearth === undefined && generic === undefined
    && r.packs.every((p) => p.compatible === true) && r.withheldIncompatible > 0
    && oh.itemCount === 5 && oh.alreadyImported === false;
});
await assertAsync("[list] member CANNOT list packs (FORBIDDEN)", async () => {
  const db = seedWorld();
  const r = await packService.listResourcePacks(MEMBER_OH, db);
  return r.ok === false && r.code === "FORBIDDEN";
});

// ════════════════════════════════════════════════════════════════════════════
// Preview — placement resolution + warnings
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[preview] resolves verse.library + open_hours.main for an OH verse", async () => {
  const db = seedWorld();
  const r = await packService.previewResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  if (!r.ok) return false;
  const hasLibrary = r.resolvedPlacements.some((p) => p.scopeType === "verse" && p.scopeId == null);
  const hasOH = r.resolvedPlacements.some((p) => p.scopeType === "open_hours" && p.scopeId === "main");
  return r.canImport === true && hasLibrary && hasOH;
});
await assertAsync("[preview] resolves open_hours.active_cadence when an active cadence exists", async () => {
  const db = seedWorld({ withCadence: true });
  const r = await packService.previewResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  return r.resolvedPlacements.some((p) => p.scopeType === "open_hours_cadence" && p.scopeId === "cad-1");
});
await assertAsync("[preview] WARNS for open_hours.active_cadence when no active cadence", async () => {
  const db = seedWorld({ withCadence: false });
  const r = await packService.previewResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  const cadenceUnresolved = r.unresolvedPlacements.some((p) => p.intent === "open_hours.active_cadence");
  return cadenceUnresolved && r.warnings.some((w) => /cadence/i.test(w));
});
await assertAsync("[preview] resolves hearth.main for a hearth verse", async () => {
  const db = seedWorld();
  const r = await packService.previewResourcePack(OWNER_HEARTH, "hearth-room-starter-kit", {}, db);
  return r.ok && r.resolvedPlacements.some((p) => p.scopeType === "hearth" && p.scopeId === "main");
});
await assertAsync("[preview] resolves channel.default when a live channel exists", async () => {
  const db = seedWorld({ withChannel: true });
  const r = await packService.previewResourcePack(OWNER_CHANNEL, "channel-hub-starter-kit", {}, db);
  return r.ok && r.resolvedPlacements.some((p) => p.scopeType === "channel" && p.scopeId === "ch-1");
});
await assertAsync("[preview] resolves Reader starter kit into verse.library only", async () => {
  const db = seedWorld();
  const r = await packService.previewResourcePack(OWNER_READER, "reader-reference-starter-kit", {}, db);
  return r.ok && r.compatible === true
    && r.resolvedPlacements.length === 4
    && r.resolvedPlacements.every((p) => p.scopeType === "verse" && p.scopeId == null);
});
await assertAsync("[preview] WARNS for channel.default when no live channel", async () => {
  const db = seedWorld({ withChannel: false });
  const r = await packService.previewResourcePack(OWNER_CHANNEL, "channel-hub-starter-kit", {}, db);
  return r.unresolvedPlacements.some((p) => p.intent === "channel.default") && r.warnings.some((w) => /channel/i.test(w));
});
await assertAsync("[preview] incompatible pack in default mode is NOT importable", async () => {
  const db = seedWorld();
  const r = await packService.previewResourcePack(OWNER_OH, "hearth-room-starter-kit", {}, db);
  return r.ok && r.compatible === false && r.canImport === false && !!r.blockedReason;
});
// O10: library_only is no longer an escape for another recipe's kit.
await assertAsync("[preview] incompatible pack in library_only mode is NOT importable either (O10)", async () => {
  const db = seedWorld();
  const r = await packService.previewResourcePack(OWNER_OH, "hearth-room-starter-kit", { mode: "library_only" }, db);
  return r.ok && r.compatible === false && r.canImport === false && !!r.blockedReason;
});
await assertAsync("[import] incompatible pack refused in library_only mode too (O10): PACK_INCOMPATIBLE, nothing written", async () => {
  const db = seedWorld();
  const before = JSON.stringify(db._tables);
  const r = await packService.importResourcePack(OWNER_OH, "hearth-room-starter-kit", { mode: "library_only" }, db);
  return r.ok === false && r.code === "PACK_INCOMPATIBLE" && JSON.stringify(db._tables) === before;
});
await assertAsync("[preview] unknown pack rejected", async () => {
  const db = seedWorld();
  const r = await packService.previewResourcePack(OWNER_OH, "no-such-pack", {}, db);
  return r.ok === false && r.code === "UNKNOWN_PACK";
});

// ════════════════════════════════════════════════════════════════════════════
// Import — happy path, local rows, provenance, scopes
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[import] manager imports OH pack — resources + links created locally", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  if (!r.ok || r.alreadyImported) return false;
  const allLocal = r.createdResources.every((res) => res.verseId === 100);
  const resourceRows = db._tables.verse_resources.filter((x) => x.verse_id === 100);
  const linkRows = db._tables.verse_resource_links.filter((x) => x.verse_id === 100);
  return r.createdResources.length === 5 && allLocal && resourceRows.length === 5 && linkRows.length > 0
    && r.importRun.status === "completed";
});
await assertAsync("[import] provenance metadata stamped on each imported resource", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  return r.createdResources.every((res) => {
    const prov = res.metadata?.provenance;
    return prov && prov.source_type === "resource_pack" && prov.source_pack_slug === "open-hours-host-kit"
      && prov.source_pack_version === "1.0.0" && !!prov.source_pack_item_key && !!prov.import_run_id;
  });
});
await assertAsync("[import] created links use correct scopes (verse null + open_hours/main)", async () => {
  const db = seedWorld();
  await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  const links = db._tables.verse_resource_links;
  const verseLinks = links.filter((l) => l.scope_type === "verse" && l.scope_id == null);
  const ohLinks = links.filter((l) => l.scope_type === "open_hours" && String(l.scope_id) === "main");
  const cadLinks = links.filter((l) => l.scope_type === "open_hours_cadence" && String(l.scope_id) === "cad-1");
  return verseLinks.length === 5 && ohLinks.length === 5 && cadLinks.length === 1;
});
await assertAsync("[import] member CANNOT import (FORBIDDEN)", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(MEMBER_OH, "open-hours-host-kit", {}, db);
  return r.ok === false && r.code === "FORBIDDEN";
});
await assertAsync("[import] incompatible pack blocked in default mode (PACK_INCOMPATIBLE)", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(OWNER_OH, "hearth-room-starter-kit", {}, db);
  return r.ok === false && r.code === "PACK_INCOMPATIBLE";
});
// O10: the Verse Starter Kit imports into a Channel Hub Verse (Library only) and
// is refused, with nothing written, for a recipe-less Verse.
await assertAsync("[import] the Verse Starter Kit imports into a Channel Hub verse (verse.library only)", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(OWNER_CHANNEL, "verse-starter-kit", {}, db);
  const links = db._tables.verse_resource_links.filter((l) => l.verse_id === 400 && l.resource_id && r.createdResources?.some((c) => String(c.id) === String(l.resource_id)));
  return r.ok && r.createdResources.length === 4 && links.length === 4 && links.every((l) => l.scope_type === "verse");
});
await assertAsync("[import] the Verse Starter Kit is refused for a recipe-less verse (O10): PACK_INCOMPATIBLE, nothing written", async () => {
  const db = seedWorld();
  const before = JSON.stringify(db._tables);
  const r = await packService.importResourcePack(OWNER_GENERIC, "verse-starter-kit", {}, db);
  return r.ok === false && r.code === "PACK_INCOMPATIBLE" && JSON.stringify(db._tables) === before;
});

// ════════════════════════════════════════════════════════════════════════════
// Duplicate / retry idempotency
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[dup] second completed import is blocked (alreadyImported, no new rows)", async () => {
  const db = seedWorld();
  const first = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  const countAfterFirst = db._tables.verse_resources.length;
  const second = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  const countAfterSecond = db._tables.verse_resources.length;
  return first.ok && second.ok && second.alreadyImported === true && countAfterFirst === countAfterSecond;
});
await assertAsync("[retry] a prior FAILED run does not block a fresh import", async () => {
  const db = seedWorld();
  db._tables.verse_resource_import_runs.push({
    id: "run-failed", target_verse_id: 100, source_type: "official_resource_pack",
    source_pack_slug: "open-hours-host-kit", source_pack_version: "1.0.0", status: "failed",
    summary: {}, created_at: "2026-01-01",
  });
  const r = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  return r.ok && r.alreadyImported === false && r.createdResources.length === 5;
});

// ════════════════════════════════════════════════════════════════════════════
// library_only mode
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[library_only] import places ONLY Verse Library links (no recipe scopes)", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", { mode: "library_only" }, db);
  const links = db._tables.verse_resource_links;
  return r.ok && links.length === 5 && links.every((l) => l.scope_type === "verse" && l.scope_id == null);
});

// ════════════════════════════════════════════════════════════════════════════
// Imported resources behave like normal Resource Core rows
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[normal] imported resources appear in the Resource Library list", async () => {
  const db = seedWorld();
  await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  const list = await resourceService.listResources(OWNER_OH, {}, db);
  return list.ok && list.resources.length === 5;
});
await assertAsync("[normal] imported resources appear on the Open Hours shelf for members", async () => {
  const db = seedWorld();
  await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  const shelf = await resourceService.listOpenHoursResources(MEMBER_OH, db);
  return shelf.ok && shelf.items.length === 5;
});
await assertAsync("[normal] an imported resource can be removed (moderation) then restored", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  const target = r.createdResources[0].id;
  await resourceService.moderateResource({ verseId: 100, resourceId: target, moderationStatus: "removed" }, db);
  const hidden = await resourceService.listResources(MEMBER_OH, {}, db);
  await resourceService.moderateResource({ verseId: 100, resourceId: target, moderationStatus: "clean" }, db);
  const shown = await resourceService.listResources(MEMBER_OH, {}, db);
  return hidden.resources.length === 4 && shown.resources.length === 5;
});
await assertAsync("[normal] an imported resource validates as a `resource` moderation report target", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  const target = r.createdResources[0].id;
  return verseModerationReportCreateSchema.safeParse({
    target_type: "resource", message_id: String(target), reason: "spam",
    context: { surface: "command_panel_resources", scope_type: "verse" },
  }).success === true;
});

// ════════════════════════════════════════════════════════════════════════════
// Import history
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[history] completed import shows in the import history", async () => {
  const db = seedWorld();
  await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  const hist = await packService.listResourceImports(OWNER_OH, db);
  return hist.ok && hist.imports.length === 1 && hist.imports[0].status === "completed"
    && hist.imports[0].sourcePackSlug === "open-hours-host-kit";
});

// ─── Summary ────────────────────────────────────────────────────────────────
const total = passed + failed;
if (failures.length) console.log(failures.join("\n"));
console.log(`Cross-Verse Resource Packs (XR-R1) contract — ${passed}/${total} passed`);
if (failed > 0) process.exit(1);
