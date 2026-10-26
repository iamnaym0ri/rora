// CROSS-VERSE RESOURCE PACKS — XR-R2 File-Backed Contract Test
// ----------------------------------------------------------------------------
// Backend-only contract for the FILE/IMAGE/PDF resource-pack import path
// (parking2 §13.1). Drives the resource-pack service against the same in-memory
// fake supabase client used by the XR-R1 contract, with the Resource Core storage
// seams (uploadResourceObject / createResourceSignedUrl) and the pack storage
// seam (__storage.deleteResourceObject) overridden so nothing touches the network.
//
// Proves: schema accepts file/image/pdf with a valid asset and rejects bad ones
// (no asset, traversal, mime mismatch, oversize, link+asset); the asset service
// reads/validates repo assets safely; a manager import creates LOCAL file
// resources with private storage metadata + provenance/asset metadata; the asset
// is openable through getResourceAccess (private signed URL) and hidden from
// members when owner_only; imported file resources report as target_type=resource
// and remove/restore normally; library_only places a file item in the Library
// only; duplicate import does not re-copy; preview surfaces asset metadata +
// fileBackedCount; and a failure mid-import rolls back the COPIED STORAGE OBJECT.

process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";

const registry = await import("../verseArch/resourcePacks/resourcePackRegistry.js");
const schemas = await import("../verseArch/resourcePacks/resourcePackSchemas.js");
const assetService = await import("../verseArch/resourcePacks/resourcePackAssetService.js");
const packService = await import("../verseArch/resourcePacks/resourcePackService.js");
const resourceService = await import("../verseArch/resources/verseResourceService.js");
const { verseModerationReportCreateSchema } = await import("../verseArch/schemas/verseModerationReportCreateSchema.js");
const { RESOURCE_MAX_SIZE_BYTES } = await import("../verseArch/resources/resourceTypeRegistry.js");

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

