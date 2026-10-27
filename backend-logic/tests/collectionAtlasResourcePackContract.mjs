// Collection Atlas Recipe Phase 4 — Resource Pack contract (backend, PURE + service).
// ----------------------------------------------------------------------------
// Focused contract for the `collection-atlas-starter-kit` official Resource Pack.
// The pack adds NO new scope, NO new share type, NO new table — it reuses the
// existing Cross-Verse Resource Pack system (XR-R1/R2): a text-only, owner_only,
// verse.library-only starter kit compatible with boards_collections /
// collection_atlas. This test drives the SAME in-memory fake supabase client the
// core pack contract uses (via the `db = supabase` seam) so a real import runs
// deterministically and network-free, proving the pack imports through the
// existing service (not a bespoke path).

process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";

const registry        = await import("../verseArch/resourcePacks/resourcePackRegistry.js");
const schemas         = await import("../verseArch/resourcePacks/resourcePackSchemas.js");
const resolver        = await import("../verseArch/resourcePacks/resourcePackPlacementResolver.js");
const packService     = await import("../verseArch/resourcePacks/resourcePackService.js");
const resourceService = await import("../verseArch/resources/verseResourceService.js");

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

const SLUG = "collection-atlas-starter-kit";
const REQUIRED_ITEM_KEYS = [
  "atlas-brief-template", "section-plan-template", "source-log-template",
  "credit-rights-checklist", "first-entry-checklist", "saved-import-notes",
];

// ════════════════════════════════════════════════════════════════════════════
// Registry identity + item shape (pure)
// ════════════════════════════════════════════════════════════════════════════
const pack = registry.getPack(SLUG);
assert("[registry] collection-atlas-starter-kit exists + active", !!pack && pack.status === "active");
assert("[registry] slug matches exactly", pack?.slug === SLUG);
assert("[registry] title is 'Collection Atlas Starter Kit'", pack?.title === "Collection Atlas Starter Kit");
assert("[registry] compatible archetype = boards_collections", pack?.compatibleArchetypes?.length === 1 && pack.compatibleArchetypes[0] === "boards_collections");
assert("[registry] compatible recipe = collection_atlas", pack?.compatibleRecipeKeys?.length === 1 && pack.compatibleRecipeKeys[0] === "collection_atlas");
assert("[registry] version is semver 1.0.0", pack?.version === "1.0.0");

assert("[items] every item is TEXT (no link/file/image/pdf for MVP)", (pack?.items || []).every((it) => it.resourceType === "text"));
assert("[items] every item is owner_only (default visibility)", (pack?.items || []).every((it) => it.visibility === "owner_only"));
assert("[items] every placement resolves to verse.library only", (pack?.items || []).every((it) =>
  Array.isArray(it.placements) && it.placements.length === 1 && it.placements[0].intent === "verse.library"));
assert("[items] no item carries an asset (text-only, no signed-URL bytes)", (pack?.items || []).every((it) => it.asset == null));
assert("[items] required item keys all present", (() => {
  const keys = new Set((pack?.items || []).map((it) => it.key));
  return REQUIRED_ITEM_KEYS.every((k) => keys.has(k));
})());
assert("[items] item keys are unique", (() => {
  const keys = (pack?.items || []).map((it) => it.key);
  return new Set(keys).size === keys.length;
})());
assert("[scope] verse.library intent maps to scope_type verse / scope_id null (no new scope)",
  schemas.PLACEMENT_INTENTS.includes("verse.library"));

// The pack must re-validate through the same schema the registry loader uses.
assert("[schema] pack re-validates through validatePackDefinition", schemas.validatePackDefinition(pack).ok === true);

// ════════════════════════════════════════════════════════════════════════════
// Compatibility policy (pure)
// ════════════════════════════════════════════════════════════════════════════
assert("[compat] compatible with boards_collections.collection_atlas",
  resolver.evaluatePackCompatibility(pack, { archetypeKey: "boards_collections", recipeKey: "collection_atlas" }).compatible === true);
assert("[compat] INCOMPATIBLE with showcase_wall",
  resolver.evaluatePackCompatibility(pack, { archetypeKey: "gallery_showcase", recipeKey: "showcase_wall" }).compatible === false);
assert("[compat] INCOMPATIBLE with a recipe-less verse",
  resolver.evaluatePackCompatibility(pack, { archetypeKey: null, recipeKey: null }).compatible === false);

