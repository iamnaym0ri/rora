// VERSE RESOURCES — R1 Core Backend Contract Test
// ----------------------------------------------------------------------------
// Backend-only contract test for the R1 resource substrate. Covers brief §10:
//   §10.1 type registry, §10.2 visibility/permissions, §10.3 narrow-only link
//   access, §10.4 scope support, §10.5 cross-verse safety, §10.6 lifecycle,
//   §10.7 cleanup helper, §10.8 storage stance.
//
// Strategy (no live Postgres available in this harness):
//   * registry / permissions / schemas / service pure helpers → tested directly.
//   * model + service orchestration → driven against an in-memory fake supabase
//     client (chainable query builder) injected via the `db = supabase` seam
//     (mirrors verseModerationService's injectable db convention). The recipe-
//     instance resolver and owner-audit writer are overridden via the service's
//     `__deps` seam so the run is deterministic and network-free.
// What is mocked is called out explicitly in the R1 report §12 Tests Run.

// Fake env so importing ../shared/db.js does not throw at module load.
process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";
process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rora.test";
process.env.RORA_MEDIA_REFERENCE_SECRET = "resource-contract-fixture";

const registry = await import("../verseArch/resources/resourceTypeRegistry.js");
const perms = await import("../verseArch/resources/verseResourcePermissions.js");
const schemas = await import("../verseArch/resources/verseResourceSchemas.js");
const model = await import("../verseArch/resources/verseResourceModel.js");
const service = await import("../verseArch/resources/verseResourceService.js");

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, value) {
  if (value) { passed += 1; return; }
  failed += 1;
  failures.push(`✗ ${label}`);
}

async function assertAsync(label, fn) {
  try {
    assert(label, await fn());
  } catch (err) {
    failed += 1;
    failures.push(`✗ ${label} — threw: ${err?.message || err}`);
  }
}

// ─── In-memory fake supabase client ─────────────────────────────────────────
function makeMemoryDb(seed = {}) {
  const tables = {};
  for (const [k, v] of Object.entries(seed)) tables[k] = v.map((r) => ({ ...r }));
  const ensure = (t) => (tables[t] ||= []);
  const calls = [];
  let counter = 0;

  class Query {
    constructor(table) {
      this.table = table;
      this.filters = [];
      this.orFilter = null;
      this._action = "select";
      this._payload = null;
      this._head = false;
      this._order = [];
      this._limit = null;
      this._range = null;
    }
    select(_cols, opts) {
      if (opts && opts.head) this._head = true;
      return this;
    }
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
    contains(col, val) { this.filters.push({ type: "contains", col, val }); return this; }
    or(str) { this.orFilter = str; return this; }
    ilike() { return this; }
    order(col, opts) { this._order.push({ col, asc: !opts || opts.ascending !== false }); return this; }
    limit(n) { this._limit = n; return this; }
    range(a, b) { this._range = [a, b]; return this; }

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
        else if (f.type === "contains") {
          const actual = row[f.col];
          if (!actual || typeof actual !== "object"
            || Object.entries(f.val).some(([key, value]) => actual[key] !== value)) return false;
        }
      }
      if (this.orFilter) {
        let any = false;
        for (const clause of this.orFilter.split(",")) {
          const m = clause.match(/^(\w+)\.ilike\.%(.*)%$/);
          if (m && String(row[m[1]] || "").toLowerCase().includes(m[2].toLowerCase())) any = true;
        }
        if (!any) return false;
      }
      return true;
    }
    _run() {
      const t = ensure(this.table);
      calls.push({ table: this.table, action: this._action, filters: this.filters });
      if (this._action === "insert") {
        const nowIso = new Date().toISOString();
        const inserted = this._payload.map((r) => ({
          created_at: nowIso, updated_at: nowIso, metadata: {}, ...r,
          id: r.id || `${this.table}-${++counter}`,
        }));
        t.push(...inserted.map((r) => ({ ...r })));
        return { rows: inserted };
      }
      let matched = t.filter((r) => this._match(r));
      if (this._action === "update") {
        for (const r of matched) Object.assign(r, this._payload);
        return { rows: matched.map((r) => ({ ...r })) };
      }
      if (this._action === "delete") {
        const ids = new Set(matched.map((r) => r.id));
        tables[this.table] = t.filter((r) => !ids.has(r.id));
        return { rows: matched.map((r) => ({ ...r })) };
      }
      for (const o of [...this._order].reverse()) {
        matched.sort((a, b) => {
          const av = a[o.col], bv = b[o.col];
          if (av === bv) return 0;
          const cmp = av > bv ? 1 : -1;
          return o.asc ? cmp : -cmp;
        });
      }
      if (this._range) matched = matched.slice(this._range[0], this._range[1] + 1);
      if (this._limit != null) matched = matched.slice(0, this._limit);
      return { rows: matched.map((r) => ({ ...r })), count: matched.length };
    }
    maybeSingle() { const { rows } = this._run(); return Promise.resolve({ data: rows[0] ?? null, error: null }); }
    single() {
      const { rows } = this._run();
      if (!rows[0]) return Promise.resolve({ data: null, error: { code: "PGRST116", message: "no rows" } });
      return Promise.resolve({ data: rows[0], error: null });
    }
    then(resolve, reject) {
      const { rows, count } = this._run();
      const result = this._head ? { data: null, error: null, count: count ?? rows.length } : { data: rows, error: null, count };
      return Promise.resolve(result).then(resolve, reject);
    }
  }
  return { rpc: async (name) => { if (name !== "lifecycle_hidden_subjects") throw new Error("unexpected RPC"); return { data: [], error: null }; }, from: (t) => new Query(t), _tables: tables, _calls: calls };
}