// ─── In-memory fake supabase (mirrors resourcePacksContract; + insertHook) ─────
function makeMemoryDb(seed = {}, { insertHook = null } = {}) {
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
        if (insertHook) for (const r of inserted) insertHook(this.table, r, tables);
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

const RECIPE_BY_VERSE = {
  100: { archetypeKey: "hybrid_club", recipeKey: "open_hours" },
  300: { archetypeKey: "hybrid_club", recipeKey: "hearth" },
  // VERSE-B6S2 O10: the generic kit is a Channel Hub kit now (SR-PACK-GENERIC-01).
  400: { archetypeKey: "chat_community", recipeKey: "channel_hub" },
};
function seedWorld(opts = {}) {
  return makeMemoryDb({
    verses: [
      { verse_id: 100, slug: "oh", visibility: "private", owner_user_id: 10 },
      { verse_id: 300, slug: "hearth", visibility: "private", owner_user_id: 30 },
      { verse_id: 400, slug: "hub", visibility: "private", owner_user_id: 40 },
    ],
    verse_memberships: [
      { id: 1, verse_id: 100, user_id: 10, role: "owner", subaccount_id: 1000, status: "active" },
      { id: 2, verse_id: 100, user_id: 11, role: "member", subaccount_id: 1001, status: "active" },
      { id: 3, verse_id: 300, user_id: 30, role: "owner", subaccount_id: 3000, status: "active" },
      { id: 4, verse_id: 300, user_id: 31, role: "member", subaccount_id: 3001, status: "active" },
      { id: 5, verse_id: 400, user_id: 40, role: "owner", subaccount_id: 4000, status: "active" },
      { id: 6, verse_id: 400, user_id: 41, role: "member", subaccount_id: 4001, status: "active" },
    ],
    verse_cadences: [{ id: "cad-1", verse_id: 100, status: "active" }],
    verse_resources: [],
    verse_resource_links: [],
    verse_resource_import_runs: [],
  }, opts);
}

// Deterministic, network-free Resource Core + storage seams.
resourceService.__deps.resolveRecipeInstance = async () => null;
resourceService.__deps.recordAudit = async () => ({ id: "audit" });
packService.__deps.resolveRecipeIdentity = async (verseId) => RECIPE_BY_VERSE[Number(verseId)] || { archetypeKey: null, recipeKey: null };

let uploadCount = 0;
const uploads = [];
resourceService.__deps.uploadResourceObject = async ({ file, accessMode = "private", verseId = null }) => {
  uploadCount += 1;
  const mode = accessMode === "public" ? "public" : "private";
  const meta = {
    storage_bucket: mode === "public" ? "rora-media" : "rora-resource-private",
    storage_object_key: `verse/${verseId}/resources/imports/fake-${uploadCount}-${file.originalname}`,
    storage_public_url: mode === "public" ? `https://pub.example/${uploadCount}` : null,
    storage_access_mode: mode,
    mime_type: file?.mimetype || null,
    size_bytes: Number.isFinite(file?.size) ? file.size : null,
    original_filename: file?.originalname || null,
  };
  uploads.push(meta);
  return meta;
};
resourceService.__deps.createResourceSignedUrl = async ({ bucket, objectKey }) =>
  ({ ok: true, url: `https://signed.example/${bucket}/${objectKey}?token=t`, expiresInSeconds: 120, expiresAt: new Date(Date.now() + 120000).toISOString() });

const deleteCalls = [];
packService.__storage.deleteResourceObject = async ({ bucket, objectKey }) => { deleteCalls.push({ bucket, objectKey }); return { ok: true, removed: 1 }; };

const OWNER_OH = { verseId: 100, userId: 10 };
const MEMBER_OH = { verseId: 100, userId: 11 };
const OWNER_HUB = { verseId: 400, userId: 40 };
const MEMBER_HUB = { verseId: 400, userId: 41 };

const OH_PDF_KEY = "session-packet";

// ════════════════════════════════════════════════════════════════════════════
// Schema validation (file/image/pdf + asset)
// ════════════════════════════════════════════════════════════════════════════
function packWith(item) {
  return { slug: "p", version: "1.0.0", title: "P", description: "x", status: "active", sourceType: "official", compatibleArchetypes: [], compatibleRecipeKeys: ["*"], items: [item] };
}
const goodAsset = { source: "repo", path: "generic/1.0.0/owner-onboarding-checklist.md", filename: "owner-onboarding-checklist.md", mimeType: "text/markdown" };

assert("[schema] pdf item with application/pdf asset validates", schemas.validatePackDefinition(packWith({ key: "f", resourceType: "pdf", title: "F", visibility: "members", asset: { source: "repo", path: "x/1.0.0/a.pdf", filename: "a.pdf", mimeType: "application/pdf" }, placements: [{ intent: "verse.library" }] })).ok === true);
assert("[schema] image item with image/png asset validates", schemas.validatePackDefinition(packWith({ key: "f", resourceType: "image", title: "F", visibility: "members", asset: { source: "repo", path: "x/1.0.0/a.png", filename: "a.png", mimeType: "image/png" }, placements: [{ intent: "verse.library" }] })).ok === true);
assert("[schema] file item without asset rejected", schemas.validatePackDefinition(packWith({ key: "f", resourceType: "file", title: "F", visibility: "members", placements: [{ intent: "verse.library" }] })).ok === false);
assert("[schema] unknown resource type rejected", schemas.validatePackDefinition(packWith({ key: "f", resourceType: "video", title: "F", visibility: "members", placements: [{ intent: "verse.library" }] })).ok === false);
assert("[schema] traversal asset path rejected", schemas.validatePackDefinition(packWith({ key: "f", resourceType: "file", title: "F", visibility: "members", asset: { ...goodAsset, path: "../../etc/passwd" }, placements: [{ intent: "verse.library" }] })).ok === false);
assert("[schema] absolute asset path rejected", schemas.validatePackDefinition(packWith({ key: "f", resourceType: "file", title: "F", visibility: "members", asset: { ...goodAsset, path: "/etc/passwd" }, placements: [{ intent: "verse.library" }] })).ok === false);
assert("[schema] http asset source rejected", schemas.validatePackDefinition(packWith({ key: "f", resourceType: "file", title: "F", visibility: "members", asset: { ...goodAsset, path: "https://evil.test/x.md" }, placements: [{ intent: "verse.library" }] })).ok === false);
assert("[schema] unsafe asset filename rejected", schemas.validatePackDefinition(packWith({ key: "f", resourceType: "file", title: "F", visibility: "members", asset: { ...goodAsset, filename: "../escape.md" }, placements: [{ intent: "verse.library" }] })).ok === false);
assert("[schema] mismatched mime/type rejected (pdf mime for image)", schemas.validatePackDefinition(packWith({ key: "f", resourceType: "image", title: "F", visibility: "members", asset: { source: "repo", path: "x/1.0.0/a.pdf", filename: "a.pdf", mimeType: "application/pdf" }, placements: [{ intent: "verse.library" }] })).ok === false);
assert("[schema] svg image asset rejected (not in safe mime set)", schemas.validatePackDefinition(packWith({ key: "f", resourceType: "image", title: "F", visibility: "members", asset: { source: "repo", path: "x/1.0.0/a.svg", filename: "a.svg", mimeType: "image/svg+xml" }, placements: [{ intent: "verse.library" }] })).ok === false);
assert("[schema] oversized declared asset rejected", schemas.validatePackDefinition(packWith({ key: "f", resourceType: "file", title: "F", visibility: "members", asset: { ...goodAsset, sizeBytes: RESOURCE_MAX_SIZE_BYTES + 1 }, placements: [{ intent: "verse.library" }] })).ok === false);
assert("[schema] link item with an asset rejected", schemas.validatePackDefinition(packWith({ key: "l", resourceType: "link", title: "L", url: "https://x.test", visibility: "members", asset: goodAsset, placements: [{ intent: "verse.library" }] })).ok === false);

// ════════════════════════════════════════════════════════════════════════════
// Asset service (safe repo read)
// ════════════════════════════════════════════════════════════════════════════
const ohPdfItem = registry.getPack("open-hours-host-kit").items.find((i) => i.key === OH_PDF_KEY);
const heImageItem = registry.getPack("hearth-room-starter-kit").items.find((i) => i.resourceType === "image");
assert("[asset] reads a real pdf asset (buffer + checksum + size)", (() => {
  const r = assetService.readPackAsset(ohPdfItem);
  return r.ok && r.file.mimetype === "application/pdf" && r.file.buffer.length > 0 && /^[a-f0-9]{64}$/.test(r.checksumSha256) && r.sizeBytes === r.file.buffer.length;
})());
assert("[asset] describeAsset exposes filename/mime/size, never a path", (() => {
  const d = assetService.describeAsset(ohPdfItem);
  return d.exists === true && d.filename === "session-packet.pdf" && d.mimeType === "application/pdf" && d.sizeBytes > 0 && d.warning === null && !("absPath" in d) && !("path" in d);
})());
assert("[asset] real image asset reads as image/png", assetService.readPackAsset(heImageItem).ok === true && assetService.readPackAsset(heImageItem).file.mimetype === "image/png");
assert("[asset] missing source asset → describeAsset warning", (() => {
  const d = assetService.describeAsset({ resourceType: "file", asset: { source: "repo", path: "generic/1.0.0/does-not-exist.md", filename: "does-not-exist.md", mimeType: "text/markdown" } });
  return d.exists === false && typeof d.warning === "string" && /missing/i.test(d.warning);
})());
assert("[asset] missing source asset → readPackAsset failure", assetService.readPackAsset({ resourceType: "file", asset: { source: "repo", path: "generic/1.0.0/missing.md", filename: "missing.md", mimeType: "text/markdown" } }).ok === false);
assert("[asset] traversal path → readPackAsset failure", assetService.readPackAsset({ resourceType: "file", asset: { source: "repo", path: "../../package.json", filename: "package.json", mimeType: "text/markdown" } }).ok === false);

// ════════════════════════════════════════════════════════════════════════════
// Preview surfaces asset metadata + fileBackedCount
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[preview] file-backed item carries assetPreview + fileBackedCount", async () => {
  const db = seedWorld();
  const r = await packService.previewResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  if (!r.ok) return false;
  const pdf = r.items.find((i) => i.key === OH_PDF_KEY);
  return r.fileBackedCount === 1 && r.missingAssetCount === 0 && pdf.fileBacked === true
    && pdf.assetPreview.filename === "session-packet.pdf" && pdf.assetPreview.mimeType === "application/pdf"
    && pdf.assetPreview.sizeBytes > 0 && pdf.assetPreview.available === true && pdf.willImport === true
    && r.canImport === true;
});