// ════════════════════════════════════════════════════════════════════════════
// Real import through the EXISTING pack service (in-memory db seam)
// ════════════════════════════════════════════════════════════════════════════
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
  return { from: (t) => new Query(t), _tables: tables };
}

function seedAtlasWorld() {
  return makeMemoryDb({
    verses: [{ verse_id: 700, slug: "atlas", visibility: "private", owner_user_id: 70 }],
    verse_memberships: [
      { id: 1, verse_id: 700, user_id: 70, role: "owner", subaccount_id: 7000, status: "active" },
      { id: 2, verse_id: 700, user_id: 71, role: "member", subaccount_id: 7001, status: "active" },
    ],
    verse_resources: [],
    verse_resource_links: [],
    verse_resource_import_runs: [],
  });
}

// Deterministic, network-free reuse seams.
resourceService.__deps.resolveRecipeInstance = async () => null;
resourceService.__deps.recordAudit = async () => ({ id: "audit-1" });
packService.__deps.resolveRecipeIdentity = async (verseId) =>
  Number(verseId) === 700 ? { archetypeKey: "boards_collections", recipeKey: "collection_atlas" } : { archetypeKey: null, recipeKey: null };

const OWNER = { verseId: 700, userId: 70 };
const MEMBER = { verseId: 700, userId: 71 };

await assertAsync("[preview] resolves into verse.library only (verse scope, null scope_id)", async () => {
  const db = seedAtlasWorld();
  const r = await packService.previewResourcePack(OWNER, SLUG, {}, db);
  return r.ok && r.compatible === true && r.canImport === true
    && r.resolvedPlacements.length === 7
    && r.resolvedPlacements.every((p) => p.scopeType === "verse" && p.scopeId == null);
});

await assertAsync("[import] owner imports the kit — 7 local text resources into verse.library", async () => {
  const db = seedAtlasWorld();
  const r = await packService.importResourcePack(OWNER, SLUG, {}, db);
  if (!r.ok || r.alreadyImported) return false;
  const rows = db._tables.verse_resources.filter((x) => x.verse_id === 700);
  const links = db._tables.verse_resource_links.filter((x) => x.verse_id === 700);
  return r.createdResources.length === 7
    && rows.length === 7
    && rows.every((x) => x.resource_type === "text" && x.visibility === "owner_only")
    && links.length === 7
    && links.every((l) => l.scope_type === "verse" && l.scope_id == null)
    && r.importRun.status === "completed";
});

await assertAsync("[import] provenance stamped so the frontend can data-back import-starter-kit", async () => {
  const db = seedAtlasWorld();
  const r = await packService.importResourcePack(OWNER, SLUG, {}, db);
  return r.createdResources.every((res) => {
    const prov = res.metadata?.provenance;
    return prov && prov.source_type === "resource_pack" && prov.source_pack_slug === SLUG
      && prov.source_pack_version === "1.0.0" && !!prov.source_pack_item_key && !!prov.import_run_id;
  });
});

await assertAsync("[import] member CANNOT import (FORBIDDEN)", async () => {
  const db = seedAtlasWorld();
  const r = await packService.importResourcePack(MEMBER, SLUG, {}, db);
  return r.ok === false && r.code === "FORBIDDEN";
});

await assertAsync("[dup] a second import is blocked (alreadyImported, no new rows)", async () => {
  const db = seedAtlasWorld();
  await packService.importResourcePack(OWNER, SLUG, {}, db);
  const before = db._tables.verse_resources.length;
  const second = await packService.importResourcePack(OWNER, SLUG, {}, db);
  const after = db._tables.verse_resources.length;
  return second.ok && second.alreadyImported === true && before === after;
});

await assertAsync("[normal] imported kit rows appear in the Resource Library list (owner)", async () => {
  const db = seedAtlasWorld();
  await packService.importResourcePack(OWNER, SLUG, {}, db);
  const list = await resourceService.listResources(OWNER, {}, db);
  return list.ok && list.resources.length === 7;
});

await assertAsync("[normal] owner_only kit rows are hidden from members", async () => {
  const db = seedAtlasWorld();
  await packService.importResourcePack(OWNER, SLUG, {}, db);
  const list = await resourceService.listResources(MEMBER, {}, db);
  return list.ok && list.resources.length === 0;
});

// ─── Summary ────────────────────────────────────────────────────────────────
const total = passed + failed;
if (failures.length) console.log(failures.join("\n"));
console.log(`Collection Atlas Resource Pack (Phase 4) contract — ${passed}/${total} passed`);
if (failed > 0) process.exit(1);
