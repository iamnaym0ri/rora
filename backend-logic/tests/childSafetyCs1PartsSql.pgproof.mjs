// CS-1 chunk 2a (PS-SAFE-API-906): migration PLATFORM_SWEEP 15 (scan parts) on the disposable
// PostgreSQL helper (postgres:17). The admission builder is MEDIA_SAFETY 04's reviewed text, verbatim
// (its md5 equals the live definition read on 30 Oct), beside the reviewed class, capability and revision
// functions (MEDIA_SAFETY 01), the stage table (2026-09-10) and the stage cleaner (MEDIA_SAFETY 15),
// all taken verbatim from the migrations that created them. Fixture rows only; no media bytes.
//
//   node tests/childSafetyCs1PartsSql.pgproof.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";
import crypto from "node:crypto";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
const { storeScanParts } = await import("../mediaArch/knownContent/parts/scanPartStore.js");
const { buildMediaAdmission, expandScanParts } = await import("../shared/mediaAdmission.js");

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r/g, "");
const slice = (text, start, end) => {
  const a = text.indexOf(start); assert.ok(a >= 0, `missing ${start}`);
  const b = text.indexOf(end, a); assert.ok(b >= 0, `missing end ${end}`);
  return text.slice(a, b + end.length);
};
const ms01 = read("../scripts/sql/MEDIA_SAFETY_2026-10-06_01_media_admissions.sql");
const ms04 = read("../scripts/sql/MEDIA_SAFETY_2026-10-06_04_admission_holds.sql");
const ms15 = read("../scripts/sql/MEDIA_SAFETY_2026-10-06_15_stage_lifetime.sql");
const staging = read("../scripts/sql/2026-09-10_user_media_staging.sql");
const m15 = read("../scripts/sql/PLATFORM_SWEEP_2026-10-30_15_scan_parts.sql");
const m15Rollback = read("../scripts/sql/PLATFORM_SWEEP_2026-10-30_15_scan_parts.rollback.sql");
// The worker's post-path read (embed-worker/rora_embed_worker.py VIDEO_PARTS_SQL), verbatim, psycopg %s -> $n.
const workerSource = readFileSync(new URL("../../embed-worker/rora_embed_worker.py", import.meta.url), "utf8");
const VIDEO_PARTS_SQL = (() => { const m = workerSource.match(/VIDEO_PARTS_SQL = """([\s\S]*?)"""/); assert.ok(m, "VIDEO_PARTS_SQL"); let i = 0; return m[1].replace(/%s/g, () => `$${++i}`); })();
const classFns = slice(ms01, "CREATE OR REPLACE FUNCTION public.media_safety_media_class_v1", "'UTF8')), 'hex')\n$$;");
const builder04 = slice(ms04, "CREATE OR REPLACE FUNCTION public.media_safety_build_admission_v1", "\nEND $$;");
const cleaner = slice(ms15, "CREATE OR REPLACE FUNCTION public.claim_expired_media_uploads_v1", "\nEND $$;");
const stageTable = slice(staging, "CREATE TABLE public.media_upload_stages (", "\n);");
const reserveFn = slice(staging, "CREATE FUNCTION public.reserve_media_upload_v1", "\nEND $$;");
const finishFn = slice(staging, "CREATE FUNCTION public.finish_media_upload_v1", "\nEND $$;");
// The staging migration's grants for the two functions used here (it also names three this proof doesn't create).
assert.ok(staging.includes("GRANT EXECUTE ON FUNCTION reserve_media_upload_v1(text,bigint,text,text,text,text,text,bigint,text,text),finish_media_upload_v1(uuid,text),"));
const stagingGrants = `REVOKE ALL ON FUNCTION reserve_media_upload_v1(text,bigint,text,text,text,text,text,bigint,text,text),finish_media_upload_v1(uuid,text) FROM PUBLIC,anon,authenticated;
  GRANT EXECUTE ON FUNCTION reserve_media_upload_v1(text,bigint,text,text,text,text,text,bigint,text,text),finish_media_upload_v1(uuid,text) TO service_role;`;
