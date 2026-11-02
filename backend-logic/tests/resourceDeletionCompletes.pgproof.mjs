// PLATFORM-SWEEP 29 (release 2.2.3; PS-FUNC-API-070 P2 + the PS-FUNC-ADMIN-069 extension): a deleted resource's
// cleanup finishes, and its open media check settles, on a disposable PostgreSQL 17 with the LIVE shapes:
//   * verse_resources with its live CHECK constraints (definitions read from the catalog on 2 Nov 2026,
//     evidence/release-2-2-3/resource-catalog-results.json; content_chk md5 e3cc54e4…) and, since 2.2.4, its LIVE
//     COLUMNS: every name, type, NOT NULL and default exactly as the catalog has them (read 2 Nov 2026 after 29,
//     evidence/release-2-2-4/resource-catalog-30.json). 2.2.3's hand-built table had no NOT NULL on
//     storage_access_mode, which is how the scrub's second blocker (23502) hid from this proof (070, release-receipt-2-2-3);
//   * media_admissions and the restriction functions from tests/fixtures/cs6OwnerHeldMediaLive-2026-10-31.sql, and the
//     LIVE write guard tests/fixtures/mediaAdmissionWriteGuardLive-2026-11-02.sql (md5 48e02fa4…);
//   * the scrub is the API's own patch (verseArch/resources/resourceCleanupPatch.js).
//
//   C0 the disposable shapes equal production (live columns, constraint and guard md5)
//   C1 before 29 (070 reproduced): the API's scrub of a deleted file, image, pdf, link and text row fails 23514; a
//      deletion leaves its open check open
//   C2 29 refuses a drifted constraint and changes nothing; it applies once; a re-run changes nothing
//   C3 after 29: the scrub passes for every deleted type and keeps storage_access_mode; an active or archived row still
//      cannot be content-free; the 2.2.3 patch (storage_access_mode null) fails 23502 against the live NOT NULL
//   C4 the settle trigger: a deleted resource's checking or operationally held check is cancelled (pending jobs
//      skipped); a classifier hold, a person's hold, a refusal, a child-safety restricted check, a non-deletion, a
//      repeated deletion and another resource's check are untouched; the writer setting is restored
//   C5 the live write guard still refuses a direct state change (RMS02)
//   C6 the backfill settles exactly the already-deleted operational holds
//   C7 catalog and D-066: SECURITY DEFINER, EXECUTE for no API role; as service_role a deletion settles and the scrub passes
//   C8 rollback (lock first): CHECK restored NOT VALID with scrubbed rows kept and new content-free writes refused;
//      the trigger is gone; cancelled stays cancelled; a second rollback changes nothing; re-apply works; with no
//      scrubbed rows the restored CHECK is validated and equals the live md5
//
//   node tests/resourceDeletionCompletes.pgproof.mjs [--image=postgres:17] [--out=/abs/receipt.json]
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { resourceCleanupPatch } from "../verseArch/resources/resourceCleanupPatch.js";