function seedBaseWorld() {
  return makeMemoryDb({
    verses: [
      { verse_id: 100, slug: "alpha", visibility: "private", owner_user_id: 10 },
      { verse_id: 200, slug: "beta", visibility: "public", owner_user_id: 20 },
    ],
    verse_memberships: [
      { id: 1, verse_id: 100, user_id: 10, role: "owner", subaccount_id: 1000, status: "active" },
      { id: 2, verse_id: 100, user_id: 11, role: "member", subaccount_id: 1001, status: "active" },
      { id: 3, verse_id: 200, user_id: 20, role: "owner", subaccount_id: 2000, status: "active" },
    ],
    verse_chat_rooms: [
      { id: 50, verse_id: 100, status: "active" },
      { id: 250, verse_id: 200, status: "active" },
    ],
    verse_chat_channels: [
      { id: 55, room_id: 50, verse_id: 100, status: "active" },
      { id: 57, room_id: 50, verse_id: 100, status: "active" },
      { id: 59, room_id: 50, verse_id: 100, status: "active" },
      { id: 60, room_id: 50, verse_id: 100, status: "active" },
      { id: 61, room_id: 50, verse_id: 100, status: "active" },
      { id: 62, room_id: 50, verse_id: 100, status: "archived" },
      { id: 255, room_id: 250, verse_id: 200, status: "active" },
    ],
    verse_resources: [],
    verse_resource_links: [],
  });
}

// Deterministic, network-free deps for the service.
service.__deps.resolveRecipeInstance = async () => null;
const auditLog = [];
service.__deps.recordAudit = async (ev) => { auditLog.push(ev); return { id: `audit-${auditLog.length}` }; };

const OWNER = { verseId: 100, userId: 10 };
const MEMBER = { verseId: 100, userId: 11 };
const VISITOR = { verseId: 100, userId: 999 }; // authenticated, not a member of verse 100

// ════════════════════════════════════════════════════════════════════════════
// §10.1 — Type registry
// ════════════════════════════════════════════════════════════════════════════
for (const t of ["link", "text", "file", "image", "pdf"]) {
  assert(`[registry] known type accepted: ${t}`, registry.isKnownResourceType(t));
}
assert("[registry] unknown type rejected", !registry.isKnownResourceType("video"));
assert("[registry] unknown type rejected (channel_policy)", !registry.isKnownResourceType("channel_policy"));
assert("[registry] file is publicSafeOnly", registry.isPublicSafeOnly("file"));
assert("[registry] image is publicSafeOnly", registry.isPublicSafeOnly("image"));
assert("[registry] pdf is publicSafeOnly", registry.isPublicSafeOnly("pdf"));
assert("[registry] link is NOT publicSafeOnly", !registry.isPublicSafeOnly("link"));
assert("[registry] file requires storage", registry.requiresStorage("file"));
assert("[registry] link does not require storage", !registry.requiresStorage("link"));
assert("[registry] pdf mime allow application/pdf", registry.isMimeAllowedForType("pdf", "application/pdf"));
assert("[registry] pdf mime reject image/png", !registry.isMimeAllowedForType("pdf", "image/png"));
assert("[registry] image mime allow image/png", registry.isMimeAllowedForType("image", "image/png"));
assert("[registry] image mime reject application/x-msdownload", !registry.isMimeAllowedForType("image", "application/x-msdownload"));
assert("[registry] no DB-backed type table (5 code-config types)", registry.RESOURCE_TYPES.length === 5);
assert("[registry] content check: link requires url",
  registry.validateResourceTypeContent("link", { url: null }).ok === false);
assert("[registry] content check: text requires body",
  registry.validateResourceTypeContent("text", { hasText: false }).ok === false);
assert("[registry] content check: file requires storage",
  registry.validateResourceTypeContent("file", { hasStorage: false }).ok === false);
assert("[registry] content check: valid link passes",
  registry.validateResourceTypeContent("link", { url: "https://x.test" }).ok === true);

// ════════════════════════════════════════════════════════════════════════════
// §10.2 — Visibility / permissions (pure evaluator)
// ════════════════════════════════════════════════════════════════════════════
const ownerCtx = perms.normalizeContext({ membership: { role: "owner", status: "active", subaccount_id: 1000 } });
// PHASE 1 (Command Panel V2) — `co_host` is no longer a manager role anywhere.
// It was accepted by this evaluator and by five retired-recipe policies, refused
// by the moderation routes, the analytics routes, Design Studio and the chat
// authority, and it is unwritable: `set_role` accepts `member` and `mod` only,
// and no live membership row carries it. The fixture is kept as the WITHDRAWN
// case so the closure is asserted rather than merely deleted.
const cohostCtx = perms.normalizeContext({ membership: { role: "co_host", status: "active", subaccount_id: 1 } });
const modCtx = perms.normalizeContext({ membership: { role: "moderator", status: "active", subaccount_id: 2 } });
const memberCtx = perms.normalizeContext({ membership: { role: "member", status: "active", subaccount_id: 1001 } });
const visitorCtx = perms.normalizeContext({ membership: null, verseAccessAllows: true });
const visitorNoAccessCtx = perms.normalizeContext({ membership: null, verseAccessAllows: false });

assert("[perms] owner can manage", perms.canManageResource(ownerCtx));
assert("[perms] co_host can NO LONGER manage (Phase 1 — withdrawn spelling)", !perms.canManageResource(cohostCtx));
assert("[perms] co_host is still a MEMBER (an active row is still membership)", cohostCtx.isMember === true);
assert("[perms] mod can manage", perms.canManageResource(modCtx));
assert("[perms] member cannot manage", !perms.canManageResource(memberCtx));
assert("[perms] visitor cannot manage", !perms.canManageResource(visitorCtx));
assert("[perms] owner can create", perms.canCreateResource(ownerCtx));
assert("[perms] member cannot create", !perms.canCreateResource(memberCtx));

const membersRes = { visibility: "members", status: "active", moderation_status: "clean" };
const publicRes = { visibility: "public", status: "active", moderation_status: "clean" };
const ownerOnlyRes = { visibility: "owner_only", status: "active", moderation_status: "clean" };

