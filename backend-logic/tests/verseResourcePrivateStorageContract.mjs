#!/usr/bin/env node
// VERSE RESOURCES — R6 Private Storage + Signed URL Access Contract
// ----------------------------------------------------------------------------
// Backend-only contract for the R6 storage hardening. No live Postgres/Supabase:
//   * the resourceStorage helper is exercised directly against a fake Supabase
//     storage client (proves it picks the right bucket, never emits a public URL
//     for private objects, and signs with a clamped TTL).
//   * the resource service is driven against the same in-memory chainable fake
//     used by the R1 contract, with the storage seam (__deps.uploadResourceObject
//     / __deps.createResourceSignedUrl) overridden so we can assert the
//     security-critical invariant: a signed URL is minted ONLY after
//     canViewResource passes, and is never persisted.
//
// Run: node backend-logic/tests/verseResourcePrivateStorageContract.mjs

process.env.SUPABASE_URL ||= "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-service-role-key";
// Media Gateway: pin the browser-facing origin so the assertions below are
// about the contract rather than about whatever BASE_URL a developer has set.
process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rora.test";
process.env.RORA_MEDIA_REFERENCE_SECRET = "resource-private-storage-contract";

const MEDIA_ORIGIN = "https://api.rora.test";

/** A Rora public media URL: on the Rora origin, and naming no infrastructure. */
function isRoraMediaUrl(value) {
  return typeof value === "string"
    && value.startsWith(`${MEDIA_ORIGIN}/media/v1/o/`)
    && !value.includes("rora-media")
    && !value.includes("/storage/v1/");
}

/** The Rora byte route for one resource, on the Rora origin. */
function isRoraResourceContentUrl(value, resourceId) {
  return typeof value === "string"
    && value.startsWith(`${MEDIA_ORIGIN}/verses/`)
    && value.endsWith(`/resources/${resourceId}/content`);
}

const storage = await import("../shared/resourceStorage.js");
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
  try { assert(label, await fn()); }
  catch (err) { failed += 1; failures.push(`✗ ${label} — threw: ${err?.message || err}`); }
}

// ════════════════════════════════════════════════════════════════════════════
// PART A — resourceStorage helper (direct, fake Supabase storage client)
// ════════════════════════════════════════════════════════════════════════════

function makeFakeStorageClient({ bucketMissing = false, signFail = false } = {}) {
  const uploads = [];
  const signs = [];
  const removes = [];
  const client = {
    async rpc(name, params) {
      if (name === 'reserve_media_upload_v1') {
        return { data: { id: 'stage-test', object_key: params.p_key, status: 'reserved' }, error: null };
      }
      if (name === 'finish_media_upload_v1') return { error: null };
      throw new Error(`Unexpected RPC: ${name}`);
    },
    storage: {
      async getBucket() { return { data: { public: false }, error: null }; },
      from(bucket) {
        return {
          async upload(key, _buf, _opts) {
            uploads.push({ bucket, key });
            if (bucketMissing && bucket === storage.RESOURCE_PRIVATE_BUCKET) {
              return { error: { message: "Bucket not found" } };
            }
            return { error: null };
          },
          async download() { return { data: null, error: { message: 'Bucket not found' } }; },
          getPublicUrl(key) {
            return { data: { publicUrl: `https://pub.test/${bucket}/${key}` } };
          },
          async createSignedUrl(key, ttl) {
            signs.push({ bucket, key, ttl });
            if (signFail) return { data: null, error: { message: "sign failed" } };
            return { data: { signedUrl: `https://signed.test/${bucket}/${key}?ttl=${ttl}` }, error: null };
          },
          async remove(keys) { removes.push({ bucket, keys }); return { error: null }; },
        };
      },
    },
  };
  return { client, uploads, signs, removes };
}

const fakeFile = { mimetype: "application/pdf", size: 2048, originalname: "doc.pdf", buffer: Buffer.from("bytes") };