const LIVE_MD5 = "aef433f5a9ec2b9f6ca58b450c27789e";
const BUILDER_SIG = "public.media_safety_build_admission_v1(text,text,bigint,jsonb,integer,jsonb,text)";

const db = await startDisposablePostgres("cs1-parts-sql", { dataTmpfsMb: 96, image: "postgres:17" });
let checks = 0;
const check = async (label, fn) => { await fn(); checks += 1; process.stdout.write(`PASS ${label}\n`); };
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const refusal = async (promise) => promise.then(() => null, (error) => error);
async function asRole(role, fn) {
  const client = new pg.Client({ connectionString: db.connectionString });
  await client.connect();
  try { await client.query(`SET ROLE ${role}`); return await fn(client); } finally { await client.end(); }
}
const OWNER = 7001, OTHER = 7002, BUCKET = "private-media";
const sha = (n) => n.toString(16).padStart(64, "0");
const PDF = { sha: sha(0xa1), key: "verses/9/resources/doc.pdf" };
const MP4 = { sha: sha(0xb1), key: "main/messages/1/7001/clip.mp4" };
const JPG = { sha: sha(0xc1), key: "main/messages/1/7001/photo.jpg" };
const md5 = async () => (await one(`SELECT md5(replace(pg_get_functiondef('${BUILDER_SIG}'::regprocedure), chr(13), '')) m`)).m;
let seq = 0;
async function stage({ owner = OWNER, key, digest, mime, status = "stored", use = "upload", audience = "owner", authority = "owned", bucket = BUCKET, expires = "24 hours" }) {
  seq += 1;
  return (await one(`INSERT INTO media_upload_stages (request_key, bucket, object_key, owner_user_id, authority, intended_use, intended_audience, sha256, size_bytes, mime_type, status, expires_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1000 + $9, $10, $11, clock_timestamp() + $12::interval) RETURNING id`,
  [sha(0x100000 + seq), bucket, key, owner, authority, use, audience, digest, seq, mime, status, expires])).id;
}
async function partStages(parent, count, { owner = OWNER, use = `scan_part:${parent.sha}`, kindBase = 0x200000 } = {}) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const digest = sha(kindBase + seq + 1);
    out.push({ stageId: await stage({ owner, key: `scan-parts/${owner}/${parent.sha.slice(0, 8)}-${seq}.jpg`, digest, mime: "image/jpeg", use }), sha256: digest });
  }
  return out;
}
const register = (parent, parts, { owner = OWNER, cls = "pdf", kinds } = {}) => db.query(
  `SELECT register_media_scan_parts_v1($1, $2, $3, $4, $5, 'cs1-parts.v1', $6::jsonb) r`,
  [owner, BUCKET, parent.key, parent.sha, cls, JSON.stringify(parts.map((p, i) => ({ stageId: p.stageId, sha256: p.sha256, kind: (kinds || [])[i] || (cls === "video" ? "video_cover" : i === 0 ? "pdf_page" : "pdf_image") })))]);
const object = (o, mime, cls) => ({ objectId: null, bucket: BUCKET, objectKey: o.key, sha256: o.sha, mime, class: cls, bytes: 4000 });
const build = (fn, objects, owner = OWNER) => one(`SELECT ${fn}('main_dm_message', 'm1', $1, $2::jsonb, 0, NULL, NULL) a`, [owner, JSON.stringify(objects)]).then((r) => r.a);
const strip = (a) => { const { id: _id, ...rest } = a; return rest; };