assert("[perms] member views members resource", perms.canViewResource(memberCtx, membersRes));
assert("[perms] member views public resource", perms.canViewResource(memberCtx, publicRes));
assert("[perms] member CANNOT view owner_only", !perms.canViewResource(memberCtx, ownerOnlyRes));
assert("[perms] visitor views public (access allowed)", perms.canViewResource(visitorCtx, publicRes));
assert("[perms] visitor CANNOT view members", !perms.canViewResource(visitorCtx, membersRes));
assert("[perms] visitor CANNOT view public when verse access denied", !perms.canViewResource(visitorNoAccessCtx, publicRes));
assert("[perms] owner views owner_only", perms.canViewResource(ownerCtx, ownerOnlyRes));

const removedRes = { visibility: "members", status: "active", moderation_status: "removed" };
const deletedRes = { visibility: "members", status: "deleted", moderation_status: "clean" };
const archivedRes = { visibility: "members", status: "archived", moderation_status: "clean" };
assert("[perms] removed hidden from member", !perms.canViewResource(memberCtx, removedRes));
assert("[perms] deleted hidden from member", !perms.canViewResource(memberCtx, deletedRes));
assert("[perms] archived hidden from member", !perms.canViewResource(memberCtx, archivedRes));
assert("[perms] manager can still view deleted (detail/audit)", perms.canViewResource(ownerCtx, deletedRes));

// default list filter: archived excluded unless manager opts in
const memberFilter = perms.applyResourceVisibilityFilter(memberCtx, {});
assert("[perms] member filter visibilities = members+public", memberFilter.allowedVisibilities.join(",") === "members,public");
assert("[perms] member filter statuses = active only", memberFilter.statuses.join(",") === "active");
const mgrFilter = perms.applyResourceVisibilityFilter(ownerCtx, { includeArchived: true });
assert("[perms] manager filter includes all visibilities", mgrFilter.allowedVisibilities.length === 3);
assert("[perms] manager includeArchived → active+archived", mgrFilter.statuses.join(",") === "active,archived");
assert("[perms] manager never includes removed by default", mgrFilter.includeRemoved === false);
const visitorEmpty = perms.applyResourceVisibilityFilter(visitorNoAccessCtx, {});
assert("[perms] visitor without access sees nothing", visitorEmpty.allowedVisibilities.length === 0);

// ════════════════════════════════════════════════════════════════════════════
// §10.3 — Narrow-only link access
// ════════════════════════════════════════════════════════════════════════════
// public resource + members restriction → effective members
{
  const eff = perms.computeEffectiveAccess(memberCtx, publicRes, { access_restriction: "members" });
  assert("[narrow] public + members restriction → members effective", eff.effectiveVisibility === "members");
}
// members resource + null restriction → members effective
{
  const eff = perms.computeEffectiveAccess(memberCtx, membersRes, { access_restriction: null });
  assert("[narrow] members + null restriction → members effective", eff.effectiveVisibility === "members");
}
// members resource cannot be widened to public (no 'public' restriction exists; restriction only narrows)
{
  const eff = perms.computeEffectiveAccess(visitorCtx, membersRes, { access_restriction: "members" });
  assert("[narrow] members resource never widened for visitor", eff.canView === false && eff.effectiveVisibility === "members");
}
// owner_only cannot be widened by any restriction
{
  const eff = perms.computeEffectiveAccess(memberCtx, ownerOnlyRes, { access_restriction: "members" });
  assert("[narrow] owner_only stays owner_only (never widened)", eff.effectiveVisibility === "owner_only" && eff.canView === false);
}
// public resource in a public channel WITHOUT restriction stays public
{
  const eff = perms.computeEffectiveAccess(visitorCtx, publicRes, { access_restriction: null });
  assert("[narrow] public + no restriction stays public", eff.effectiveVisibility === "public" && eff.canView === true);
}
// owner restriction narrows a members resource to owner_only
{
  const eff = perms.computeEffectiveAccess(memberCtx, membersRes, { access_restriction: "owner_only" });
  assert("[narrow] members + owner_only restriction → owner_only effective", eff.effectiveVisibility === "owner_only" && eff.canView === false);
}

// ════════════════════════════════════════════════════════════════════════════
// §10.4 — Scope support (schema validation)
// ════════════════════════════════════════════════════════════════════════════
assert("[scope] verse scope accepted", schemas.validateLink({ scope_type: "verse" }).ok === true);
assert("[scope] channel scope accepted with scope_id",
  schemas.validateLink({ scope_type: "channel", scope_id: "ch-1" }).ok === true);
assert("[scope] future scope 'prompt' rejected", schemas.validateLink({ scope_type: "prompt", scope_id: "p" }).ok === false);
assert("[scope] future scope 'board' rejected", schemas.validateLink({ scope_type: "board", scope_id: "b" }).ok === false);
assert("[scope] future scope 'hearth_pin' rejected", schemas.validateLink({ scope_type: "hearth_pin" }).ok === false);
assert("[schema] visibility channel_policy rejected",
  schemas.validateCreate({ resource_type: "link", title: "x", url: "https://x.test", visibility: "channel_policy" }).ok === false);
assert("[schema] visibility unlisted rejected",
  schemas.validateCreate({ resource_type: "link", title: "x", url: "https://x.test", visibility: "unlisted" }).ok === false);
assert("[schema] unknown resource_type rejected",
  schemas.validateCreate({ resource_type: "video", title: "x" }).ok === false);
assert("[schema] access_restriction 'public' rejected (narrow-only enum)",
  schemas.validateLink({ scope_type: "verse", access_restriction: "public" }).ok === false);
assert("[schema] update rejects moderation_status mutation",
  schemas.validateUpdate({ moderation_status: "removed" }).ok === false ||
  schemas.validateUpdate({ moderation_status: "removed" }).value?.moderation_status === undefined);
assert("[schema] list filters reject future scope_type",
  schemas.validateListFilters({ scope_type: "room" }).ok === false);

// ════════════════════════════════════════════════════════════════════════════
// §10.5 — Cross-verse safety
// ════════════════════════════════════════════════════════════════════════════
assert("[xverse] assertSameVerse rejects mismatch", service.assertSameVerse(100, 200).ok === false);
assert("[xverse] assertSameVerse accepts match", service.assertSameVerse(100, 100).ok === true);