// Access-mode resolution: public stays public; everything else is private.
assert("[helper] resolveAccessModeForVisibility public → public", storage.resolveAccessModeForVisibility("public") === "public");
assert("[helper] members → private", storage.resolveAccessModeForVisibility("members") === "private");
assert("[helper] owner_only → private", storage.resolveAccessModeForVisibility("owner_only") === "private");
assert("[helper] empty/unknown → private (safe default)", storage.resolveAccessModeForVisibility("") === "private");

assert("[helper] default TTL is 120s", storage.RESOURCE_SIGNED_URL_TTL_SECONDS === 120);
assert("[helper] private bucket default name", storage.RESOURCE_PRIVATE_BUCKET === "rora-resource-private");

await assertAsync("[helper] public upload → public bucket + permanent public url", async () => {
  const { client } = makeFakeStorageClient();
  const out = await storage.uploadResourceObject({ file: fakeFile, accessMode: "public", verseId: 1, ownerId: 10 }, client);
  return out.storage_access_mode === "public"
    && out.storage_bucket === storage.RESOURCE_PUBLIC_BUCKET
    && typeof out.storage_public_url === "string"
    && out.storage_public_url.length > 0;
});

await assertAsync("[helper] private upload → private bucket + NO public url", async () => {
  const { client, uploads } = makeFakeStorageClient();
  const out = await storage.uploadResourceObject({ file: fakeFile, accessMode: "private", verseId: 7, ownerId: 10 }, client);
  return out.storage_access_mode === "private"
    && out.storage_bucket === storage.RESOURCE_PRIVATE_BUCKET
    && out.storage_public_url === null
    && uploads[0].bucket === storage.RESOURCE_PRIVATE_BUCKET;
});

await assertAsync("[helper] private upload to a missing bucket throws PRIVATE_STORAGE_UNAVAILABLE (no public fallback)", async () => {
  const { client } = makeFakeStorageClient({ bucketMissing: true });
  try {
    await storage.uploadResourceObject({ file: fakeFile, accessMode: "private", verseId: 7, ownerId: 10 }, client);
    return false;
  } catch (err) {
    return err?.code === "PRIVATE_STORAGE_UNAVAILABLE";
  }
});

await assertAsync("[helper] createResourceSignedUrl signs the private object with a clamped TTL", async () => {
  const { client, signs } = makeFakeStorageClient();
  const out = await storage.createResourceSignedUrl({ bucket: "rora-resource-private", objectKey: "verse/7/resources/a.pdf", expiresInSeconds: 9999 }, client);
  return out.ok === true
    && typeof out.url === "string"
    && out.url.includes("signed.test")
    && out.expiresInSeconds === 600 // clamped from 9999 to the 600s ceiling
    && typeof out.expiresAt === "string"
    && signs.length === 1
    && signs[0].ttl === 600;
});

await assertAsync("[helper] createResourceSignedUrl with no object key fails soft", async () => {
  const { client } = makeFakeStorageClient();
  const out = await storage.createResourceSignedUrl({ bucket: "b", objectKey: "" }, client);
  return out.ok === false && out.url === null;
});

await assertAsync("[helper] createResourceSignedUrl maps a storage error to ok:false (never throws)", async () => {
  const { client } = makeFakeStorageClient({ signFail: true });
  const out = await storage.createResourceSignedUrl({ bucket: "b", objectKey: "k" }, client);
  return out.ok === false && out.url === null;
});

assert("[helper] normalizeStorageMetadata defaults a legacy row to public",
  storage.normalizeStorageMetadata({ storage_public_url: "https://x", storage_object_key: "k" }).accessMode === "public");
assert("[helper] normalizeStorageMetadata flags private rows",
  storage.normalizeStorageMetadata({ storage_access_mode: "private", storage_object_key: "k" }).isPrivate === true);

// ════════════════════════════════════════════════════════════════════════════
// PART B — service flow (in-memory db + storage seam)
// ════════════════════════════════════════════════════════════════════════════