const opts = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf("="); return i < 0 ? [a.slice(2), "1"] : [a.slice(2, i), a.slice(i + 1)]; }));
const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r/g, "");
const fixture = read("./fixtures/cs6OwnerHeldMediaLive-2026-10-31.sql");
const guard = read("./fixtures/mediaAdmissionWriteGuardLive-2026-11-02.sql");
const migration = read("../scripts/sql/PLATFORM_SWEEP_2026-11-02_29_resource_deletion_completes.sql");
const rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-11-02_29_resource_deletion_completes.rollback.sql");
const CONTENT_MD5 = "e3cc54e42e29517b4b218b103459d1bf";
const GUARD_MD5 = "48e02fa463eacf1b54258b3112ddc2e7";
const CONTENT_AFTER_29_MD5 = "ea9eee9aad69c05f2b17d6caac94e2b7"; // live content_chk after 29 (2 Nov, audit-role read)
// The live verse_resources columns, verbatim from pg_attribute / pg_attrdef (2 Nov 2026, after 29): [name, type, NOT NULL, default].
// The foreign key on recipe_instance_id is not modelled (every row here leaves it NULL).
const LIVE_COLUMNS = [
  ["id", "uuid", true, "gen_random_uuid()"],
  ["verse_id", "bigint", true, null],
  ["recipe_instance_id", "uuid", false, null],
  ["resource_type", "text", true, null],
  ["title", "text", true, null],
  ["description", "text", false, null],
  ["url", "text", false, null],
  ["storage_bucket", "text", false, null],
  ["storage_object_key", "text", false, null],
  ["storage_public_url", "text", false, null],
  ["mime_type", "text", false, null],
  ["size_bytes", "bigint", false, null],
  ["original_filename", "text", false, null],
  ["checksum", "text", false, null],
  ["created_by_user_id", "bigint", false, null],
  ["created_by_subaccount_id", "bigint", false, null],
  ["visibility", "text", true, "'members'::text"],
  ["status", "text", true, "'active'::text"],
  ["moderation_status", "text", true, "'clean'::text"],
  ["metadata", "jsonb", true, "'{}'::jsonb"],
  ["created_at", "timestamp with time zone", true, "now()"],
  ["updated_at", "timestamp with time zone", true, "now()"],
  ["archived_at", "timestamp with time zone", false, null],
  ["deleted_at", "timestamp with time zone", false, null],
  ["storage_access_mode", "text", true, "'public'::text"],
  ["client_operation_id", "uuid", false, null],
  ["client_request_hash", "text", false, null],
  ["client_requested_placement", "jsonb", false, null],
];
// The live verse_resources CHECK constraints, verbatim from pg_get_constraintdef (2 Nov 2026).
const LIVE_CHECKS = {
  verse_resources_content_chk: "CHECK ((((resource_type = 'link'::text) AND (url IS NOT NULL) AND (length(TRIM(BOTH FROM url)) > 0)) OR ((resource_type = 'text'::text) AND (((description IS NOT NULL) AND (length(TRIM(BOTH FROM description)) > 0)) OR (metadata ? 'body'::text))) OR ((resource_type = ANY (ARRAY['file'::text, 'image'::text, 'pdf'::text])) AND (storage_object_key IS NOT NULL) AND (length(TRIM(BOTH FROM storage_object_key)) > 0))))",
  verse_resources_moderation_chk: "CHECK ((moderation_status = ANY (ARRAY['clean'::text, 'removed'::text])))",
  verse_resources_status_chk: "CHECK ((status = ANY (ARRAY['active'::text, 'archived'::text, 'deleted'::text])))",
  verse_resources_storage_access_mode_chk: "CHECK ((storage_access_mode = ANY (ARRAY['public'::text, 'private'::text])))",
  verse_resources_title_chk: "CHECK ((length(TRIM(BOTH FROM title)) > 0))",
  verse_resources_type_chk: "CHECK ((resource_type = ANY (ARRAY['link'::text, 'text'::text, 'file'::text, 'image'::text, 'pdf'::text])))",
  verse_resources_visibility_chk: "CHECK ((visibility = ANY (ARRAY['owner_only'::text, 'members'::text, 'public'::text])))",
};
const OPERATIONAL = ["screening_unavailable", "required_capability_unavailable", "coverage_incomplete", "unsupported_media_class", "external_media_unverified"];