await assertAsync("[xverse] resource from verse A not readable through verse B", async () => {
  const db = seedBaseWorld();
  const created = await service.createLinkResource(OWNER, { title: "A-only", url: "https://a.test" }, db);
  if (!created.ok) return false;
  const resourceId = created.resource.id;
  // Try to read it as the owner of verse 200 (beta) — must 404.
  const cross = await service.getResource({ verseId: 200, userId: 20 }, resourceId, db);
  return cross.ok === false && cross.httpStatus === 404;
});

await assertAsync("[xverse] model.getResourceById fences by verse_id", async () => {
  const db = seedBaseWorld();
  const created = await service.createLinkResource(OWNER, { title: "fence", url: "https://a.test" }, db);
  const wrongVerse = await model.getResourceById({ resourceId: created.resource.id, verseId: 200 }, db);
  const rightVerse = await model.getResourceById({ resourceId: created.resource.id, verseId: 100 }, db);
  return wrongVerse === null && rightVerse !== null;
});

await assertAsync("[xverse] cannot attach a verse-A resource through verse B", async () => {
  const db = seedBaseWorld();
  const created = await service.createLinkResource(OWNER, { title: "x", url: "https://a.test" }, db);
  const attach = await service.attachResource({ verseId: 200, userId: 20 }, created.resource.id, { scope_type: "verse" }, db);
  return attach.ok === false; // resource not found in verse 200
});

// ════════════════════════════════════════════════════════════════════════════
// §10.6 — Lifecycle
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[lifecycle] archive sets status + archived_at", async () => {
  const db = seedBaseWorld();
  const created = await service.createTextResource(OWNER, { title: "note", description: "hello world" }, db);
  const archived = await service.archiveResource(OWNER, created.resource.id, db);
  const row = db._tables.verse_resources.find((r) => r.id === created.resource.id);
  return archived.ok && archived.resource.status === "archived" && !!row.archived_at;
});

await assertAsync("[lifecycle] delete redacts content and removes placement data", async () => {
  const db = seedBaseWorld();
  const created = await service.createTextResource(OWNER, { title: "note", description: "hello world" }, db);
  const deleted = await service.deleteResource(OWNER, created.resource.id, db);
  const row = db._tables.verse_resources.find((r) => r.id === created.resource.id);
  return deleted.ok
    && deleted.resource.status === "deleted"
    && !!row.deleted_at
    && deleted.removal?.resourceRow === "soft_deleted"
    && row.title === "[deleted]"
    && row.description == null
    && row.url == null
    && row.storage_bucket == null
    && row.storage_object_key == null
    && deleted.removal?.storedBytes === "deleted"
    && deleted.removal?.placementLinks === "deleted"
    && deleted.removal?.restoreAvailableHere === false;
});

await assertAsync("[H14] create preserves the useful library item and reports failed placement as partial", async () => {
  const db = seedBaseWorld();
  const created = await service.createLinkResource(OWNER, {
    title: "placed later",
    url: "https://example.test/material",
    scope_type: "channel",
    scope_id: "999999",
  }, db);
  const row = db._tables.verse_resources.find((resource) => resource.id === created.resource?.id);
  return created.ok
    && row?.status === "active"
    && created.links.length === 0
    && created.outcome?.state === "partially_applied"
    && created.outcome?.applied?.includes("resource_created")
    && created.outcome?.notApplied?.includes("requested_placement_attached");
});

await assertAsync("[lifecycle] deleted hidden from member list + detail", async () => {
  const db = seedBaseWorld();
  const created = await service.createTextResource(OWNER, { title: "secret", description: "body text" }, db);
  await service.deleteResource(OWNER, created.resource.id, db);
  const memberDetail = await service.getResource(MEMBER, created.resource.id, db);
  const memberList = await service.listResources(MEMBER, {}, db);
  const inList = memberList.resources.some((r) => r.id === created.resource.id);
  return memberDetail.ok === false && memberDetail.httpStatus === 404 && inList === false;
});

await assertAsync("[lifecycle] member cannot create (403)", async () => {
  const db = seedBaseWorld();
  const res = await service.createLinkResource(MEMBER, { title: "x", url: "https://x.test" }, db);
  return res.ok === false && res.httpStatus === 403;
});

await assertAsync("[lifecycle] member sees members+public, not owner_only", async () => {
  const db = seedBaseWorld();
  await service.createLinkResource(OWNER, { title: "pub", url: "https://p.test", visibility: "public" }, db);
  await service.createLinkResource(OWNER, { title: "mem", url: "https://m.test", visibility: "members" }, db);
  await service.createLinkResource(OWNER, { title: "own", url: "https://o.test", visibility: "owner_only" }, db);
  const list = await service.listResources(MEMBER, {}, db);
  const titles = list.resources.map((r) => r.title).sort();
  return titles.join(",") === "mem,pub" && list.resources.length === 2;
});

await assertAsync("[lifecycle] visitor (non-member of private verse) sees nothing", async () => {
  const db = seedBaseWorld();
  await service.createLinkResource(OWNER, { title: "pub", url: "https://p.test", visibility: "public" }, db);
  const list = await service.listResources(VISITOR, {}, db);
  return list.ok === true && list.resources.length === 0;
});