function makeMemoryDb(seed = {}) {
  const tables = {};
  for (const [k, v] of Object.entries(seed)) tables[k] = v.map((r) => ({ ...r }));
  const ensure = (t) => (tables[t] ||= []);
  let counter = 0;
  class Query {
    constructor(table) { this.table = table; this.filters = []; this.orFilter = null; this._action = "select"; this._payload = null; this._head = false; this._order = []; this._limit = null; }
    select(_c, opts) { if (opts && opts.head) this._head = true; return this; }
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
      for (const o of [...this._order].reverse()) matched.sort((a, b) => { const av = a[o.col], bv = b[o.col]; if (av === bv) return 0; const cmp = av > bv ? 1 : -1; return o.asc ? cmp : -cmp; });
      if (this._limit != null) matched = matched.slice(0, this._limit);
      return { rows: matched.map((r) => ({ ...r })), count: matched.length };
    }
    maybeSingle() { const { rows } = this._run(); return Promise.resolve({ data: rows[0] ?? null, error: null }); }
    single() { const { rows } = this._run(); if (!rows[0]) return Promise.resolve({ data: null, error: { code: "PGRST116" } }); return Promise.resolve({ data: rows[0], error: null }); }
    then(resolve, reject) { const { rows, count } = this._run(); const result = this._head ? { data: null, error: null, count: count ?? rows.length } : { data: rows, error: null, count }; return Promise.resolve(result).then(resolve, reject); }
  }
  return { rpc: async (name) => { if (name !== "lifecycle_hidden_subjects") throw new Error("unexpected RPC"); return { data: [], error: null }; }, from: (t) => new Query(t), _tables: tables };
}

function freshWorld() {
  return makeMemoryDb({
    verses: [{ verse_id: 100, slug: "alpha", visibility: "private", owner_user_id: 10 }],
    verse_memberships: [
      { id: 1, verse_id: 100, user_id: 10, role: "owner", subaccount_id: 1000, status: "active" },
      { id: 2, verse_id: 100, user_id: 11, role: "member", subaccount_id: 1001, status: "active" },
    ],
    verse_resources: [],
    verse_resource_links: [],
  });
}

// Deterministic, network-free seams.
service.__deps.resolveRecipeInstance = async () => null;
service.__deps.recordAudit = async () => ({ id: "audit" });

let uploadCalls = [];
let signedCalls = [];
let privateBucketDown = false;
let objCounter = 0;

service.__deps.uploadResourceObject = async ({ file, accessMode, verseId }) => {
  uploadCalls.push({ accessMode, verseId });
  if (privateBucketDown && accessMode === "private") {
    const e = new Error("private bucket missing"); e.code = "PRIVATE_STORAGE_UNAVAILABLE"; throw e;
  }
  const mode = accessMode === "public" ? "public" : "private";
  return {
    storage_bucket: mode === "private" ? "rora-resource-private" : "rora-media",
    storage_object_key: `verse/${verseId}/resources/obj-${++objCounter}.pdf`,
    storage_public_url: mode === "public" ? `https://pub.test/obj-${objCounter}.pdf` : null,
    storage_access_mode: mode,
    mime_type: file?.mimetype || null,
    size_bytes: file?.size ?? null,
    original_filename: file?.originalname || null,
  };
};
service.__deps.createResourceSignedUrl = async ({ bucket, objectKey, expiresInSeconds }) => {
  signedCalls.push({ bucket, objectKey, expiresInSeconds });
  return { ok: true, url: `https://signed.test/${objectKey}?token=abc`, expiresInSeconds, expiresAt: new Date(Date.now() + expiresInSeconds * 1000).toISOString() };
};

const OWNER = { verseId: 100, userId: 10 };
const MEMBER = { verseId: 100, userId: 11 };
const VISITOR = { verseId: 100, userId: 999 };