// ════════════════════════════════════════════════════════════════════════════
// Import — local file rows, storage metadata, provenance
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[import] manager imports a PDF item as a LOCAL private file resource", async () => {
  const db = seedWorld();
  const before = uploadCount;
  const r = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  if (!r.ok || r.alreadyImported) return false;
  const pdf = r.createdResources.find((res) => res.resourceType === "pdf");
  const storageOk = pdf && pdf.verseId === 100 && pdf.storage && pdf.storage.accessMode === "private"
    && pdf.storage.isPrivate === true && pdf.storage.publicUrl === null && !!pdf.storage.objectKey
    && pdf.storage.bucket === "rora-resource-private";
  const prov = pdf?.metadata?.provenance;
  const provOk = prov && prov.source_type === "resource_pack" && prov.source_asset_type === "repo_asset" && !!prov.import_run_id;
  const assetMetaOk = pdf?.metadata?.asset && pdf.metadata.asset.filename === "session-packet.pdf"
    && pdf.metadata.asset.mimeType === "application/pdf" && pdf.metadata.asset.sizeBytes > 0 && /^[a-f0-9]{64}$/.test(pdf.metadata.asset.checksumSha256);
  return storageOk && provOk && assetMetaOk && r.summary.fileBackedCount === 1 && r.summary.storageObjectCount === 1 && (uploadCount - before) === 1;
});
await assertAsync("[import] imported file resource creates LOCAL verse_resource_links", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  const pdf = r.createdResources.find((res) => res.resourceType === "pdf");
  const links = db._tables.verse_resource_links.filter((l) => String(l.resource_id) === String(pdf.id));
  return links.length === 2 && links.some((l) => l.scope_type === "verse") && links.some((l) => l.scope_type === "open_hours" && l.scope_id === "main");
});
await assertAsync("[import] member CANNOT import a file-backed pack (FORBIDDEN)", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(MEMBER_OH, "open-hours-host-kit", {}, db);
  return r.ok === false && r.code === "FORBIDDEN";
});
// MEDIA GATEWAY. An imported private file still opens for the owner and still
// reports mode "private"; what it opens is a Rora byte route rather than a
// signed Storage URL, and the signed-URL host must not appear at all.
await assertAsync("[import] private imported file opens through a Rora byte route (owner)", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  const pdf = r.createdResources.find((res) => res.resourceType === "pdf");
  const access = await resourceService.getResourceAccess(OWNER_OH, pdf.id, db);
  return access.ok
    && access.access.mode === "private"
    && typeof access.access.url === "string"
    && access.access.url.endsWith(`/resources/${pdf.id}/content`)
    && !access.access.url.includes("signed.example");
});
await assertAsync("[import] member sees a members-visibility imported PDF on the OH shelf", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  const pdf = r.createdResources.find((res) => res.resourceType === "pdf");
  const shelf = await resourceService.listOpenHoursResources(MEMBER_OH, db);
  return shelf.ok && shelf.items.some((e) => String(e.resource.id) === String(pdf.id));
});