await assertAsync("[profile adapter] member can stage and explicitly clean up only their own unbound image", async () => {
  const db = seedBaseWorld();
  const priorUpload = service.__deps.uploadResourceObject;
  const priorDelete = service.__deps.deleteResourceObject;
  const removed = [];
  let uploads = 0;
  service.__deps.uploadResourceObject = async () => {
    uploads += 1;
    return {
      storage_bucket: "private-test",
      storage_object_key: `verse/100/resources/profile/avatar-${uploads}.png`,
      storage_public_url: null,
      storage_access_mode: "private",
      mime_type: "image/png",
      size_bytes: 128,
      original_filename: "avatar.png",
    };
  };
  service.__deps.deleteResourceObject = async (value) => {
    removed.push(value);
    return { ok: true, removed: 1 };
  };
  try {
    const staged = await service.createProfileImageResource(MEMBER, {
      slot: "AVATAR",
      idempotencyKey: "profile_upload_key_01",
      file: { mimetype: "image/png", size: 128, originalname: "avatar.png", buffer: Buffer.from("same bytes") },
    }, db);
    const replay = await service.createProfileImageResource(MEMBER, {
      slot: "avatar",
      idempotencyKey: "profile_upload_key_01",
      file: { mimetype: "image/png", size: 128, originalname: "avatar.png", buffer: Buffer.from("same bytes") },
    }, db);
    const mismatch = await service.createProfileImageResource(MEMBER, {
      slot: "avatar",
      idempotencyKey: "profile_upload_key_01",
      file: { mimetype: "image/png", size: 128, originalname: "avatar.png", buffer: Buffer.from("different bytes") },
    }, db);
    const ownerAttempt = await service.discardProfileImageResource(OWNER, staged.descriptor.resourceId, db);
    const discarded = await service.discardProfileImageResource(MEMBER, staged.descriptor.resourceId, db);
    const row = db._tables.verse_resources.find((item) => item.id === staged.descriptor.resourceId);
    return staged.ok
      && staged.descriptor.renditionKey === "avatar.sq"
      && replay.ok && replay.replayed === true && replay.descriptor.resourceId === staged.descriptor.resourceId
      && mismatch.ok === false && mismatch.code === "IDEMPOTENCY_KEY_REUSED"
      && uploads === 1
      && ownerAttempt.ok === false && ownerAttempt.httpStatus === 404
      && discarded.ok && discarded.cleanupStatus === "complete"
      && row.status === "deleted" && row.metadata.cleanupStatus === "complete"
      && removed.length === 1 && removed[0].bucket === "private-test";
  } finally {
    service.__deps.uploadResourceObject = priorUpload;
    service.__deps.deleteResourceObject = priorDelete;
  }
});

await assertAsync("[profile adapter] a bound image cannot be discarded", async () => {
  const db = seedBaseWorld();
  db._tables.verse_resources.push({
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    verse_id: 100,
    resource_type: "image",
    status: "active",
    moderation_status: "clean",
    visibility: "members",
    created_by_user_id: 11,
    created_by_subaccount_id: 1001,
    metadata: { authority: "channel_hub.profile", bindingStatus: "bound" },
  });
  const result = await service.discardProfileImageResource(
    MEMBER,
    "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    db,
  );
  return result.ok === false && result.httpStatus === 404
    && db._tables.verse_resources[0].status === "active";
});

await assertAsync("[profile adapter] a recipe profile commit binds the new image and retires its replacement", async () => {
  const db = seedBaseWorld();
  const oldId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const nextId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  for (const [id, bindingStatus] of [[oldId, "bound"], [nextId, "staged"]]) {
    db._tables.verse_resources.push({
      id,
      verse_id: 100,
      resource_type: "image",
      status: "active",
      moderation_status: "clean",
      visibility: "members",
      created_by_user_id: 11,
      created_by_subaccount_id: 1001,
      metadata: { authority: "channel_hub.profile", bindingStatus },
    });
  }
  const result = await service.commitProfileImageResourceChange(MEMBER, {
    descriptor: { resourceId: nextId, renditionKey: "avatar.sq" },
    previousResourceId: oldId,
    slot: "avatar",
  }, db);
  const oldRow = db._tables.verse_resources.find((row) => row.id === oldId);
  const nextRow = db._tables.verse_resources.find((row) => row.id === nextId);
  const discard = await service.discardProfileImageResource(MEMBER, nextId, db);
  return result.ok
    && oldRow.status === "archived"
    && oldRow.metadata.bindingStatus === "replaced"
    && nextRow.status === "active"
    && nextRow.metadata.bindingStatus === "bound"
    && nextRow.metadata.boundSubaccountId === 1001
    && nextRow.metadata.boundSlots.includes("avatar")
    && discard.ok === false;
});

// ════════════════════════════════════════════════════════════════════════════
// §10.7 — Cleanup helper
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[channel-scope] valid placement is idempotent", async () => {
  const db = seedBaseWorld();
  const created = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  const first = await service.attachResource(OWNER, created.resource.id, { scope_type: "channel", scope_id: "55" }, db);
  const second = await service.attachResource(OWNER, created.resource.id, { scope_type: "channel", scope_id: "55" }, db);
  return first.ok && second.ok
    && first.link.id === second.link.id
    && db._tables.verse_resource_links.length === 1;
});

for (const [label, scopeId] of [["foreign", "255"], ["unknown", "999"], ["archived", "62"], ["mixed numeric", "5.5e1"]]) {
  await assertAsync(`[channel-scope] ${label} channel denied`, async () => {
    const db = seedBaseWorld();
    const created = await service.createLinkResource(OWNER, { title: label, url: "https://x.test" }, db);
    const result = await service.attachResource(OWNER, created.resource.id, { scope_type: "channel", scope_id: scopeId }, db);
    return result.ok === false && result.code === "CHANNEL_SCOPE_NOT_FOUND" && db._tables.verse_resource_links.length === 0;
  });
}

await assertAsync("[channel-scope] ordinary member cannot attach", async () => {
  const db = seedBaseWorld();
  const created = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  const result = await service.attachResource(MEMBER, created.resource.id, { scope_type: "channel", scope_id: "55" }, db);
  return result.ok === false && result.code === "FORBIDDEN" && db._tables.verse_resource_links.length === 0;
});

await assertAsync("[channel-scope] direct model insertion rejects an unbound resource", async () => {
  const db = seedBaseWorld();
  const result = await model.createResourceLink({
    verse_id: 100,
    resource_id: "resource-x",
    scope_type: "channel",
    scope_id: "55",
  }, db);
  return result.ok === false && result.code === "RESOURCE_SCOPE_NOT_BOUND" && db._tables.verse_resource_links.length === 0;
});