// Media safety (M04.4): a file Resource is created `pending` and admitted;
// these storage/access cases are about a Resource AFTER its admission was
// released, so `createPdf` applies the release the database would perform
// (moderation_status → clean). `createPendingPdf` keeps it pending.
let admissionCalls = [];
service.__deps.admitResourceMedia = async (args) => {
  admissionCalls.push(args);
  return { row: { id: "adm", state: "awaiting_review", admitted_at: new Date().toISOString() },
    view: { admission: { state: "awaiting_review", since: null, reasonCode: "unsupported_media_class" }, review: { stage: "human" } } };
};

async function createPendingPdf(db, ctx, visibility) {
  const file = { mimetype: "application/pdf", size: 1024, originalname: "doc.pdf", buffer: Buffer.from("x") };
  return service.createResource(ctx, { resource_type: "pdf", title: `Doc ${visibility}`, visibility }, file, db);
}

async function createPdf(db, ctx, visibility) {
  const created = await createPendingPdf(db, ctx, visibility);
  if (created?.ok) {
    const row = db._tables.verse_resources.find((r) => String(r.id) === String(created.resource.id));
    // What media_safety_release_v1 installs (pending_target column/value).
    if (row) row.moderation_status = "clean";
  }
  return created;
}

await assertAsync("media safety: a new file Resource is created pending and admitted", async () => {
  const db = freshWorld(); admissionCalls = [];
  const res = await createPendingPdf(db, OWNER, "members");
  const row = db._tables.verse_resources[0];
  return res.ok && row.moderation_status === "removed" && row.metadata?.mediaAdmission?.state === "pending"
    && res.resource.moderationStatus === "pending"
    && admissionCalls.length === 1
    && admissionCalls[0].resourceId === row.id && res.pending === true
    && res._moderation?.admission?.state === "awaiting_review";
});

await assertAsync("media safety: a pending file is visible to its uploader only — not to members or managers", async () => {
  const db = freshWorld(); signedCalls = [];
  // The member uploads? Members cannot create; the owner (a manager) uploads,
  // and a second manager would be refused like a member. Uploader = OWNER.
  const created = await createPendingPdf(db, OWNER, "members");
  const asMember = await service.getResourceAccess(MEMBER, created.resource.id, db);
  const asUploader = await service.getResourceAccess(OWNER, created.resource.id, db);
  const listed = await service.listResources(MEMBER, {}, db);
  return asMember.ok === false && asMember.httpStatus === 404
    && asUploader.ok === true
    && (listed.resources || []).length === 0
    && signedCalls.length === 0;
});

await assertAsync("media safety: a Verse-level restore cannot publish a pending file; a removal is recorded", async () => {
  const db = freshWorld();
  const created = await createPendingPdf(db, OWNER, "members");
  const restore = await service.moderateResource({ verseId: 100, resourceId: created.resource.id, moderationStatus: "clean", actor: { userId: 10 } }, db);
  const remove = await service.moderateResource({ verseId: 100, resourceId: created.resource.id, moderationStatus: "removed", actor: { userId: 10 } }, db);
  const row = db._tables.verse_resources[0];
  return restore.ok === false && restore.code === "MEDIA_ADMISSION_PENDING"
    && remove.ok === true && row.moderation_status === "removed"
    && row.metadata.mediaAdmission.state === "withdrawn_by_verse";
});

await assertAsync("media safety: a link resource carries no media and is not admitted", async () => {
  const db = freshWorld(); admissionCalls = [];
  const res = await service.createResource(OWNER, { resource_type: "link", title: "L", url: "https://x.test", visibility: "members" }, null, db);
  return res.ok && db._tables.verse_resources[0].moderation_status === "clean" && admissionCalls.length === 0;
});