// ════════════════════════════════════════════════════════════════════════════
// owner_only file hidden from members (generic pack → Channel Hub verse; O10:
// it was imported into an Open Hours verse before the kit was narrowed)
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[owner_only] imported owner_only FILE is hidden from members but visible to owner", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(OWNER_HUB, "verse-starter-kit", {}, db);
  const file = r.createdResources?.find((res) => res.resourceType === "file");
  if (!file || file.visibility !== "owner_only") return false;
  const memberList = await resourceService.listResources(MEMBER_HUB, {}, db);
  const ownerList = await resourceService.listResources(OWNER_HUB, {}, db);
  const hiddenFromMember = !memberList.resources.some((x) => String(x.id) === String(file.id));
  const visibleToOwner = ownerList.resources.some((x) => String(x.id) === String(file.id));
  const memberAccessDenied = (await resourceService.getResourceAccess(MEMBER_HUB, file.id, db)).ok === false;
  return hiddenFromMember && visibleToOwner && memberAccessDenied;
});

// ════════════════════════════════════════════════════════════════════════════
// Reporting + moderation parity
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[moderation] imported file resource validates as a `resource` report target", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  const pdf = r.createdResources.find((res) => res.resourceType === "pdf");
  return verseModerationReportCreateSchema.safeParse({ target_type: "resource", message_id: String(pdf.id), reason: "spam", context: { surface: "open_hours_resources", scope_type: "open_hours", scope_id: "main" } }).success === true;
});
await assertAsync("[moderation] imported file resource remove hides it, restore shows it (member view)", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  const pdf = r.createdResources.find((res) => res.resourceType === "pdf");
  await resourceService.moderateResource({ verseId: 100, resourceId: pdf.id, moderationStatus: "removed" }, db);
  const hidden = await resourceService.listOpenHoursResources(MEMBER_OH, db);
  await resourceService.moderateResource({ verseId: 100, resourceId: pdf.id, moderationStatus: "clean" }, db);
  const shown = await resourceService.listOpenHoursResources(MEMBER_OH, db);
  const wasHidden = !hidden.items.some((e) => String(e.resource.id) === String(pdf.id));
  const nowShown = shown.items.some((e) => String(e.resource.id) === String(pdf.id));
  return wasHidden && nowShown;
});