await assertAsync("[channel-scope] direct model insertion rejects a foreign channel", async () => {
  const db = seedBaseWorld();
  const created = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  const result = await model.createResourceLink({
    verse_id: 100,
    resource_id: created.resource.id,
    scope_type: "channel",
    scope_id: "255",
  }, db);
  return result.ok === false && result.code === "CHANNEL_SCOPE_NOT_BOUND" && db._tables.verse_resource_links.length === 0;
});

await assertAsync("[channel-scope] direct model insertion self-binds a valid target", async () => {
  const db = seedBaseWorld();
  const created = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  const result = await model.createResourceLink({
    verse_id: 100,
    resource_id: created.resource.id,
    scope_type: "channel",
    scope_id: "55",
  }, db);
  return result.ok === true && db._tables.verse_resource_links.length === 1;
});

await assertAsync("[cleanup] removeResourceLinksForScope removes channel links, keeps resource", async () => {
  const db = seedBaseWorld();
  const created = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "channel", scope_id: "55" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "channel", scope_id: "55" }, db);
  const before = db._tables.verse_resource_links.length;
  const cleanup = await service.removeResourceLinksForScope({ verseId: 100, scopeType: "channel", scopeId: "55", db });
  const afterLinks = db._tables.verse_resource_links.length;
  const resourceStillThere = db._tables.verse_resources.some((r) => r.id === created.resource.id);
  return before === 1 && cleanup.ok && cleanup.removed === 1 && afterLinks === 0 && resourceStillThere;
});

await assertAsync("[cleanup] idempotent — second call removes 0", async () => {
  const db = seedBaseWorld();
  const created = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "channel", scope_id: "59" }, db);
  const first = await service.removeResourceLinksForScope({ verseId: 100, scopeType: "channel", scopeId: "59", db });
  const second = await service.removeResourceLinksForScope({ verseId: 100, scopeType: "channel", scopeId: "59", db });
  return first.removed === 1 && second.ok === true && second.removed === 0;
});

await assertAsync("[cleanup] only the targeted channel scope is removed", async () => {
  const db = seedBaseWorld();
  const created = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "channel", scope_id: "60" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "channel", scope_id: "61" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "verse" }, db);
  await service.removeResourceLinksForScope({ verseId: 100, scopeType: "channel", scopeId: "61", db });
  const remaining = db._tables.verse_resource_links.map((l) => l.scope_id ?? "verse").sort();
  return remaining.join(",") === "60,verse";
});

await assertAsync("[cleanup] unsupported scope_type rejected", async () => {
  const db = seedBaseWorld();
  const res = await service.removeResourceLinksForScope({ verseId: 100, scopeType: "prompt", scopeId: "p", db });
  return res.ok === false;
});

await assertAsync("[status] resource platform summary reports counts + public-safe storage mode", async () => {
  const db = seedBaseWorld();
  const active = await service.createLinkResource(OWNER, { title: "active", url: "https://a.test", visibility: "members" }, db);
  const archived = await service.createTextResource(OWNER, { title: "archived", description: "body", visibility: "members" }, db);
  const removed = await service.createLinkResource(OWNER, { title: "removed", url: "https://r.test", visibility: "members" }, db);
  await service.archiveResource(OWNER, archived.resource.id, db);
  await service.moderateResource({ verseId: 100, resourceId: removed.resource.id, moderationStatus: "removed" }, db);
  await service.attachResource(OWNER, active.resource.id, { scope_type: "channel", scope_id: "57" }, db);

  const summary = await model.getResourceStatusSummary({ verseId: 100 }, db);
  return summary.available === true
    && summary.totalResources === 3
    && summary.activeResources === 1
    && summary.archivedResources === 1
    && summary.removedResources === 1
    && summary.channelLinkedResources === 1
    // R6: signed/private storage is implemented; storageMode reflects the
    // capability and legacy public files remain supported.
    && summary.storageMode === "signed_private"
    && summary.publicSafeStorage === true
    && summary.privateFilesAvailable === true
    && summary.firstRuntimeAdapter === "channel_hub"
    && summary.moderationEnabled === true;
});

// ════════════════════════════════════════════════════════════════════════════
// §10.8 — Storage stance
// ════════════════════════════════════════════════════════════════════════════
{
  const fakeFile = { mimetype: "application/pdf", size: 1234, originalname: "doc.pdf" };
  const uploaded = { objectKey: "verse/100/resources/123-abc.pdf", publicUrl: "https://cdn.test/storage/v1/object/public/rora-media/verse/100/resources/123-abc.pdf" };
  const storage = service.buildStorageMetadataFromUpload({ file: fakeFile, uploaded });
  assert("[storage] stores bucket", typeof storage.storage_bucket === "string" && storage.storage_bucket.length > 0);
  assert("[storage] stores object key", storage.storage_object_key === uploaded.objectKey);
  assert("[storage] stores public url", storage.storage_public_url === uploaded.publicUrl);
  assert("[storage] stores mime", storage.mime_type === "application/pdf");
  assert("[storage] stores size", storage.size_bytes === 1234);
  assert("[storage] stores original filename", storage.original_filename === "doc.pdf");
  assert("[storage] NO signed url field produced", !("signed_url" in storage) && !("signedUrl" in storage));

  const shaped = service.shapeResource({
    id: "r1", verse_id: 100, resource_type: "pdf", title: "Doc", visibility: "members", status: "active",
    moderation_status: "clean", storage_bucket: storage.storage_bucket, storage_object_key: storage.storage_object_key,
    storage_public_url: storage.storage_public_url, mime_type: storage.mime_type, size_bytes: storage.size_bytes,
    original_filename: storage.original_filename, metadata: {},
  });
  // MEDIA GATEWAY. The shaped URL is no longer the Storage URL the upload
  // helper produced — it is a Rora media URL derived from the same bucket and
  // key. What the row stores is unchanged; what the browser is handed is
  // host-independent.
  assert("[storage] shaped resource exposes a Rora media URL, not the Storage URL",
    typeof shaped.storage.publicUrl === "string"
    && shaped.storage.publicUrl.includes("/media/v1/o/")
    && shaped.storage.publicUrl !== uploaded.publicUrl);
  assert("[storage] the shaped public URL names no bucket and no Storage path",
    !shaped.storage.publicUrl.includes(storage.storage_bucket)
    && !shaped.storage.publicUrl.includes("/storage/v1/"));
  assert("[storage] shaped resource asserts publicSafe=true (no byte privacy claim)", shaped.storage.publicSafe === true);
  assert("[storage] shaped resource has NO signedUrl", !("signedUrl" in shaped.storage) && !("signedUrl" in shaped));
  const serialized = JSON.stringify(shaped);
  assert("[storage] serialized shape never claims signed/private url", !/signed/i.test(serialized) && !/private[_-]?url/i.test(serialized));
}

