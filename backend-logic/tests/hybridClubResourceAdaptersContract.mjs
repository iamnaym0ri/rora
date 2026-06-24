// HYBRID CLUB RESOURCE ADAPTERS — HC-R2 Backend Contract Test
// ----------------------------------------------------------------------------
// Backend-only contract for the Open Hours + Hearth runtime resource adapters
// (parking2 §10). Consolidates the suggested openHoursResourcesContract /
// hearthResourcesContract / hybridClubResourceAdaptersContract coverage into one
// file. Drives the service orchestration against the same in-memory fake
// supabase client used by verseResourcesContract.mjs (injected via the
// `db = supabase` seam); the recipe-instance resolver + owner-audit writer are
// overridden via the service `__deps` seam so the run is deterministic and
// network-free. Proves: new scopes carry, cadence ownership fails closed, member
// visibility + removed-hiding hold per adapter, cadence cleanup removes only
// links, and report context validates with target_type "resource" (never
// resource_link).

process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";

const model = await import("../verseArch/resources/verseResourceModel.js");
const service = await import("../verseArch/resources/verseResourceService.js");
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

// ─── In-memory fake supabase client (mirrors verseResourcesContract.mjs) ─────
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
    or(str) { this.orFilter = str; return this; }
    ilike() { return this; }
    order(col, opts) { this._order.push({ col, asc: !opts || opts.ascending !== false }); return this; }
    limit(n) { this._limit = n; return this; }
    _match(row) {
      for (const f of this.filters) {
        if (f.type === "eq") { if (String(row[f.col]) !== String(f.val)) return false; }
        else if (f.type === "in") { if (!f.vals.map(String).includes(String(row[f.col]))) return false; }
        else if (f.type === "is") { if (f.val === null && row[f.col] != null) return false; }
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

function seedWorld() {
  return makeMemoryDb({
    verses: [
      { verse_id: 100, slug: "club", visibility: "private", owner_user_id: 10 },
      { verse_id: 200, slug: "other", visibility: "private", owner_user_id: 20 },
    ],
    verse_memberships: [
      { id: 1, verse_id: 100, user_id: 10, role: "owner", subaccount_id: 1000, status: "active" },
      { id: 2, verse_id: 100, user_id: 11, role: "member", subaccount_id: 1001, status: "active" },
      { id: 3, verse_id: 200, user_id: 20, role: "owner", subaccount_id: 2000, status: "active" },
    ],
    verse_cadences: [
      { id: "cad-1", verse_id: 100, status: "active" },
      { id: "cad-x", verse_id: 200, status: "active" }, // belongs to ANOTHER verse
    ],
    verse_resources: [],
    verse_resource_links: [],
  });
}

service.__deps.resolveRecipeInstance = async () => null;
const auditLog = [];
service.__deps.recordAudit = async (ev) => { auditLog.push(ev); return { id: `audit-${auditLog.length}` }; };

const OWNER = { verseId: 100, userId: 10 };
const MEMBER = { verseId: 100, userId: 11 };

// ════════════════════════════════════════════════════════════════════════════
// Core scope regression — adapters carry the new scopes; unknown rejected
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[core] listScopeResources accepts open_hours/main", async () => {
  const db = seedWorld();
  const r = await service.listScopeResources(OWNER, "open_hours", "main", db);
  return r.ok === true && r.scope.scopeType === "open_hours" && r.scope.scopeId === "main";
});
await assertAsync("[core] listScopeResources accepts hearth/main", async () => {
  const db = seedWorld();
  const r = await service.listScopeResources(OWNER, "hearth", "main", db);
  return r.ok === true && Array.isArray(r.items);
});
await assertAsync("[core] unknown adapter scope rejected (UNSUPPORTED_SCOPE)", async () => {
  const db = seedWorld();
  const r = await service.listScopeResources(OWNER, "hearth_pin_area", "main", db);
  return r.ok === false && r.code === "UNSUPPORTED_SCOPE";
});
await assertAsync("[core] open_hours requires a scope_id", async () => {
  const db = seedWorld();
  const r = await service.listScopeResources(OWNER, "open_hours", "", db);
  return r.ok === false && r.code === "SCOPE_ID_REQUIRED";
});