const db = await startDisposablePostgres("resource-deletion-29", { dataTmpfsMb: 128, image: opts.image || "postgres:17" });
const cells = [];
const check = async (label, fn) => { await fn(); cells.push(label); process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const errorOf = (promise) => promise.then(() => null, (error) => error);
const contentDef = async () => (await one("SELECT pg_get_constraintdef(oid) d FROM pg_constraint WHERE conrelid='public.verse_resources'::regclass AND conname='verse_resources_content_chk'"))?.d ?? null;
const md5 = async (text) => (await one("SELECT md5($1) m", [text])).m;
const exists = async (sig) => (await one("SELECT to_regprocedure($1) IS NOT NULL e", [sig])).e;
// The API's scrub, as the UPDATE PostgREST sends it.
async function scrub(id, client = db) {
  const patch = resourceCleanupPatch("removed");
  const cols = Object.keys(patch);
  const sql = `UPDATE verse_resources SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(", ")}, updated_at = now() WHERE id = $${cols.length + 1}`;
  return client.query(sql, [...cols.map((c) => (c === "metadata" ? JSON.stringify(patch[c]) : patch[c])), id]);
}
let n = 0;
const rid = () => `55555555-0000-4000-8000-${String(++n).padStart(12, "0")}`;
async function resource({ type = "image", status = "active", id = rid() } = {}) {
  const content = {
    link: { url: "https://example.invalid/x" }, text: { description: "[sweep-test] body" },
    file: { storage_bucket: "rora-media", storage_object_key: `verse/313/resources/${id}.bin` },
    image: { storage_bucket: "rora-media", storage_object_key: `verse/313/resources/${id}.png` },
    pdf: { storage_bucket: "rora-media", storage_object_key: `verse/313/resources/${id}.pdf` },
  }[type];
  await db.query(`INSERT INTO verse_resources(id, verse_id, resource_type, title, description, url, storage_bucket, storage_object_key,
      storage_access_mode, status, deleted_at, visibility, moderation_status, metadata)
    VALUES ($1, 313, $2, '[sweep-test]', $3, $4, $5, $6, 'private', $7, $8, 'owner_only', 'clean', '{}')`,
  [id, type, content.description ?? null, content.url ?? null, content.storage_bucket ?? null, content.storage_object_key ?? null,
    status, status === "deleted" ? new Date().toISOString() : null]);
  return id;
}
// Admissions are written as the database's 'hold' writer (one session), exactly as media_safety_store_admission_v1.
async function admission(resourceId, { state = "checking", holdReason = null, human = null, assessment = null } = {}) {
  const c = new pg.Client({ connectionString: db.connectionString });
  await c.connect();
  try {
    await c.query("SELECT set_config('rora.media_safety_writer', 'hold', false)");
    const id = (await c.query(`INSERT INTO media_admissions(id, subject_type, subject_id, revision, owner_user_id, state, origin,
        required_capabilities, objects, hold_reason, human_decision, assessment, pending_target, admitted_at, updated_at)
      VALUES (gen_random_uuid(), 'verse_resource', $1, $2, 30, $3, 'api', '{suitability.image}', '[]', $4, $5, $6, $7, now(), now()) RETURNING id::text`,
    [resourceId, "r".repeat(64), state, holdReason, human ? JSON.stringify(human) : null, assessment ? JSON.stringify(assessment) : null,
      JSON.stringify({ table: "verse_resources", key: { id: resourceId } })])).rows[0].id;
    await c.query("INSERT INTO moderation_media_jobs(admission_id, status) VALUES ($1, 'pending')", [id]);
    return id;
  } finally { await c.end(); }
}
const admissionState = async (id) => (await one("SELECT state, decided_at IS NOT NULL decided FROM media_admissions WHERE id=$1", [id]));
const jobState = async (id) => (await one("SELECT status, result->>'reason' reason FROM moderation_media_jobs WHERE admission_id=$1", [id]));
const del = (id) => db.query("UPDATE verse_resources SET status='deleted', deleted_at=now() WHERE id=$1", [id]);

try {
  await db.query(fixture);
  await db.query(guard);
  await db.query(`
    CREATE TABLE public.verse_resources (${LIVE_COLUMNS.map(([name, type, notNull, def]) => `${name} ${type}${notNull ? " NOT NULL" : ""}${def ? ` DEFAULT ${def}` : ""}`).join(", ")}, PRIMARY KEY (id));
    ${Object.entries(LIVE_CHECKS).map(([name, def]) => `ALTER TABLE public.verse_resources ADD CONSTRAINT ${name} ${def};`).join("\n    ")}
    CREATE TABLE public.moderation_media_jobs (id bigserial PRIMARY KEY, admission_id uuid, status text, updated_at timestamptz DEFAULT now(), result jsonb);
    CREATE TRIGGER media_safety_write_guard BEFORE INSERT OR UPDATE ON public.media_admissions
      FOR EACH ROW EXECUTE FUNCTION public.media_safety_admission_write_guard_v1();
    GRANT SELECT, UPDATE ON public.verse_resources TO service_role;`);

  // Rows that exist BEFORE 29 (the backfill set): one per case.
  const pre = {};
  pre.deletedOperational = await resource({ status: "deleted" });
  pre.deletedOperationalAdmission = await admission(pre.deletedOperational, { state: "awaiting_review", holdReason: "screening_unavailable" });
  pre.deletedClassifier = await resource({ status: "deleted" });
  pre.deletedClassifierAdmission = await admission(pre.deletedClassifier, { state: "awaiting_review", holdReason: "adult_policy_violation" });
  pre.activeOperational = await resource();
  pre.activeOperationalAdmission = await admission(pre.activeOperational, { state: "awaiting_review", holdReason: "screening_unavailable" });

  await check("C0 the disposable shapes equal production: the live columns, content_chk and the write guard md5", async () => {
    const built = (await db.query(`SELECT a.attname::text c, format_type(a.atttypid, a.atttypmod) t, a.attnotnull nn, pg_get_expr(d.adbin, d.adrelid) def
        FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
       WHERE a.attrelid = 'public.verse_resources'::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`)).rows.map((r) => [r.c, r.t, r.nn, r.def]);
    assert.deepEqual(built, LIVE_COLUMNS);
    assert.equal(await md5(await contentDef()), CONTENT_MD5);
    assert.equal((await one("SELECT md5(pg_get_functiondef('public.media_safety_admission_write_guard_v1()'::regprocedure)) m")).m, GUARD_MD5);
  });

  await check("C1 before 29 (070 reproduced): the API's scrub fails 23514 for every deleted type; a deletion leaves its check open", async () => {
    for (const type of ["file", "image", "pdf", "link", "text"]) {
      const id = await resource({ type, status: "deleted" });
      const e = await errorOf(scrub(id));
      assert.equal(e?.code, "23514", type);
      assert.match(e?.message || "", /verse_resources_content_chk/, type);
    }
    const id = await resource();
    const a = await admission(id);
    await del(id);
    assert.equal((await admissionState(a)).state, "checking", "no settle before 29");
  });

  await check("C2 29 refuses a drifted constraint and changes nothing; applies once; a re-run changes nothing", async () => {
    await db.query("ALTER TABLE verse_resources DROP CONSTRAINT verse_resources_content_chk, ADD CONSTRAINT verse_resources_content_chk CHECK (length(title) > 0)");
    const refused = await errorOf(db.query(migration));
    assert.match(refused?.message || "", /md5 is [0-9a-f]{32} \(expected e3cc54e42e29517b4b218b103459d1bf\)/);
    assert.equal(await exists("public.settle_deleted_resource_admission_v1()"), false, "nothing was created");
    assert.equal((await admissionState(pre.deletedOperationalAdmission)).state, "awaiting_review", "nothing was backfilled");
    await db.query(`ALTER TABLE verse_resources DROP CONSTRAINT verse_resources_content_chk, ADD CONSTRAINT verse_resources_content_chk ${LIVE_CHECKS.verse_resources_content_chk}`);
    assert.equal(await md5(await contentDef()), CONTENT_MD5);
    await db.query(migration);
    const applied = await contentDef();
    // PostgreSQL flattens the OR chain: the live expression with the one exemption appended, nothing else.
    assert.ok(applied.endsWith(" OR (status = 'deleted'::text)))"), applied);
    assert.equal(applied.replace(" OR (status = 'deleted'::text)", ""), LIVE_CHECKS.verse_resources_content_chk);
    assert.equal(await md5(applied), CONTENT_AFTER_29_MD5, "29 here yields exactly the live constraint after 29");
    await db.query(migration);
    assert.equal(await contentDef(), applied, "second run: nothing changed");
    cells.appliedDef = applied;
  });

  await check("C3 after 29: the scrub passes for every deleted type and keeps the access mode; an active or archived row still cannot be content-free; the 2.2.3 patch fails 23502", async () => {
    for (const type of ["file", "image", "pdf", "link", "text"]) {
      const id = await resource({ type, status: "deleted" });
      await scrub(id);
      const row = await one("SELECT title, storage_object_key, url, description, metadata, storage_access_mode FROM verse_resources WHERE id=$1", [id]);
      assert.deepEqual(row, { title: "[deleted]", storage_object_key: null, url: null, description: null, metadata: { cleanupStatus: "complete", bytesDisposition: "removed" }, storage_access_mode: "private" }, type);
      // Negative control: the 2.2.3 patch nulled storage_access_mode; against the live NOT NULL it fails 23502, as live.
      const old = await resource({ type, status: "deleted" });
      const e = await errorOf(db.query("UPDATE verse_resources SET storage_access_mode = NULL, title = '[deleted]', storage_object_key = NULL, url = NULL, description = NULL WHERE id = $1", [old]));
      assert.equal(e?.code, "23502", `${type}: the 2.2.3 scrub's NOT NULL failure is reproduced`);
      for (const status of ["active", "archived"]) {
        const live = await resource({ type, status });
        assert.equal((await errorOf(scrub(live)))?.code, "23514", `${type} ${status}`);
      }
    }
  });

  await check("C4 settle: a deleted resource's checking or operational hold is cancelled; everything else is untouched", async () => {
    for (const [label, spec] of [["checking", { state: "checking" }], ...OPERATIONAL.map((r) => [r, { state: "awaiting_review", holdReason: r }])]) {
      const id = await resource();
      const a = await admission(id, spec);
      await del(id);
      assert.deepEqual(await admissionState(a), { state: "cancelled", decided: true }, label);
      assert.deepEqual(await jobState(a), { status: "skipped", reason: "subject_deleted" }, `${label} job`);
    }
    const untouched = [
      ["classifier hold", { state: "awaiting_review", holdReason: "adult_policy_violation" }, "awaiting_review"],
      ["a person's hold", { state: "awaiting_review", holdReason: "screening_unavailable", human: { decision: "hold", reasonCodes: ["spam"] } }, "awaiting_review"],
      ["refused", { state: "refused", holdReason: "adult_policy_violation" }, "refused"],
      ["child-safety restricted", { state: "checking", assessment: { childSafety: { status: "suspicion" } } }, "checking"],
    ];
    for (const [label, spec, expected] of untouched) {
      const id = await resource();
      const a = await admission(id, spec);
      await del(id);
      assert.equal((await admissionState(a)).state, expected, label);
      assert.equal((await jobState(a)).status, "pending", `${label} job`);
    }
    const archived = await resource();
    const archivedAdmission = await admission(archived);
    await db.query("UPDATE verse_resources SET status='archived' WHERE id=$1", [archived]);
    assert.equal((await admissionState(archivedAdmission)).state, "checking", "archiving is not deletion");
    const other = await resource();
    const otherAdmission = await admission(other);
    const target = await resource();
    await admission(target);
    await del(target);
    assert.equal((await admissionState(otherAdmission)).state, "checking", "another resource's check");
    // A repeated deletion (deleted -> deleted) is not a new deletion; a check admitted later stays as it is.
    const again = await resource({ status: "deleted" });
    const late = await admission(again);
    await db.query("UPDATE verse_resources SET status='deleted' WHERE id=$1", [again]);
    assert.equal((await admissionState(late)).state, "checking", "deleted -> deleted");
    // The writer setting is restored inside the deleting session.
    const c = new pg.Client({ connectionString: db.connectionString });
    await c.connect();
    try {
      const id = await resource();
      await admission(id);
      await c.query("SELECT set_config('rora.media_safety_writer', 'outer', false)");
      await c.query("UPDATE verse_resources SET status='deleted', deleted_at=now() WHERE id=$1", [id]);
      assert.equal((await c.query("SELECT current_setting('rora.media_safety_writer', true) w")).rows[0].w, "outer");
    } finally { await c.end(); }
  });

  await check("C5 the live write guard still refuses a direct state change (RMS02)", async () => {
    const id = await resource();
    const a = await admission(id);
    const e = await errorOf(db.query("UPDATE media_admissions SET state='cancelled' WHERE id=$1", [a]));
    assert.equal(e?.code, "RMS02");
  });

  await check("C6 the backfill settled exactly the already-deleted operational hold", async () => {
    assert.deepEqual(await admissionState(pre.deletedOperationalAdmission), { state: "cancelled", decided: true });
    assert.equal((await admissionState(pre.deletedClassifierAdmission)).state, "awaiting_review", "classifier hold on a deleted resource");
    assert.equal((await admissionState(pre.activeOperationalAdmission)).state, "awaiting_review", "an active resource");
  });

  await check("C7 catalog: SECURITY DEFINER, EXECUTE for no API role; D-066: as service_role a deletion settles and the scrub passes", async () => {
    const row = await one(`SELECT p.prosecdef, has_function_privilege('service_role', p.oid, 'EXECUTE') sr,
        has_function_privilege('anon', p.oid, 'EXECUTE') anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') auth
      FROM pg_proc p WHERE p.oid = 'public.settle_deleted_resource_admission_v1()'::regprocedure`);
    assert.deepEqual(row, { prosecdef: true, sr: false, anon: false, auth: false });
    const id = await resource();
    const a = await admission(id, { state: "awaiting_review", holdReason: "screening_unavailable" });
    const c = new pg.Client({ connectionString: db.connectionString });
    await c.connect();
    try {
      await c.query("SET ROLE service_role");
      await c.query("UPDATE verse_resources SET status='deleted', deleted_at=now() WHERE id=$1", [id]);
      await scrub(id, c);
    } finally { await c.end(); }
    assert.equal((await admissionState(a)).state, "cancelled");
    assert.equal((await one("SELECT storage_object_key k FROM verse_resources WHERE id=$1", [id])).k, null);
  });

  await check("C8 rollback: NOT VALID with scrubbed rows kept; trigger gone; cancelled stays; second rollback no-op; re-apply; clean restore = live md5", async () => {
    const before = Number((await one("SELECT count(*) n FROM verse_resources")).n);
    await db.query(rollback);
    assert.equal(await contentDef(), `${LIVE_CHECKS.verse_resources_content_chk} NOT VALID`);
    assert.equal(Number((await one("SELECT count(*) n FROM verse_resources")).n), before, "no row lost");
    assert.equal((await errorOf(scrub(await resource({ status: "deleted" }))))?.code, "23514", "the old rule applies to new writes again");
    assert.equal(await exists("public.settle_deleted_resource_admission_v1()"), false);
    const id = await resource();
    const a = await admission(id);
    await del(id);
    assert.equal((await admissionState(a)).state, "checking", "no settle after the rollback");
    assert.equal((await admissionState(pre.deletedOperationalAdmission)).state, "cancelled", "cancelled stays cancelled");
    const restored = await contentDef();
    await db.query(rollback);
    assert.equal(await contentDef(), restored, "a second rollback changes nothing");
    await db.query(migration);
    assert.equal(await contentDef(), cells.appliedDef, "re-apply over the NOT VALID restore");
    // With no scrubbed rows left, the restored CHECK is validated and equals production.
    await db.query("DELETE FROM verse_resources WHERE storage_object_key IS NULL AND url IS NULL AND description IS NULL");
    await db.query(rollback);
    assert.equal(await md5(await contentDef()), CONTENT_MD5);
    assert.equal((await one("SELECT convalidated v FROM pg_constraint WHERE conrelid='public.verse_resources'::regclass AND conname='verse_resources_content_chk'")).v, true);
  });
} finally {
  await db.stop?.();
}
const receipt = { proof: "resourceDeletionCompletes", migration: "PLATFORM_SWEEP_2026-11-02_29_resource_deletion_completes.sql",
  liveContentMd5: CONTENT_MD5, liveGuardMd5: GUARD_MD5, appliedDefinition: cells.appliedDef,
  passed: cells.filter((c) => typeof c === "string").length, cells: cells.filter((c) => typeof c === "string") };
if (opts.out) writeFileSync(opts.out, JSON.stringify(receipt, null, 2) + "\n");
process.stdout.write(`${receipt.passed}/9 cells passed\n`);
