// Discovery Loop Recipe Phase 4 — Resource Pack contract (backend, PURE + service).
// ----------------------------------------------------------------------------
// Focused contract for the `discovery-loop-starter-kit` official Resource Pack.
// The pack adds NO new scope, NO new share type, NO new table, NO video type, NO
// signed-URL/file bytes — it reuses the existing Cross-Verse Resource Pack system
// (XR-R1/R2): a member-visible, verse.library-only starter kit (three text guides
// + one placeholder guidance link) compatible with media_social / discovery_loop.
// This test drives the SAME in-memory fake supabase client the core pack contract
// uses (via the `db = supabase` seam) so a real preview/import/rollback runs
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

const SLUG = "discovery-loop-starter-kit";
const REQUIRED_ITEM_KEYS = [
  "loop-posting-guide", "prompt-ideas", "source-credit-checklist", "signal-room-rules",
];
const BANNED = [
  "for you", "personalize", "personalized", "adaptive", "learns from you", "ai feed",
  "tailored to you", "based on your taste", "recommendation brain",
];
function hasBanned(str) {
  const s = String(str || "").toLowerCase();
  return BANNED.some((b) => s.includes(b));
}

// ════════════════════════════════════════════════════════════════════════════
// Registry identity + item shape (pure)
// ════════════════════════════════════════════════════════════════════════════
const pack = registry.getPack(SLUG);
assert("[registry] discovery-loop-starter-kit exists + active", !!pack && pack.status === "active");
assert("[registry] slug matches exactly", pack?.slug === SLUG);
assert("[registry] title is 'Discovery Loop Starter Kit'", pack?.title === "Discovery Loop Starter Kit");
assert("[registry] compatible archetype = media_social", pack?.compatibleArchetypes?.length === 1 && pack.compatibleArchetypes[0] === "media_social");
assert("[registry] compatible recipe = discovery_loop", pack?.compatibleRecipeKeys?.length === 1 && pack.compatibleRecipeKeys[0] === "discovery_loop");
assert("[registry] version is semver 1.0.0", pack?.version === "1.0.0");

assert("[items] four items", (pack?.items || []).length === 4);
assert("[items] uses only existing Resource Core types (text|link) — NO video/file/image/pdf",
  (pack?.items || []).every((it) => it.resourceType === "text" || it.resourceType === "link"));
assert("[items] NO video resource type anywhere", (pack?.items || []).every((it) => it.resourceType !== "video"));
assert("[items] every placement resolves to verse.library only", (pack?.items || []).every((it) =>
  Array.isArray(it.placements) && it.placements.length === 1 && it.placements[0].intent === "verse.library"));
assert("[items] no item carries an asset (no signed-URL/file bytes)", (pack?.items || []).every((it) => it.asset == null));
assert("[items] no private-by-default (owner_only) items — members visibility", (pack?.items || []).every((it) => it.visibility === "members"));
assert("[items] required item keys all present", (() => {
  const keys = new Set((pack?.items || []).map((it) => it.key));
  return REQUIRED_ITEM_KEYS.every((k) => keys.has(k));
})());
assert("[items] item keys are unique", (() => {
  const keys = (pack?.items || []).map((it) => it.key);
  return new Set(keys).size === keys.length;
})());
assert("[items] the one link item carries a url; text items carry a body", (pack?.items || []).every((it) =>
  it.resourceType === "link" ? (typeof it.url === "string" && it.url.trim().length > 0)
    : (typeof it.body === "string" && it.body.trim().length > 0)));
assert("[scope] verse.library intent maps to scope_type verse / scope_id null (no new scope)",
  schemas.PLACEMENT_INTENTS.includes("verse.library"));

// The pack must re-validate through the same schema the registry loader uses.
assert("[schema] pack re-validates through validatePackDefinition", schemas.validatePackDefinition(pack).ok === true);

// ── Copy honesty (no forbidden adaptive/personalization copy) ────────────────
assert("[honesty] no forbidden copy in the pack title/description",
  !hasBanned(pack?.title) && !hasBanned(pack?.description));
assert("[honesty] no forbidden copy in any item title/description/body/url",
  (pack?.items || []).every((it) => !hasBanned(it.title) && !hasBanned(it.description) && !hasBanned(it.body) && !hasBanned(it.url)));

// ════════════════════════════════════════════════════════════════════════════
// Compatibility policy (pure)
// ════════════════════════════════════════════════════════════════════════════
assert("[compat] compatible with media_social.discovery_loop",
  resolver.evaluatePackCompatibility(pack, { archetypeKey: "media_social", recipeKey: "discovery_loop" }).compatible === true);