// ════════════════════════════════════════════════════════════════════════════
// Open Hours — global materials (open_hours/main)
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[OH] listOpenHoursResources reads open_hours/main", async () => {
  const db = seedWorld();
  const r = await service.listOpenHoursResources(OWNER, db);
  return r.ok === true && r.scope.scopeType === "open_hours" && r.scope.scopeId === "main";
});
await assertAsync("[OH] manager attaches a resource to Open Hours, member then sees it", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "host doc", url: "https://x.test", visibility: "members" }, db);
  const attach = await service.attachResource(OWNER, created.resource.id, { scope_type: "open_hours", scope_id: "main" }, db);
  const list = await service.listOpenHoursResources(MEMBER, db);
  return attach.ok && list.items.length === 1 && list.items[0].resource.id === created.resource.id;
});
await assertAsync("[OH] manager can detach a global Open Hours resource", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "doc", url: "https://x.test" }, db);
  const attach = await service.attachResource(OWNER, created.resource.id, { scope_type: "open_hours", scope_id: "main" }, db);
  const det = await service.detachResource(OWNER, created.resource.id, attach.link.id, db);
  const list = await service.listOpenHoursResources(OWNER, db);
  return det.ok && det.removed === 1 && list.items.length === 0;
});
await assertAsync("[OH] member CANNOT see an owner_only Open Hours resource", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "secret", url: "https://x.test", visibility: "owner_only" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "open_hours", scope_id: "main" }, db);
  const ownerList = await service.listOpenHoursResources(OWNER, db);
  const memberList = await service.listOpenHoursResources(MEMBER, db);
  return ownerList.items.length === 1 && memberList.items.length === 0;
});
await assertAsync("[OH] removed resource is hidden from the Open Hours shelf", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "doc", url: "https://x.test", visibility: "members" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "open_hours", scope_id: "main" }, db);
  await service.moderateResource({ verseId: 100, resourceId: created.resource.id, moderationStatus: "removed" }, db);
  const memberList = await service.listOpenHoursResources(MEMBER, db);
  return memberList.items.length === 0;
});

// ════════════════════════════════════════════════════════════════════════════
// Open Hours — cadence materials (open_hours_cadence/<cadenceId>) + validation
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[OH-cadence] model.getCadenceForVerse enforces the cross-verse fence", async () => {
  const db = seedWorld();
  const own = await model.getCadenceForVerse({ cadenceId: "cad-1", verseId: 100 }, db);
  const foreign = await model.getCadenceForVerse({ cadenceId: "cad-x", verseId: 100 }, db);
  return own?.id === "cad-1" && foreign === null;
});
await assertAsync("[OH-cadence] list validates cadence belongs to verse (valid → ok)", async () => {
  const db = seedWorld();
  const r = await service.listOpenHoursCadenceResources(OWNER, "cad-1", db);
  return r.ok === true && r.scope.scopeType === "open_hours_cadence" && r.scope.scopeId === "cad-1";
});
await assertAsync("[OH-cadence] list FAILS CLOSED for a foreign cadence", async () => {
  const db = seedWorld();
  const r = await service.listOpenHoursCadenceResources(OWNER, "cad-x", db); // cad-x is verse 200's
  return r.ok === false && r.code === "CADENCE_NOT_FOUND" && r.httpStatus === 404;
});
await assertAsync("[OH-cadence] list FAILS CLOSED for a nonexistent cadence", async () => {
  const db = seedWorld();
  const r = await service.listOpenHoursCadenceResources(OWNER, "cad-nope", db);
  return r.ok === false && r.code === "CADENCE_NOT_FOUND";
});
await assertAsync("[OH-cadence] manager attaches after validation; member then sees it", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "ritual sheet", url: "https://x.test", visibility: "members" }, db);
  const attach = await service.attachOpenHoursCadenceResource(OWNER, created.resource.id, "cad-1", {}, db);
  const list = await service.listOpenHoursCadenceResources(MEMBER, "cad-1", db);
  return attach.ok && attach.link.scopeType === "open_hours_cadence" && attach.link.scopeId === "cad-1" && list.items.length === 1;
});
await assertAsync("[OH-cadence] attach to a FOREIGN cadence is rejected (no dangling link)", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  const attach = await service.attachOpenHoursCadenceResource(OWNER, created.resource.id, "cad-x", {}, db);
  const links = db._tables.verse_resource_links.filter((l) => l.scope_type === "open_hours_cadence");
  return attach.ok === false && attach.code === "CADENCE_NOT_FOUND" && links.length === 0;
});
await assertAsync("[OH-cadence] a member cannot attach (manager-only)", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  const attach = await service.attachOpenHoursCadenceResource(MEMBER, created.resource.id, "cad-1", {}, db);
  return attach.ok === false && attach.code === "FORBIDDEN";
});
await assertAsync("[OH-cadence] cleanup removes ONLY the cadence links; the resource row stays", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  await service.attachOpenHoursCadenceResource(OWNER, created.resource.id, "cad-1", {}, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "verse" }, db); // unrelated link survives
  const cleanup = await service.removeOpenHoursCadenceResourceLinks({ verseId: 100, cadenceId: "cad-1", db });
  const cadenceList = await service.listOpenHoursCadenceResources(OWNER, "cad-1", db);
  const stillExists = await service.getResource(OWNER, created.resource.id, db);
  const verseLinks = db._tables.verse_resource_links.filter((l) => l.scope_type === "verse");
  return cleanup.ok && cleanup.removed === 1 && cadenceList.items.length === 0 && stillExists.ok === true && verseLinks.length === 1;
});
await assertAsync("[OH-cadence] cleanup is idempotent", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  await service.attachOpenHoursCadenceResource(OWNER, created.resource.id, "cad-1", {}, db);
  const first = await service.removeOpenHoursCadenceResourceLinks({ verseId: 100, cadenceId: "cad-1", db });
  const second = await service.removeOpenHoursCadenceResourceLinks({ verseId: 100, cadenceId: "cad-1", db });
  return first.removed === 1 && second.removed === 0;
});