// ── Audit events emitted (brief §8, non-fatal) ──────────────────────────────
await assertAsync("[audit] create + archive + link emit owner audit events", async () => {
  const db = seedBaseWorld();
  auditLog.length = 0;
  const created = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  await service.attachResource(OWNER, created.resource.id, { scope_type: "verse" }, db);
  await service.archiveResource(OWNER, created.resource.id, db);
  const actions = auditLog.map((e) => e.actionType);
  return actions.includes("resource.resource_created")
    && actions.includes("resource.resource_linked")
    && actions.includes("resource.resource_archived");
});

await assertAsync("[audit] mutation still succeeds when audit writer throws (non-fatal)", async () => {
  const db = seedBaseWorld();
  const original = service.__deps.recordAudit;
  service.__deps.recordAudit = async () => { throw new Error("audit down"); };
  const created = await service.createLinkResource(OWNER, { title: "resilient", url: "https://x.test" }, db);
  service.__deps.recordAudit = original;
  return created.ok === true;
});

// ════════════════════════════════════════════════════════════════════════════
// Hybrid Club adapter scope widening — open_hours / open_hours_cadence / hearth
// (Resource Core Scope Widening pass; adapters reuse the certified core.)
// ════════════════════════════════════════════════════════════════════════════

// Schema: the three new scopes are accepted (with scope_id); the verse-library
// scope still needs none; unknown/deferred scopes stay rejected.
assert("[adapter-scope] open_hours accepted with scope_id",
  schemas.validateLink({ scope_type: "open_hours", scope_id: "main" }).ok === true);
assert("[adapter-scope] hearth accepted with scope_id",
  schemas.validateLink({ scope_type: "hearth", scope_id: "main" }).ok === true);
assert("[adapter-scope] open_hours_cadence accepted with scope_id",
  schemas.validateLink({ scope_type: "open_hours_cadence", scope_id: "cad-1" }).ok === true);
assert("[adapter-scope] deferred scope open_hours_session rejected",
  schemas.validateLink({ scope_type: "open_hours_session", scope_id: "x" }).ok === false);
assert("[adapter-scope] deferred scope hearth_room rejected",
  schemas.validateLink({ scope_type: "hearth_room", scope_id: "x" }).ok === false);
assert("[adapter-scope] list filter accepts open_hours scope",
  schemas.validateListFilters({ scope_type: "open_hours", scope_id: "main" }).ok === true);
assert("[adapter-scope] list filter rejects deferred scope hearth_pin",
  schemas.validateListFilters({ scope_type: "hearth_pin" }).ok === false);
assert("[adapter-scope] RESOURCE_SCOPE_TYPES exports the 5 supported scopes",
  Array.isArray(schemas.RESOURCE_SCOPE_TYPES)
    && schemas.RESOURCE_SCOPE_TYPES.join(",") === "verse,channel,open_hours,open_hours_cadence,hearth");
assert("[adapter-scope] scopeRequiresId: only verse omits scope_id",
  schemas.scopeRequiresId("verse") === false
    && schemas.scopeRequiresId("channel") === true
    && schemas.scopeRequiresId("open_hours") === true
    && schemas.scopeRequiresId("open_hours_cadence") === true
    && schemas.scopeRequiresId("hearth") === true);

await assertAsync("[adapter-scope] attach open_hours/main preserves scope_id", async () => {
  const db = seedBaseWorld();
  const r = await service.createLinkResource(OWNER, { title: "oh", url: "https://oh.test" }, db);
  const a = await service.attachResource(OWNER, r.resource.id, { scope_type: "open_hours", scope_id: "main" }, db);
  const row = db._tables.verse_resource_links.find((l) => l.resource_id === r.resource.id);
  return a.ok && a.link.scopeType === "open_hours" && a.link.scopeId === "main" && row.scope_id === "main";
});

await assertAsync("[adapter-scope] attach hearth/main preserves scope_id", async () => {
  const db = seedBaseWorld();
  const r = await service.createLinkResource(OWNER, { title: "h", url: "https://h.test" }, db);
  const a = await service.attachResource(OWNER, r.resource.id, { scope_type: "hearth", scope_id: "main" }, db);
  return a.ok && a.link.scopeType === "hearth" && a.link.scopeId === "main";
});

await assertAsync("[adapter-scope] attach open_hours_cadence/<id> preserves cadence id", async () => {
  const db = seedBaseWorld();
  const r = await service.createLinkResource(OWNER, { title: "c", url: "https://c.test" }, db);
  const a = await service.attachResource(OWNER, r.resource.id, { scope_type: "open_hours_cadence", scope_id: "cad-42" }, db);
  return a.ok && a.link.scopeType === "open_hours_cadence" && a.link.scopeId === "cad-42";
});

await assertAsync("[adapter-scope] attach non-verse scope without scope_id → SCOPE_ID_REQUIRED", async () => {
  const db = seedBaseWorld();
  const r = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  const a = await service.attachResource(OWNER, r.resource.id, { scope_type: "open_hours" }, db);
  return a.ok === false && a.code === "SCOPE_ID_REQUIRED";
});