try {
  await db.query(`DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END $$;
    CREATE TABLE public.rora (id bigint PRIMARY KEY);
    CREATE TABLE public.owned_media_objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket text, object_key text, owner_user_id bigint, audience text, provenance text);
    CREATE SCHEMA storage; CREATE TABLE storage.buckets (id text PRIMARY KEY, public boolean NOT NULL);
    CREATE TABLE storage.objects (bucket_id text, name text, metadata jsonb, PRIMARY KEY (bucket_id, name));
    INSERT INTO storage.buckets VALUES ('private-media', false);
    CREATE FUNCTION public.media_account_unavailable_v1(bigint) RETURNS boolean LANGUAGE sql AS 'SELECT false';
    CREATE TABLE public.moderation_policy_versions (id uuid PRIMARY KEY);
    CREATE TABLE public.channel_hub_attachment_stages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_user_id bigint NOT NULL,
      storage_bucket text NOT NULL, storage_object_key text NOT NULL, sha256 text NOT NULL, status text NOT NULL DEFAULT 'uploaded');
    CREATE TABLE public.media_admissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), state text NOT NULL, objects jsonb NOT NULL);
    CREATE TABLE public.media_storage_references (bucket text, object_key text, active boolean);
    INSERT INTO rora VALUES (${OWNER}), (${OTHER});`);
  await db.query(stageTable + ";");
  await db.query(classFns);
  await db.query(builder04 + ";");
  await db.query(cleaner + ";");
  await db.query(reserveFn + ";");
  await db.query(finishFn + ";");
  await db.query(stagingGrants);
  // The reviewed builder under a second name, to compare outputs with the replaced one.
  await db.query((builder04 + ";").replace("public.media_safety_build_admission_v1(", "public.reviewed_build_admission_v0("));

  await check("guard: the reviewed MEDIA_SAFETY 04 builder text has the live md5; a drifted definition stops migration 15", async () => {
    assert.equal(await md5(), LIVE_MD5);
    const drifted = (builder04 + ";").replace("DECLARE api jsonb", "DECLARE drift integer; api jsonb");
    await db.query(drifted);
    const err = await refusal(db.query(m15));
    assert.match(String(err?.message), /differs from the reviewed definition/);
    assert.equal(await one(`SELECT to_regclass('public.media_scan_part_sets') t`).then((r) => r.t), null, "nothing applied");
    await db.query(builder04 + ";");
    assert.equal(await md5(), LIVE_MD5);
  });

  await check("apply: migration 15 applies on the reviewed builder (one statement replaced, the expansion call added, nothing else) and re-applies (idempotent)", async () => {
    await db.query(m15);
    const def = (await one(`SELECT pg_get_functiondef('${BUILDER_SIG}'::regprocedure) d`)).d;
    assert.ok(def.includes("public.media_safety_expand_parts_v1(objects, p_owner)"));
    assert.ok(def.includes("WHERE NOT (e ? 'coveredByParts')"));
    const body = (text) => { const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim()); return lines.slice(lines.findIndex((l) => l.startsWith("AS $$")) + 1, -1); };
    const before = body(builder04), after = body(def);
    const removed = before.filter((l) => !after.includes(l));
    assert.deepEqual(removed, ["  SELECT coalesce(array_agg(DISTINCT e ->> 'class'), '{}') INTO classes FROM jsonb_array_elements(objects) e;"]);
    await db.query(m15);
  });

  await check("grants: anon/authenticated read nothing and call nothing; service_role reads, registers and expands but cannot write the tables or call the builder", async () => {
    for (const role of ["anon", "authenticated"]) {
      await asRole(role, async (c) => {
        assert.equal((await refusal(c.query("SELECT 1 FROM media_scan_part_sets")))?.code, "42501");
        assert.equal((await refusal(c.query("SELECT 1 FROM media_scan_parts")))?.code, "42501");
        assert.equal((await refusal(c.query(`SELECT register_media_scan_parts_v1(1, 'b', 'k', '${sha(1)}', 'pdf', 's', '[]'::jsonb)`)))?.code, "42501");
        assert.equal((await refusal(c.query(`SELECT media_safety_expand_parts_v1('[]'::jsonb, 1)`)))?.code, "42501");
      });
    }
    await asRole("service_role", async (c) => {
      await c.query("SELECT count(*) FROM media_scan_part_sets");
      assert.equal((await refusal(c.query(`INSERT INTO media_scan_part_sets (parent_bucket, parent_object_key, parent_sha256, owner_user_id, parent_class, part_count, scanner)
        VALUES ('b', 'k', '${sha(1)}', ${OWNER}, 'pdf', 1, 's')`)))?.code, "42501");
      assert.deepEqual((await c.query(`SELECT media_safety_expand_parts_v1('[]'::jsonb, 1) e`)).rows[0].e, [], "the API may expand (slot admissions)");
      assert.equal((await refusal(c.query(`SELECT media_safety_build_admission_v1('post', '1', 1, '[]'::jsonb, 0, NULL, NULL)`)))?.code, "42501", "the builder stays trigger-only");
      const err = await refusal(c.query(`SELECT register_media_scan_parts_v1(1, 'b', 'k', '${sha(1)}', 'pdf', 's', '[]'::jsonb)`));
      assert.match(String(err?.message), /media_scan_parts_invalid/, "the function runs for service_role and refuses the empty set");
    });
  });

  let pdfParts;
  await check("register: the parent must be the owner's upload of those bytes; every part a stored private jpeg stage created for that parent", async () => {
    await stage({ key: PDF.key, digest: PDF.sha, mime: "application/pdf", authority: "resource", audience: "private" });
    pdfParts = await partStages(PDF, 3);
    const unknownParent = await refusal(register({ ...PDF, sha: sha(0xdead) }, pdfParts));
    assert.match(String(unknownParent?.message), /media_scan_parent_unknown/);
    assert.match(String((await refusal(register(PDF, pdfParts, { owner: OTHER })))?.message), /media_scan_parent_unknown/);
    const stranger = await partStages(PDF, 1, { owner: OTHER });
    assert.match(String((await refusal(register(PDF, [...pdfParts.slice(0, 2), stranger[0]])))?.message), /media_scan_part_unknown/);
    const otherUse = await partStages(PDF, 1, { use: "upload" });
    assert.match(String((await refusal(register(PDF, [...pdfParts.slice(0, 2), otherUse[0]])))?.message), /media_scan_part_unknown/);
    const forgedDigest = [{ ...pdfParts[0], sha256: sha(0xbeef) }, ...pdfParts.slice(1)];
    assert.match(String((await refusal(register(PDF, forgedDigest)))?.message), /media_scan_part_unknown/);
    assert.match(String((await refusal(register(PDF, [pdfParts[0], pdfParts[0], pdfParts[1]])))?.message), /media_scan_part_unknown/, "a stage counts once");
    assert.match(String((await refusal(register(PDF, pdfParts, { cls: "pdf", kinds: ["page", "pdf_image", "pdf_image"] })))?.message), /media_scan_parts_invalid/);
    assert.equal((await register(PDF, pdfParts)).rows[0].r.registered, 3);
    assert.equal((await register(PDF, pdfParts)).rows[0].r.registered, 3, "registering again replaces the set");
    assert.equal(Number((await one("SELECT count(*) n FROM media_scan_parts")).n), 3);
  });

  await check("builder: a PDF with a complete set is checked automatically — parts appended as image objects, the parent covered, suitability.image required", async () => {
    const a = await build("media_safety_build_admission_v1", [object(PDF, "application/pdf", "pdf")]);
    assert.equal(a.state, "checking");
    assert.equal(a.hold_reason, null);
    assert.deepEqual(a.required_capabilities, ["suitability.image"]);
    assert.equal(a.objects.length, 4);
    assert.equal(a.objects[0].coveredByParts, 3);
    a.objects.slice(1).forEach((p, i) => {
      assert.equal(p.class, "image"); assert.equal(p.mime, "image/jpeg"); assert.equal(p.partOf, PDF.sha); assert.equal(p.partOrdinal, i);
      assert.equal(p.sha256, pdfParts[i].sha256); assert.equal(p.partBucket, BUCKET); assert.ok(p.partKey.startsWith("scan-parts/"));
      assert.equal(p.objectKey, undefined, "never named as objectKey (the cleaner and the slot release match that field)");
      assert.equal(p.objectId, undefined);
    });
    const reviewed = await build("reviewed_build_admission_v0", [object(PDF, "application/pdf", "pdf")]);
    assert.equal(reviewed.state, "awaiting_review"); assert.equal(reviewed.hold_reason, "unsupported_media_class");
    assert.notEqual(a.revision, reviewed.revision, "the parts are part of the revision");
  });

  await check("builder fails closed: no set, an incomplete set, an expired or cleaned part, another owner, a different class or different bytes all hold for a person as before", async () => {
    const held = async (objs, owner, label) => {
      const a = await build("media_safety_build_admission_v1", objs, owner);
      assert.equal(a.state, "awaiting_review", label); assert.equal(a.hold_reason, "unsupported_media_class", label);
      assert.ok(!a.objects.some((o) => o.partOf || o.coveredByParts), label);
    };
    await held([object({ key: "x/other.pdf", sha: sha(0xa2) }, "application/pdf", "pdf")], OWNER, "no set");
    await held([object(PDF, "application/pdf", "pdf")], OTHER, "other owner");
    await held([object({ ...PDF, sha: sha(0xa3) }, "application/pdf", "pdf")], OWNER, "different bytes");
    await held([object(PDF, "audio/mpeg", "audio")], OWNER, "different class");
    await db.query("UPDATE media_upload_stages SET expires_at = clock_timestamp() - interval '1 second' WHERE id = $1", [pdfParts[1].stageId]);
    await held([object(PDF, "application/pdf", "pdf")], OWNER, "expired part");
    await db.query("UPDATE media_upload_stages SET expires_at = clock_timestamp() + interval '24 hours', status = 'cleanup' WHERE id = $1", [pdfParts[1].stageId]);
    await held([object(PDF, "application/pdf", "pdf")], OWNER, "part being cleaned");
    await db.query("UPDATE media_upload_stages SET status = 'stored' WHERE id = $1", [pdfParts[1].stageId]);
    await db.query("DELETE FROM media_upload_stages WHERE id = $1", [pdfParts[2].stageId]);
    assert.equal(Number((await one("SELECT count(*) n FROM media_scan_parts")).n), 2, "the part row went with its stage");
    await held([object(PDF, "application/pdf", "pdf")], OWNER, "incomplete set");
    pdfParts = [...pdfParts.slice(0, 2), ...(await partStages(PDF, 1))];
    await register(PDF, pdfParts);
    assert.equal((await build("media_safety_build_admission_v1", [object(PDF, "application/pdf", "pdf")])).state, "checking");
  });

  await check("builder: a video with registered covers keeps its own check and adds suitability.image for the covers", async () => {
    await stage({ key: MP4.key, digest: MP4.sha, mime: "video/mp4" });
    const covers = await partStages(MP4, 2);
    await register(MP4, covers, { cls: "video" });
    const a = await build("media_safety_build_admission_v1", [object(MP4, "video/mp4", "video")]);
    assert.equal(a.state, "checking");
    assert.deepEqual(a.required_capabilities, ["suitability.image", "suitability.video"]);
    assert.equal(a.objects[0].parts, 2); assert.equal(a.objects[0].coveredByParts, undefined, "a video is still screened itself");
    assert.deepEqual(a.objects.slice(1).map((o) => o.partKind), ["video_cover", "video_cover"]);
  });

  await check("video fails closed (chunk 2c): a registered cover set missing a part lists every part WITHOUT a location, so the worker can never pass it", async () => {
    const coverStages = (await db.query("SELECT st.id FROM media_scan_parts p JOIN media_upload_stages st ON st.id = p.part_stage_id WHERE p.parent_sha256 = $1 ORDER BY p.ordinal", [MP4.sha])).rows;
    await db.query("UPDATE media_upload_stages SET expires_at = clock_timestamp() - interval '1 second' WHERE id = $1", [coverStages[0].id]);
    const a = await build("media_safety_build_admission_v1", [object(MP4, "video/mp4", "video")]);
    assert.equal(a.state, "checking");
    assert.deepEqual(a.required_capabilities, ["suitability.image", "suitability.video"]);
    assert.equal(a.objects[0].partsUnavailable, true);
    const placeholders = a.objects.slice(1);
    assert.equal(placeholders.length, 2);
    for (const p of placeholders) {
      assert.equal(p.partUnavailable, true); assert.equal(p.partOf, MP4.sha);
      assert.equal(p.partKey, undefined); assert.equal(p.partBucket, undefined); assert.equal(p.objectKey, undefined);
      assert.match(p.sha256, /^[0-9a-f]{64}$/, "the registered digest, so the decision writer's digest check names it");
    }
    // Every registered part row gone (its stages purged): one placeholder with no digest.
    await db.query("DELETE FROM media_scan_parts WHERE parent_sha256 = $1", [MP4.sha]);
    const b = await build("media_safety_build_admission_v1", [object(MP4, "video/mp4", "video")]);
    assert.equal(b.objects.length, 2); assert.equal(b.objects[1].partUnavailable, true); assert.equal(b.objects[1].sha256, null);
    // A PDF's incomplete set is still simply held for a person (no placeholders).
    const pdfStage = (await db.query("SELECT st.id FROM media_scan_parts p JOIN media_upload_stages st ON st.id = p.part_stage_id WHERE p.parent_sha256 = $1 ORDER BY p.ordinal LIMIT 1", [PDF.sha])).rows[0];
    await db.query("UPDATE media_upload_stages SET expires_at = clock_timestamp() - interval '1 second' WHERE id = $1", [pdfStage.id]);
    const c = await build("media_safety_build_admission_v1", [object(PDF, "application/pdf", "pdf")]);
    assert.equal(c.state, "awaiting_review"); assert.equal(c.objects.length, 1);
    await db.query("UPDATE media_upload_stages SET expires_at = clock_timestamp() + interval '24 hours' WHERE id = $1", [pdfStage.id]);
  });

  await check("post path (chunk 2c): the worker's VIDEO_PARTS_SQL, verbatim, answers every registered cover, null stage columns for one no longer stored, nothing for another owner or no set", async () => {
    const v = { key: "posts/7001/clip.mp4", sha: sha(0xb7) };
    await stage({ key: v.key, digest: v.sha, mime: "video/mp4", status: "published" });
    const covers = await partStages(v, 2);
    await register(v, covers, { cls: "video" });
    const rows = async (owner, parent = v) => (await db.query(VIDEO_PARTS_SQL, [BUCKET, parent.key, parent.sha, owner])).rows;
    const full = await rows(OWNER);
    assert.equal(full.length, 2);
    assert.deepEqual(full.map((r) => [Number(r.part_count), r.sha256, r.kind]), covers.map((c) => [2, c.sha256, "video_cover"]));
    await db.query("UPDATE media_upload_stages SET expires_at = clock_timestamp() - interval '1 second' WHERE id = $1", [covers[1].stageId]);
    const partial = await rows(OWNER);
    assert.equal(partial.length, 2); assert.equal(partial[1].bucket, null, "the worker turns this into a hold (video_part_targets -> None)");
    assert.equal((await rows(OTHER)).length, 0);
    assert.equal((await rows(OWNER, { key: "posts/7001/other.mp4", sha: sha(0xb8) })).length, 0);
    assert.equal((await rows(OWNER, { ...v, sha: sha(0xb9) })).length, 0, "different bytes");
  });

  await check("regression: inputs without registered parts build exactly what the reviewed builder builds (image, video, mixed, unresolved, API hold)", async () => {
    const cases = [
      [[object(JPG, "image/jpeg", "image")], 0, null],
      [[object({ key: "v.mov", sha: sha(0xb9) }, "video/quicktime", "video"), object(JPG, "image/jpeg", "image")], 0, null],
      [[object({ key: "t.txt", sha: sha(0xd1) }, "text/plain", "text")], 0, null],
      [[object(JPG, "image/jpeg", "image")], 1, null],
      [[object(JPG, "image/jpeg", "image")], 0, { hold: { stage: "human", reason: "admission_mode_hold_all" }, revision: sha(0xe1) }],
    ];
    for (const [objs, unresolved, api] of cases) {
      const q = (fn) => one(`SELECT ${fn}('main_dm_message', 'm2', $1, $2::jsonb, $3, $4::jsonb, 'td') a`, [OWNER, JSON.stringify(objs), unresolved, api ? JSON.stringify(api) : null]).then((r) => strip(r.a));
      assert.deepEqual(await q("media_safety_build_admission_v1"), await q("reviewed_build_admission_v0"));
    }
  });

  await check("lifecycle: an open admission keeps its parent's stage but never its parts — part images are cleaned 24 h after reservation", async () => {
    const a = await build("media_safety_build_admission_v1", [object(PDF, "application/pdf", "pdf")]);
    await db.query("INSERT INTO media_admissions (state, objects) VALUES ('checking', $1::jsonb)", [JSON.stringify(a.objects)]);
    await db.query("UPDATE media_upload_stages SET expires_at = clock_timestamp() - interval '1 minute' WHERE object_key = $1 OR intended_use = $2", [PDF.key, `scan_part:${PDF.sha}`]);
    const claimed = (await db.query("SELECT object_key FROM claim_expired_media_uploads_v1(20)")).rows.map((r) => r.object_key);
    assert.ok(!claimed.includes(PDF.key), "the parent waiting on its admission is kept");
    for (const p of a.objects.slice(1)) assert.ok(claimed.includes(p.partKey), "each part is claimed for cleanup");
    // The slot release's publish predicate (MEDIA_SAFETY 07) names stages by objectId/objectKey only.
    const published = Number((await one(`SELECT count(*) n FROM media_upload_stages st WHERE EXISTS (SELECT 1 FROM jsonb_array_elements($1::jsonb) o
      WHERE (o ->> 'objectId' IS NOT NULL AND o ->> 'objectId' = st.object_id::text)
         OR (o ->> 'objectKey' IS NOT NULL AND o ->> 'objectKey' = st.object_key AND coalesce(o ->> 'bucket', st.bucket) = st.bucket)) AND st.intended_use LIKE 'scan_part:%'`, [JSON.stringify(a.objects)])).n);
    assert.equal(published, 0);
  });

  await check("deletion: removing the owner removes their sets and parts (rora ON DELETE CASCADE, classified in the deletion manifest)", async () => {
    await db.query(`INSERT INTO rora VALUES (7003)`);
    const p = { key: "verses/9/resources/7003.pdf", sha: sha(0xa7) };
    await stage({ owner: 7003, key: p.key, digest: p.sha, mime: "application/pdf", authority: "resource", audience: "private" });
    await register(p, await partStages(p, 2, { owner: 7003 }), { owner: 7003 });
    assert.equal(Number((await one("SELECT count(*) n FROM media_scan_part_sets WHERE owner_user_id = 7003")).n), 1);
    await db.query("DELETE FROM rora WHERE id = 7003");
    assert.equal(Number((await one("SELECT count(*) n FROM media_scan_part_sets WHERE owner_user_id = 7003")).n), 0);
    assert.equal(Number((await one("SELECT count(*) n FROM media_scan_parts WHERE parent_sha256 = $1", [p.sha])).n), 0);
  });

  await check("API half on real SQL: storeScanParts reserves and finishes owned scan_part stages and registers them (as service_role); the slot path's expandScanParts and the builder then see the same parts", async () => {
    const service = new pg.Client({ connectionString: db.connectionString });
    await service.connect();
    try {
      await service.query("SET ROLE service_role");
      const rest = createPgRestSubset(service);
      // Storage double: an upload records the object the way finish_media_upload_v1 checks for it.
      const storage = { from: (bucket) => ({
        upload: async (key, bytes) => { await db.query("INSERT INTO storage.objects VALUES ($1, $2, jsonb_build_object('size', $3::bigint))", [bucket, key, bytes.length]); return { error: null }; },
        download: async () => ({ data: null, error: { message: "unused" } }) }) };
      const client = { rpc: (name, args) => rest.rpc(name, args), storage };
      const doc = { key: "verses/9/resources/real.pdf", sha: sha(0xaa1) };
      await stage({ key: doc.key, digest: doc.sha, mime: "application/pdf", authority: "resource", audience: "private" });
      const jpegs = [Buffer.from("page-0"), Buffer.from("image-0")];
      const out = await storeScanParts({ client, ownerId: OWNER, bucket: BUCKET, parentKey: doc.key, parentSha256: doc.sha, parentClass: "pdf",
        parts: [{ bytes: jpegs[0], mime: "image/jpeg", kind: "pdf_page", index: 0 }, { bytes: jpegs[1], mime: "image/jpeg", kind: "pdf_image", index: 0 }], log: { warn: (f) => { throw new Error(JSON.stringify(f)); } } });
      assert.deepEqual(out, { registered: 2 });
      const rows = (await db.query(`SELECT s.status, s.authority, s.intended_audience, s.intended_use, s.mime_type, s.object_id IS NOT NULL owned, p.kind
        FROM media_scan_parts p JOIN media_upload_stages s ON s.id = p.part_stage_id WHERE p.parent_sha256 = $1 ORDER BY p.ordinal`, [doc.sha])).rows;
      assert.deepEqual(rows.map((r) => [r.status, r.authority, r.intended_audience, r.intended_use, r.mime_type, r.owned, r.kind]),
        [["stored", "owned", "owner", `scan_part:${doc.sha}`, "image/jpeg", true, "pdf_page"], ["stored", "owned", "owner", `scan_part:${doc.sha}`, "image/jpeg", true, "pdf_image"]]);
      // A retry is the same two stages, registered again.
      assert.deepEqual(await storeScanParts({ client, ownerId: OWNER, bucket: BUCKET, parentKey: doc.key, parentSha256: doc.sha, parentClass: "pdf",
        parts: [{ bytes: jpegs[0], mime: "image/jpeg", kind: "pdf_page", index: 0 }, { bytes: jpegs[1], mime: "image/jpeg", kind: "pdf_image", index: 0 }], log: { warn() {} } }), { registered: 2 });
      assert.equal(Number((await one("SELECT count(*) n FROM media_upload_stages WHERE intended_use = $1", [`scan_part:${doc.sha}`])).n), 2);
      // The slot path (Verse resources): the API's expansion through the database, then the shared builder.
      const parent = object(doc, "application/pdf", "pdf");
      const expanded = await expandScanParts([parent], OWNER, { db: rest });
      assert.equal(expanded.length, 3);
      const slot = buildMediaAdmission({ objects: expanded });
      assert.equal(slot.hold, null);
      assert.deepEqual(slot.requiredCapabilities, ["suitability.image"]);
      assert.deepEqual(slot.objects.slice(1).map((o) => o.sha256), jpegs.map((b) => crypto.createHash("sha256").update(b).digest("hex")));
      // The message path: the database's own builder sees the same parts.
      const built = await build("media_safety_build_admission_v1", [parent]);
      assert.equal(built.state, "checking");
      assert.deepEqual(built.objects.slice(1).map((o) => o.partKey), slot.objects.slice(1).map((o) => o.partKey));
      // Another owner's API call cannot register parts for this file.
      assert.deepEqual(await storeScanParts({ client, ownerId: OTHER, bucket: BUCKET, parentKey: doc.key, parentSha256: doc.sha, parentClass: "pdf",
        parts: [{ bytes: Buffer.from("x"), mime: "image/jpeg", kind: "pdf_page", index: 0 }], log: { warn() {} } }), { registered: 0, reason: "store_failed" });
    } finally {
      await service.end();
    }
  });

  await check("rollback: restores the reviewed builder exactly (live md5) and removes the registry; a PDF is held for a person again", async () => {
    await db.query(m15Rollback);
    assert.equal(await md5(), LIVE_MD5);
    assert.equal((await one(`SELECT to_regclass('public.media_scan_part_sets') t`)).t, null);
    const a = await build("media_safety_build_admission_v1", [object(PDF, "application/pdf", "pdf")]);
    assert.equal(a.state, "awaiting_review");
    await db.query(m15);
    assert.ok((await one(`SELECT pg_get_functiondef('${BUILDER_SIG}'::regprocedure) d`)).d.includes("media_safety_expand_parts_v1"));
  });

  process.stdout.write(`${checks}/${checks} checks passed\n`);
} finally {
  await db.stop();
}