// ════════════════════════════════════════════════════════════════════════════
// library_only + duplicate
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[library_only] file item lands in the Verse Library only", async () => {
  const db = seedWorld();
  const r = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", { mode: "library_only" }, db);
  const pdf = r.createdResources.find((res) => res.resourceType === "pdf");
  const links = db._tables.verse_resource_links.filter((l) => String(l.resource_id) === String(pdf.id));
  return r.ok && links.length === 1 && links[0].scope_type === "verse" && links[0].scope_id == null;
});
await assertAsync("[dup] second completed import does NOT re-copy the file (no extra upload)", async () => {
  const db = seedWorld();
  await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  const afterFirst = uploadCount;
  const second = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  return second.ok && second.alreadyImported === true && uploadCount === afterFirst;
});

// ════════════════════════════════════════════════════════════════════════════
// Public file mode is supported by the shared upload path
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[public] a public-visibility file resource stores public (shared Resource Core path)", async () => {
  const db = seedWorld();
  const pdf = { buffer: Buffer.from("%PDF-1.4\n%%EOF\n"), mimetype: "application/pdf", size: 14, originalname: "pub.pdf" };
  const r = await resourceService.createResource(OWNER_OH, { resource_type: "pdf", title: "Public packet", visibility: "public" }, pdf, db);
  return r.ok && r.resource.storage.accessMode === "public" && r.resource.storage.publicUrl && r.resource.storage.isPrivate === false;
});

// ════════════════════════════════════════════════════════════════════════════
// Rollback deletes COPIED STORAGE OBJECTS on a mid-import failure
// ════════════════════════════════════════════════════════════════════════════
await assertAsync("[rollback] a failure after a file upload deletes the copied storage object", async () => {
  deleteCalls.length = 0;
  // Force the FIRST link insert that targets the pdf row to throw, so the pdf
  // resource + its uploaded bytes already exist when the run fails.
  const db = seedWorld({
    insertHook: (table, row, tables) => {
      if (table !== "verse_resource_links") return;
      const res = (tables.verse_resources || []).find((x) => String(x.id) === String(row.resource_id));
      if (res && res.resource_type === "pdf") throw new Error("forced link failure");
    },
  });
  const r = await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  if (r.ok || r.code !== "IMPORT_FAILED") return false;
  // The pdf's copied object must have been deleted during rollback.
  const deletedPdf = deleteCalls.some((c) => c.bucket === "rora-resource-private" && /session-packet\.pdf$/.test(c.objectKey));
  // And the run is recorded as rolled_back / failed with the inserted object keys.
  const run = db._tables.verse_resource_import_runs[0];
  const runRecorded = run && (run.status === "rolled_back" || run.status === "failed") && Array.isArray(run.error?.insertedStorageObjects);
  return deletedPdf && runRecorded;
});

await assertAsync("[rollback] no partial resources remain after a rolled-back import", async () => {
  const db = seedWorld({
    insertHook: (table, row, tables) => {
      if (table !== "verse_resource_links") return;
      const res = (tables.verse_resources || []).find((x) => String(x.id) === String(row.resource_id));
      if (res && res.resource_type === "pdf") throw new Error("forced link failure");
    },
  });
  await packService.importResourcePack(OWNER_OH, "open-hours-host-kit", {}, db);
  // Every created resource row should be soft-deleted (status deleted) — the
  // member-facing library is empty.
  const memberList = await resourceService.listResources(MEMBER_OH, {}, db);
  return memberList.ok && memberList.resources.length === 0;
});

// ─── Summary ────────────────────────────────────────────────────────────────
const total = passed + failed;
if (failures.length) console.log(failures.join("\n"));
console.log(`Cross-Verse Resource Packs (XR-R2 file-backed) contract — ${passed}/${total} passed`);
if (failed > 0) process.exit(1);