// — Upload mode by visibility —
await assertAsync("members file upload uses PRIVATE storage + stores NO public url", async () => {
  const db = freshWorld(); uploadCalls = [];
  const res = await createPdf(db, OWNER, "members");
  const row = db._tables.verse_resources[0];
  return res.ok
    && uploadCalls.at(-1).accessMode === "private"
    && row.storage_access_mode === "private"
    && row.storage_public_url === null
    && res.resource.storage.accessMode === "private"
    && res.resource.storage.isPrivate === true
    && res.resource.storage.publicUrl === null
    && res.resource.storage.publicSafe === false;
});

await assertAsync("owner_only file upload uses PRIVATE storage", async () => {
  const db = freshWorld(); uploadCalls = [];
  const res = await createPdf(db, OWNER, "owner_only");
  return res.ok && uploadCalls.at(-1).accessMode === "private" && db._tables.verse_resources[0].storage_access_mode === "private";
});

// MEDIA GATEWAY. The stored row is unchanged — projection is a presentation
// transform and never rewrites what is persisted — but what the browser is
// handed is now a Rora media URL. Both halves are asserted, because the
// separation between them is the property that makes the change reversible.
await assertAsync("public file upload keeps PUBLIC storage + a permanent public url, projected for the browser", async () => {
  const db = freshWorld(); uploadCalls = [];
  const res = await createPdf(db, OWNER, "public");
  const row = db._tables.verse_resources[0];
  return res.ok
    && uploadCalls.at(-1).accessMode === "public"
    && row.storage_access_mode === "public"
    && typeof row.storage_public_url === "string" && row.storage_public_url.length > 0
    && row.storage_public_url.includes("pub.test")
    && res.resource.storage.accessMode === "public"
    && isRoraMediaUrl(res.resource.storage.publicUrl)
    && res.resource.storage.publicSafe === true;
});

await assertAsync("private bucket unavailable → create FAILS clearly (503), never falls back to public", async () => {
  const db = freshWorld(); privateBucketDown = true;
  const res = await createPdf(db, OWNER, "members");
  privateBucketDown = false;
  return res.ok === false && res.code === "PRIVATE_STORAGE_UNAVAILABLE" && res.httpStatus === 503 && db._tables.verse_resources.length === 0;
});

// — Access endpoint permission gate —
// MEDIA GATEWAY. This used to assert that a signed Storage URL was minted
// exactly once, after the permission check. The invariant is now stronger: NO
// signed URL is minted at all, because the answer is a Rora byte route that
// re-runs the same permission check on every byte request. A capability that is
// never created cannot be leaked, forwarded, or outlive the membership that
// justified it.
await assertAsync("member opening a members private file gets a Rora byte route, and NOTHING is signed", async () => {
  const db = freshWorld(); signedCalls = [];
  const created = await createPdf(db, OWNER, "members");
  const res = await service.getResourceAccess(MEMBER, created.resource.id, db);
  return res.ok
    && res.access.mode === "private"
    && isRoraResourceContentUrl(res.access.url, created.resource.id)
    && res.access.expiresInSeconds === storage.RESOURCE_SIGNED_URL_TTL_SECONDS
    && signedCalls.length === 0;
});

await assertAsync("a private access URL discloses no bucket, no object key and no Storage host", async () => {
  const db = freshWorld();
  const created = await createPdf(db, OWNER, "members");
  const res = await service.getResourceAccess(MEMBER, created.resource.id, db);
  const row = db._tables.verse_resources[0];
  const serialized = JSON.stringify(res);
  return res.ok
    && !serialized.includes(storage.RESOURCE_PRIVATE_BUCKET)
    && !serialized.includes(row.storage_object_key)
    && !serialized.includes("signed.test")
    && !serialized.includes("pub.test");
});

await assertAsync("a PRIVATE resource shape withholds its bucket and object key entirely", async () => {
  const db = freshWorld();
  const created = await createPdf(db, OWNER, "members");
  const shaped = created.resource;
  const row = db._tables.verse_resources[0];
  return shaped.storage.isPrivate === true
    && shaped.storage.bucket === null
    && shaped.storage.objectKey === null
    // …while the row itself still holds both, because deletion and cleanup
    // need them.
    && row.storage_bucket === storage.RESOURCE_PRIVATE_BUCKET
    && typeof row.storage_object_key === "string" && row.storage_object_key.length > 0;
});