await assertAsync("[adapter-scope] member cannot attach a new-scope placement (403)", async () => {
  const db = seedBaseWorld();
  const r = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  const a = await service.attachResource(MEMBER, r.resource.id, { scope_type: "hearth", scope_id: "main" }, db);
  return a.ok === false && a.httpStatus === 403;
});

await assertAsync("[adapter-scope] listScopeResources returns open_hours/main items for member", async () => {
  const db = seedBaseWorld();
  const r = await service.createLinkResource(OWNER, { title: "oh", url: "https://oh.test", visibility: "members" }, db);
  await service.attachResource(OWNER, r.resource.id, { scope_type: "open_hours", scope_id: "main" }, db);
  const list = await service.listScopeResources(MEMBER, "open_hours", "main", db);
  return list.ok && list.items.length === 1
    && list.items[0].resource.id === r.resource.id
    && list.items[0].link.scopeType === "open_hours"
    && list.items[0].link.scopeId === "main";
});

await assertAsync("[adapter-scope] listScopeResources isolates cadence A from cadence B", async () => {
  const db = seedBaseWorld();
  const r = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test", visibility: "members" }, db);
  await service.attachResource(OWNER, r.resource.id, { scope_type: "open_hours_cadence", scope_id: "cadA" }, db);
  const a = await service.listScopeResources(MEMBER, "open_hours_cadence", "cadA", db);
  const b = await service.listScopeResources(MEMBER, "open_hours_cadence", "cadB", db);
  return a.items.length === 1 && b.items.length === 0;
});

await assertAsync("[adapter-scope] listScopeResources isolates open_hours from hearth (shared 'main')", async () => {
  const db = seedBaseWorld();
  const r = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test", visibility: "members" }, db);
  await service.attachResource(OWNER, r.resource.id, { scope_type: "open_hours", scope_id: "main" }, db);
  const oh = await service.listScopeResources(MEMBER, "open_hours", "main", db);
  const he = await service.listScopeResources(MEMBER, "hearth", "main", db);
  return oh.items.length === 1 && he.items.length === 0;
});

await assertAsync("[adapter-scope] listScopeResources rejects deferred scope (open_hours_session)", async () => {
  const db = seedBaseWorld();
  const res = await service.listScopeResources(OWNER, "open_hours_session", "x", db);
  return res.ok === false && res.code === "UNSUPPORTED_SCOPE";
});

await assertAsync("[adapter-scope] listScopeResources requires scope_id for non-verse scope", async () => {
  const db = seedBaseWorld();
  const res = await service.listScopeResources(OWNER, "hearth", null, db);
  return res.ok === false && res.code === "SCOPE_ID_REQUIRED";
});

await assertAsync("[adapter-scope] removed resource hidden from new-scope list (member)", async () => {
  const db = seedBaseWorld();
  const r = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test", visibility: "members" }, db);
  await service.attachResource(OWNER, r.resource.id, { scope_type: "open_hours", scope_id: "main" }, db);
  await service.moderateResource({ verseId: 100, resourceId: r.resource.id, moderationStatus: "removed" }, db);
  const list = await service.listScopeResources(MEMBER, "open_hours", "main", db);
  return list.ok && list.items.length === 0;
});

await assertAsync("[adapter-scope] owner_only hidden from member but visible to manager in new-scope list", async () => {
  const db = seedBaseWorld();
  const r = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test", visibility: "owner_only" }, db);
  await service.attachResource(OWNER, r.resource.id, { scope_type: "hearth", scope_id: "main" }, db);
  const member = await service.listScopeResources(MEMBER, "hearth", "main", db);
  const owner = await service.listScopeResources(OWNER, "hearth", "main", db);
  return member.items.length === 0 && owner.items.length === 1;
});

await assertAsync("[adapter-scope] cleanup removes open_hours_cadence links only, keeps resource + other scopes", async () => {
  const db = seedBaseWorld();
  const r = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  await service.attachResource(OWNER, r.resource.id, { scope_type: "open_hours_cadence", scope_id: "cadX" }, db);
  await service.attachResource(OWNER, r.resource.id, { scope_type: "open_hours", scope_id: "main" }, db);
  await service.attachResource(OWNER, r.resource.id, { scope_type: "verse" }, db);
  const cleanup = await service.removeResourceLinksForScope({ verseId: 100, scopeType: "open_hours_cadence", scopeId: "cadX", db });
  const remaining = db._tables.verse_resource_links.map((l) => `${l.scope_type}:${l.scope_id ?? "null"}`).sort();
  const resourceStill = db._tables.verse_resources.some((x) => x.id === r.resource.id);
  return cleanup.ok && cleanup.removed === 1 && resourceStill
    && remaining.join(",") === "open_hours:main,verse:null";
});

await assertAsync("[adapter-scope] cleanup isolates cadence 'drop' from cadence 'keep'", async () => {
  const db = seedBaseWorld();
  const r = await service.createLinkResource(OWNER, { title: "x", url: "https://x.test" }, db);
  await service.attachResource(OWNER, r.resource.id, { scope_type: "open_hours_cadence", scope_id: "keep" }, db);
  await service.attachResource(OWNER, r.resource.id, { scope_type: "open_hours_cadence", scope_id: "drop" }, db);
  await service.removeResourceLinksForScope({ verseId: 100, scopeType: "open_hours_cadence", scopeId: "drop", db });
  const remaining = db._tables.verse_resource_links.map((l) => l.scope_id).sort();
  return remaining.join(",") === "keep";
});

await assertAsync("[adapter-scope] cleanup requires scope_id for non-verse scope", async () => {
  const db = seedBaseWorld();
  const res = await service.removeResourceLinksForScope({ verseId: 100, scopeType: "hearth", scopeId: null, db });
  return res.ok === false && res.code === "SCOPE_ID_REQUIRED";
});

// ─── Report ──────────────────────────────────────────────────────────────────
const total = passed + failed;
console.log(`Verse Resources R1 core-backend contract — ${passed}/${total} passed`);
if (failed) {
  console.error("");
  failures.forEach((line) => console.error(`  ${line}`));
  console.error("");
  process.exit(1);
}