// ════════════════════════════════════════════════════════════════════════════
// Hearth — room materials (hearth/main)
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[Hearth] listHearthResources reads hearth/main", async () => {
  const db = seedWorld();
  const r = await service.listHearthResources(OWNER, db);
  return r.ok === true && r.scope.scopeType === "hearth" && r.scope.scopeId === "main";
});
await assertAsync("[Hearth] manager attaches a resource, member then sees it", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "room ref", url: "https://x.test", visibility: "members" }, db);
  const attach = await service.attachResource(OWNER, created.resource.id, { scope_type: "hearth", scope_id: "main" }, db);
  const list = await service.listHearthResources(MEMBER, db);
  return attach.ok && list.items.length === 1;
});
await assertAsync("[Hearth] manager can detach a Hearth resource", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "ref", url: "https://x.test" }, db);
  const attach = await service.attachResource(OWNER, created.resource.id, { scope_type: "hearth", scope_id: "main" }, db);
  const det = await service.detachResource(OWNER, created.resource.id, attach.link.id, db);
  const list = await service.listHearthResources(OWNER, db);
  return det.ok && list.items.length === 0;
});
await assertAsync("[Hearth] member CANNOT see an owner_only Hearth resource", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "secret", url: "https://x.test", visibility: "owner_only" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "hearth", scope_id: "main" }, db);
  const memberList = await service.listHearthResources(MEMBER, db);
  return memberList.items.length === 0;
});
await assertAsync("[Hearth] removed resource is hidden from the Hearth shelf", async () => {
  const db = seedWorld();
  const created = await service.createLinkResource(OWNER, { title: "ref", url: "https://x.test", visibility: "members" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "hearth", scope_id: "main" }, db);
  await service.moderateResource({ verseId: 100, resourceId: created.resource.id, moderationStatus: "removed" }, db);
  const memberList = await service.listHearthResources(MEMBER, db);
  return memberList.items.length === 0;
});

// ════════════════════════════════════════════════════════════════════════════
// Reporting — target is `resource`, recipe scopes validate, never resource_link
// ════════════════════════════════════════════════════════════════════════════
assert("[report] open_hours report context validates", verseModerationReportCreateSchema.safeParse({
  target_type: "resource", message_id: "res-1", reason: "spam",
  context: { surface: "open_hours_resources", scope_type: "open_hours", scope_id: "main", link_id: "lnk-1", recipe_key: "open_hours" },
}).success === true);
assert("[report] open_hours_cadence report context (with cadence_id) validates", verseModerationReportCreateSchema.safeParse({
  target_type: "resource", message_id: "res-1", reason: "spam",
  context: { surface: "open_hours_cadence_resources", scope_type: "open_hours_cadence", scope_id: "cad-1", cadence_id: "cad-1", link_id: "lnk-1", recipe_key: "open_hours" },
}).success === true);
assert("[report] hearth report context validates", verseModerationReportCreateSchema.safeParse({
  target_type: "resource", message_id: "res-1", reason: "spam",
  context: { surface: "hearth_resources", scope_type: "hearth", scope_id: "main", link_id: "lnk-1", recipe_key: "hearth" },
}).success === true);
assert("[report] resource_link is NOT a valid moderation target", verseModerationReportCreateSchema.safeParse({
  target_type: "resource_link", message_id: "lnk-1", reason: "spam",
}).success === false);

// ─── Summary ────────────────────────────────────────────────────────────────
const total = passed + failed;
if (failures.length) console.log(failures.join("\n"));
console.log(`Hybrid Club resource adapters (HC-R2) contract — ${passed}/${total} passed`);
if (failed > 0) process.exit(1);