assert("[compat] INCOMPATIBLE with collection_atlas",
  resolver.evaluatePackCompatibility(pack, { archetypeKey: "boards_collections", recipeKey: "collection_atlas" }).compatible === false);
assert("[compat] INCOMPATIBLE with a recipe-less verse",
  resolver.evaluatePackCompatibility(pack, { archetypeKey: null, recipeKey: null }).compatible === false);

// ════════════════════════════════════════════════════════════════════════════
// Real preview / import / rollback through the EXISTING pack service (in-memory db)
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

function seedLoopWorld() {
  return makeMemoryDb({
    verses: [{ verse_id: 800, slug: "signal", visibility: "public", owner_user_id: 80 }],
    verse_memberships: [
      { id: 1, verse_id: 800, user_id: 80, role: "owner", subaccount_id: 8000, status: "active" },
      { id: 2, verse_id: 800, user_id: 81, role: "member", subaccount_id: 8001, status: "active" },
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
  Number(verseId) === 800 ? { archetypeKey: "media_social", recipeKey: "discovery_loop" } : { archetypeKey: null, recipeKey: null };

const OWNER = { verseId: 800, userId: 80 };
const MEMBER = { verseId: 800, userId: 81 };

await assertAsync("[preview] resolves into verse.library only (verse scope, null scope_id)", async () => {
  const db = seedLoopWorld();
  const r = await packService.previewResourcePack(OWNER, SLUG, {}, db);
  return r.ok && r.compatible === true && r.canImport === true
    && r.resolvedPlacements.length === 4
    && r.resolvedPlacements.every((p) => p.scopeType === "verse" && p.scopeId == null);
});

await assertAsync("[import] owner imports the kit — 4 local resources (3 text + 1 link) into verse.library", async () => {
  const db = seedLoopWorld();
  const r = await packService.importResourcePack(OWNER, SLUG, {}, db);
  if (!r.ok || r.alreadyImported) return false;
  const rows = db._tables.verse_resources.filter((x) => x.verse_id === 800);
  const links = db._tables.verse_resource_links.filter((x) => x.verse_id === 800);
  const texts = rows.filter((x) => x.resource_type === "text");
  const linkRes = rows.filter((x) => x.resource_type === "link");
  return r.createdResources.length === 4
    && rows.length === 4
    && texts.length === 3 && linkRes.length === 1
    && rows.every((x) => x.visibility === "members")
    && links.length === 4
    && links.every((l) => l.scope_type === "verse" && l.scope_id == null)
    && r.importRun.status === "completed";
});

await assertAsync("[import] provenance stamped (source_pack_slug) so import is auditable", async () => {
  const db = seedLoopWorld();
  const r = await packService.importResourcePack(OWNER, SLUG, {}, db);
  return r.createdResources.every((res) => {
    const prov = res.metadata?.provenance;
    return prov && prov.source_type === "resource_pack" && prov.source_pack_slug === SLUG
      && prov.source_pack_version === "1.0.0" && !!prov.source_pack_item_key && !!prov.import_run_id;
  });
});

await assertAsync("[import] member CANNOT import (FORBIDDEN — owner-only)", async () => {
  const db = seedLoopWorld();
  const r = await packService.importResourcePack(MEMBER, SLUG, {}, db);
  return r.ok === false && r.code === "FORBIDDEN";
});

await assertAsync("[dup/rollback] a second import is blocked (alreadyImported, no new rows)", async () => {
  const db = seedLoopWorld();
  await packService.importResourcePack(OWNER, SLUG, {}, db);
  const before = db._tables.verse_resources.length;
  const second = await packService.importResourcePack(OWNER, SLUG, {}, db);
  const after = db._tables.verse_resources.length;
  return second.ok && second.alreadyImported === true && before === after;
});

await assertAsync("[normal] imported kit rows appear in the Resource Library list (owner)", async () => {
  const db = seedLoopWorld();
  await packService.importResourcePack(OWNER, SLUG, {}, db);
  const list = await resourceService.listResources(OWNER, {}, db);
  return list.ok && list.resources.length === 4;
});

await assertAsync("[normal] members visibility — kit rows are visible to members (not private-by-default)", async () => {
  const db = seedLoopWorld();
  await packService.importResourcePack(OWNER, SLUG, {}, db);
  const list = await resourceService.listResources(MEMBER, {}, db);
  return list.ok && list.resources.length === 4;
});

// ─── Summary ────────────────────────────────────────────────────────────────
const total = passed + failed;
if (failures.length) console.log(failures.join("\n"));
console.log(`Discovery Loop Resource Pack (Phase 4) contract — ${passed}/${total} passed`);
if (failed > 0) process.exit(1);