await assertAsync("member is DENIED an owner_only private file and NO signed url is minted", async () => {
  const db = freshWorld(); signedCalls = [];
  const created = await createPdf(db, OWNER, "owner_only");
  const res = await service.getResourceAccess(MEMBER, created.resource.id, db);
  return res.ok === false && res.httpStatus === 404 && signedCalls.length === 0;
});

await assertAsync("visitor is DENIED a members private file and NO signed url is minted", async () => {
  const db = freshWorld(); signedCalls = [];
  const created = await createPdf(db, OWNER, "members");
  const res = await service.getResourceAccess(VISITOR, created.resource.id, db);
  return res.ok === false && res.httpStatus === 404 && signedCalls.length === 0;
});

await assertAsync("a moderation-removed private file is DENIED to members and NO signed url is minted", async () => {
  const db = freshWorld(); signedCalls = [];
  const created = await createPdf(db, OWNER, "members");
  await service.moderateResource({ verseId: 100, resourceId: created.resource.id, moderationStatus: "removed", actor: { userId: 10 } }, db);
  const res = await service.getResourceAccess(MEMBER, created.resource.id, db);
  return res.ok === false && res.httpStatus === 404 && signedCalls.length === 0;
});

await assertAsync("owner CAN access an owner_only private file (byte route, still nothing signed)", async () => {
  const db = freshWorld(); signedCalls = [];
  const created = await createPdf(db, OWNER, "owner_only");
  const res = await service.getResourceAccess(OWNER, created.resource.id, db);
  return res.ok
    && res.access.mode === "private"
    && isRoraResourceContentUrl(res.access.url, created.resource.id)
    && signedCalls.length === 0;
});

await assertAsync("public file access returns a Rora media url WITHOUT signing", async () => {
  const db = freshWorld(); signedCalls = [];
  const created = await createPdf(db, OWNER, "public");
  const res = await service.getResourceAccess(MEMBER, created.resource.id, db);
  return res.ok
    && res.access.mode === "public"
    && isRoraMediaUrl(res.access.url)
    && !res.access.url.includes("pub.test")
    && signedCalls.length === 0;
});

await assertAsync("signed url is NEVER persisted on the resource row", async () => {
  const db = freshWorld();
  const created = await createPdf(db, OWNER, "members");
  await service.getResourceAccess(MEMBER, created.resource.id, db);
  const row = db._tables.verse_resources[0];
  const serialized = JSON.stringify(row);
  return row.storage_public_url === null
    && !("signed_url" in row) && !("signedUrl" in row)
    && !/signed\.test/.test(serialized);
});

await assertAsync("a link resource has no signed access (NOT_FILE_BACKED)", async () => {
  const db = freshWorld();
  const created = await service.createResource(OWNER, { resource_type: "link", title: "L", url: "https://x.test", visibility: "members" }, null, db);
  const res = await service.getResourceAccess(MEMBER, created.resource.id, db);
  return res.ok === false && res.code === "NOT_FILE_BACKED" && res.httpStatus === 422;
});

await assertAsync("shaped list never exposes a private file's url or any signed claim", async () => {
  const db = freshWorld();
  await createPdf(db, OWNER, "members");
  const listed = await service.listResources(MEMBER, {}, db);
  const r = listed.resources[0];
  const serialized = JSON.stringify(listed);
  return listed.ok
    && r.storage.isPrivate === true
    && r.storage.publicUrl === null
    && !/signed/i.test(serialized);
});

// ── Summary ──
if (failed) {
  console.error(`Verse Resources R6 private-storage contract FAILED (${failed} failed, ${passed} passed)`);
  for (const f of failures) console.error(f);
  process.exit(1);
} else {
  console.log(`Verse Resources R6 private-storage contract passed (${passed} passed)`);
}
