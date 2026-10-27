// VERSE-B6S2 CP-03 — Resource Core integrity on a disposable Postgres
// (LG-ALL-res-13, LG-ALL-res-05, S25).
//
// The REAL Resource Core service runs against a throwaway PostgreSQL 17 carrying
// the repository's own verse_resources migrations (2026-06-20, -21, -23), through
// tests/helpers/pgRestSubset.mjs. Storage is a double (__deps), and the purge is
// observed in the database itself: claim_media_removal_v1 is a stub that records
// each claim in proof_purge_claims and answers "nothing to claim".
//
//   P1  catalog: verse_resources.metadata is NOT NULL DEFAULT '{}'.
//   P2  predicate: NOT (metadata @> {"authority": X}) keeps every library row and
//       drops the three managed authorities; the tempting
//       `metadata->>'authority' NOT IN (…)` drops every library row as well.
//   P3  the service's library list returns library rows only.
//   P4  refused generic writes on managed images (edit, visibility, archive,
//       delete, attach; owner and moderator) issue NO write statement: every
//       row's xmin and content are unchanged and no purge was claimed.
//   P5  narrowing a Public file is refused the same way.
//   P6  controls: an ordinary delete writes the soft delete and claims its
//       purge; an ordinary edit saves.
//   P7  (CP-09) create → fresh read; a custom role with verse.resources.manage
//       creates and edits (S2-7); a member and an undefined role are refused
//       with no write statement.
//   P8  (CP-09, LG-ALL-res-06) archive → the row reads back archived and leaves
//       the member's list; a member can't archive (no write).
//   P8b (CP-05, LG-ALL-res-06 "no un-archive") restore = PATCH {status:"active"}:
//       the row reads back active (archived_at cleared) and is back in the
//       member's list; a member can't restore (no write).
//   P9  (CP-09, LG-ALL-res-09) a member reports a resource through the report
//       service: the report row and its "created" action (with the resource
//       snapshot) read back; the same report again is the open duplicate.
//   P10 (CP-09, LG-C-mod-03) a moderator resolves it with remove_target: the
//       report reads back resolved and the resource removed (gone from the
//       member's list); the same decision with restore_target is `replayed`
//       for the report and restores the resource. The report tables are the
//       live shape (moderationPlaneHardeningPgProof) plus the repository's
//       hardening and open-uniqueness migrations.
//   P11 (CP05-RECOVERY-01, migration #5) operation identity on create: before
//       #5 a keyed create is 503 reliable_operation_unavailable with no write;
//       #5 applies twice (nullable columns, the partial unique index); a keyed
//       create commits once and its resend is `replayed` with no write; a
//       different payload under the key is 409 with no write; the settlement
//       read says committed / not_found (and never shows another person's
//       operation); two concurrent sends of one operation commit ONE row;
//       a repeated delete or archive is `replayed` and rewrites nothing; a
//       removed item's operation reads committed_removed and its resend is 409.
//   P12 (iMac #916, SR-RESOPS-01/02/03) the whole command settles truthfully:
//       a failed placement replays and reads partially_applied (no write, no
//       link), an attached one completed with its shelf; a creator who left
//       reads 403 with nothing disclosed; a held upload whose check failed to
//       queue says stored-and-held (503 with details), reads not_queued, and its
//       resend queues the check into the REAL ledger from the stored bytes (one
//       upload, still held); a second failure is 503 again, never confirmed.
//
//   G (CP09-SRV-GAPS-01, turn 33): G10 pendingMine is the uploader's own held
//      uploads, each with its admission state (S2-26), and nobody else's; G12 a
//      refused byte read issues no URL and writes nothing, a viewer gets an API
//      content URL; G16 an action alone on a decided report changes the
//      resource and leaves the report row (xmin) and its history untouched.
//
// Run: node tests/verseB6S2ResourceIntegrityPgProof.mjs   (docker, postgres:17)
// Evidence: docs/reports/verse-batch6/stage2/evidence/s2-cp03-resource-integrity-pgproof.txt

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "pgproof-not-a-real-key";
process.env.RORA_PUBLIC_MEDIA_ORIGIN ||= "https://api.rora.test";
process.env.RORA_MEDIA_REFERENCE_SECRET ||= "b6s2-pgproof";
// P11: the keyed request fingerprint (verifierDigest) needs a verifier key.
process.env.RORA_VERIFIER_KEY_ACTIVE ||= "pgproof";
process.env.RORA_VERIFIER_KEY_PGPROOF ||= Buffer.alloc(32, 11).toString("base64");

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const sqlDir = path.join(here, "..", "scripts", "sql");
const service = await import("../verseArch/resources/verseResourceService.js");
const { createReport, patchReport } = await import("../verseArch/services/verseModerationService.js");

const results = [];
const check = (label, ok, detail = "") => { results.push({ label, ok: Boolean(ok), detail }); };

const VERSE = 61, OWNER = 7, MOD = 8, MEMBER = 9;
const ID = {
  LIB: "00000000-0000-4000-8000-000000000001",
  PUBFILE: "00000000-0000-4000-8000-000000000002",
  PRIVFILE: "00000000-0000-4000-8000-000000000003",
  WORK: "00000000-0000-4000-8000-000000000004",
  AVATAR: "00000000-0000-4000-8000-000000000005",
  HERO: "00000000-0000-4000-8000-000000000006",
  HELD: "00000000-0000-4000-8000-000000000007",
};
const MANAGED = [["showcase work image", ID.WORK, "showcase_work_image"], ["profile image", ID.AVATAR, "profile_image"], ["design visual", ID.HERO, "design_visual"]];

const pgdb = await startDisposablePostgres("b6s2-cp03", { image: "postgres:17" });
const client = new pg.Client({
  connectionString: pgdb.connectionString,
  // PostgREST answers bigint as a JSON number and timestamptz as ISO 8601.
  types: { getTypeParser: (oid, format) => (oid === 20 ? Number : oid === 1184 ? (v) => new Date(v).toISOString() : pg.types.getTypeParser(oid, format)) },
});
try {
  await client.connect();
  // Minimal neighbours of verse_resources: only the columns Resource Core reads.
  await client.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
    CREATE TABLE verses (verse_id bigint PRIMARY KEY, slug text, template_key text, is_predefined boolean DEFAULT false,
      owner_user_id bigint, visibility text, status text, compiled_payload jsonb DEFAULT '{}', governance jsonb);
    CREATE TABLE verse_memberships (id bigint PRIMARY KEY, verse_id bigint, user_id bigint, role text, subaccount_id bigint, status text, metadata jsonb DEFAULT '{}');
    CREATE TABLE proof_purge_claims (kind text, id text, claimed_at timestamptz DEFAULT clock_timestamp());
    CREATE FUNCTION lifecycle_hidden_subjects(p_type text, p_ids text[]) RETURNS TABLE(subject_id text) LANGUAGE sql AS $$ SELECT NULL::text WHERE false $$;
    CREATE FUNCTION claim_media_removal_v1(p_kind text, p_id text) RETURNS TABLE(kind text, entity_id text, claim_token uuid)
      LANGUAGE plpgsql AS $$ BEGIN INSERT INTO proof_purge_claims(kind, id) VALUES (p_kind, p_id); RETURN; END $$;
  `);
  for (const file of ["2026-06-20_verse_resources.sql", "2026-06-21_verse_resource_private_storage.sql", "2026-06-23_verse_resource_adapter_scopes.sql"]) {
    await client.query(fs.readFileSync(path.join(sqlDir, file), "utf8"));
  }
  // The report tables: the live shape, then the repository's migrations.
  const planeProof = fs.readFileSync(path.join(here, "moderationPlaneHardeningPgProof.mjs"), "utf8");
  const shapeAt = planeProof.indexOf("const LIVE_SHAPE = `") + "const LIVE_SHAPE = `".length;
  await client.query(planeProof.slice(shapeAt, planeProof.indexOf("`;", shapeAt)));
  for (const file of ["2026-08-20_moderation_plane_hardening.sql", "VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql",
    // Migration #4 (iMac SR-EE2-02, #851): report decisions in one transaction.
    "B6S2_2026-10-26_moderation_report_decision.sql"]) {
    await client.query(fs.readFileSync(path.join(sqlDir, file), "utf8"));
  }

  // P1 — the catalog fact the exclusion relies on.
  const meta = (await client.query(`SELECT is_nullable, column_default FROM information_schema.columns
    WHERE table_name = 'verse_resources' AND column_name = 'metadata'`)).rows[0];
  check("P1 metadata is NOT NULL with default '{}'", meta?.is_nullable === "NO" && /'\{\}'::jsonb/.test(meta?.column_default || ""), JSON.stringify(meta));
  let nullRefused = false;
  try {
    await client.query(`INSERT INTO verse_resources (verse_id, resource_type, title, url, metadata) VALUES (61, 'link', 't', 'https://x.test', NULL)`);
  } catch (err) { nullRefused = err.code === "23502"; }
  check("P1 a NULL metadata insert is refused (23502)", nullRefused);

  // Seed: the vitest fixture's shapes, on the real columns and CHECKs.
  await client.query(`INSERT INTO verses VALUES (61, 'harbour-wall', 'gallery_showcase', false, 7, 'public', 'active', '{}', NULL)`);
  await client.query(`INSERT INTO verse_memberships VALUES (1, 61, 7, 'owner', 9701, 'active', '{}'), (2, 61, 8, 'mod', 9702, 'active', '{}'), (3, 61, 9, 'member', 9703, 'active', '{}')`);
  const ins = (id, type, extra) => client.query(`INSERT INTO verse_resources (id, verse_id, resource_type, title, description, url, storage_bucket,
      storage_object_key, storage_access_mode, mime_type, visibility, status, moderation_status, metadata, created_by_user_id, created_at)
    VALUES ($1, 61, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'active', $11, $12::jsonb, 7, $13)`,
  [id, type, extra.title, extra.description || null, extra.url || null, extra.bucket || null, extra.key || null, extra.mode || "public",
    extra.mime || null, extra.visibility || "members", extra.moderation || "clean", JSON.stringify(extra.metadata || {}), `2026-10-2${id.slice(-1)}T00:00:00Z`]);
  await ins(ID.LIB, "text", { title: "Community guidelines", metadata: { body: "Be kind." } });
  await ins(ID.PUBFILE, "pdf", { title: "Guide", bucket: "rora-media", key: "verse/61/resources/guide.pdf", mode: "public", mime: "application/pdf", visibility: "public" });
  await ins(ID.PRIVFILE, "pdf", { title: "Notes", bucket: "rora-resource-private", key: "verse/61/resources/notes.pdf", mode: "private", mime: "application/pdf" });
  await ins(ID.WORK, "image", { title: "Showcase work image", bucket: "rora-resource-private", key: "verse/61/resources/w.png", mode: "private", mime: "image/png",
    metadata: { authority: "gallery_showcase.work", showcaseSlot: "main", bindingStatus: "bound" } });
  await ins(ID.AVATAR, "image", { title: "Profile avatar", bucket: "rora-resource-private", key: "verse/61/resources/a.png", mode: "private", mime: "image/png",
    metadata: { authority: "channel_hub.profile", profileSlot: "avatar", bindingStatus: "bound" } });
  await ins(ID.HERO, "image", { title: "Verse hero image", bucket: "rora-media", key: "verse/61/resources/hero.png", mode: "public", mime: "image/png", visibility: "public",
    metadata: { authority: "verse_creation_visual", visualSlot: "hero" } });
  await ins(ID.HELD, "pdf", { title: "Held", bucket: "rora-resource-private", key: "verse/61/resources/held.pdf", mode: "private", mime: "application/pdf",
    moderation: "removed", metadata: { mediaAdmission: { state: "pending" } } });
  const LIBRARY = [ID.LIB, ID.PUBFILE, ID.PRIVFILE, ID.HELD].sort();

  // P2 — the predicate, straight in SQL.
  // Literal, so the proof doesn't take the service's word for the list (and so
  // it runs, as a negative control, on a tree without the guard).
  const authorities = ["channel_hub.profile", "gallery_showcase.work", "verse_creation_visual"];
  check("P2 the service guards exactly these authorities",
    JSON.stringify(Object.keys(service.MANAGED_RESOURCE_AUTHORITIES || {}).sort()) === JSON.stringify(authorities));
  const kept = (await client.query(`SELECT id::text FROM verse_resources WHERE verse_id = 61
    AND ${authorities.map((_, i) => `NOT (metadata @> $${i + 1}::jsonb)`).join(" AND ")} ORDER BY id`,
  authorities.map((authority) => JSON.stringify({ authority })))).rows.map((r) => r.id);
  check("P2 NOT (metadata @> {authority}) keeps exactly the library rows", JSON.stringify(kept) === JSON.stringify(LIBRARY), kept.join(","));
  const trap = (await client.query(`SELECT id::text FROM verse_resources WHERE verse_id = 61 AND (metadata->>'authority') NOT IN ('channel_hub.profile','gallery_showcase.work','verse_creation_visual')`)).rows;
  check("P2 control: metadata->>'authority' NOT IN (…) also drops every library row (the NULL trap)", trap.length === 0, `${trap.length} rows`);

  // The service, over the real catalog.
  service.__deps.resolveRecipeInstance = async () => null;
  service.__deps.recordAudit = async () => ({ ok: true });
  service.__deps.observeContentChange = () => {};
  const deletedObjects = [];
  service.__deps.deleteResourceObject = async (target) => { deletedObjects.push(target); return { ok: true }; };
  const log = [];
  const db = createPgRestSubset(client, { log });
  const snapshot = async () => (await client.query(`SELECT id::text, xmin::text AS x, md5(row_to_json(r)::text) AS h FROM verse_resources r ORDER BY id`)).rows;
  const claims = async () => (await client.query(`SELECT kind, id FROM proof_purge_claims ORDER BY claimed_at`)).rows;
  const writesIn = (from) => log.slice(from).filter((entry) => ["insert", "update", "delete"].includes(entry.op));

  // P3 — library list.
  for (const [user, who] of [[OWNER, "owner"], [MOD, "moderator"], [MEMBER, "member"]]) {
    const listed = await service.listResources({ verseId: VERSE, userId: user }, {}, db);
    const ids = (listed.resources || []).map((r) => r.id).sort();
    check(`P3 ${who}'s library list has no managed image`, listed.ok && !ids.some((id) => MANAGED.some(([, m]) => m === id))
      && ids.includes(ID.LIB) && ids.includes(ID.PUBFILE) && ids.includes(ID.PRIVFILE), ids.join(","));
  }
  // Every library list statement (the page and, since turn 3, the caller's own
  // held uploads) is ordered newest first; each must carry the exclusion.
  const listStatements = log.filter((entry) => entry.op === "select" && entry.table === "verse_resources" && /ORDER BY "created_at" DESC/.test(entry.sql));
  const excluded = listStatements.filter((entry) => /NOT \("metadata" @>/.test(entry.sql)).length;
  check("P3 every library list statement carries the exclusion in SQL (not only a post-filter)",
    listStatements.length >= 3 && excluded === listStatements.length, `${excluded}/${listStatements.length} list statements with NOT (metadata @> …)`);

  // P4 — refused writes on managed images.
  const actions = [
    ["edit", (u, id) => service.updateResource({ verseId: VERSE, userId: u }, id, { title: "Renamed" }, db)],
    ["visibility", (u, id) => service.updateResource({ verseId: VERSE, userId: u }, id, { visibility: "owner_only" }, db)],
    ["archive", (u, id) => service.archiveResource({ verseId: VERSE, userId: u }, id, db)],
    ["delete", (u, id) => service.deleteResource({ verseId: VERSE, userId: u }, id, db)],
    ["attach", (u, id) => service.attachResource({ verseId: VERSE, userId: u }, id, { scope_type: "verse" }, db)],
  ];
  for (const [label, id, managedBy] of MANAGED) {
    for (const [action, run] of actions) {
      for (const [user, who] of [[OWNER, "owner"], [MOD, "moderator"]]) {
        const before = await snapshot();
        const mark = log.length;
        const result = await run(user, id);
        const after = await snapshot();
        const ok = result.ok === false && result.httpStatus === 409 && result.code === "RESOURCE_MANAGED_ELSEWHERE"
          && result.details?.managedBy === managedBy && writesIn(mark).length === 0
          && JSON.stringify(after) === JSON.stringify(before) && (await claims()).length === 0 && deletedObjects.length === 0;
        check(`P4 ${label}: ${action} as ${who} → 409, no write statement, xmin and content unchanged, no purge`, ok,
          `${result.code} writes=${writesIn(mark).length}`);
      }
    }
  }

  // P5 — narrowing a Public file.
  for (const visibility of ["members", "owner_only"]) {
    const before = await snapshot();
    const mark = log.length;
    const result = await service.updateResource({ verseId: VERSE, userId: OWNER }, ID.PUBFILE, { title: "Guide", visibility }, db);
    const ok = result.httpStatus === 409 && result.code === "RESOURCE_VISIBILITY_NARROWING_REFUSED"
      && writesIn(mark).length === 0 && JSON.stringify(await snapshot()) === JSON.stringify(before);
    check(`P5 public → ${visibility} refused with no write`, ok, `${result.code} writes=${writesIn(mark).length}`);
  }

  // P6 — controls.
  const edited = await service.updateResource({ verseId: VERSE, userId: MOD }, ID.LIB, { title: "House rules" }, db);
  const libRow = (await client.query(`SELECT title FROM verse_resources WHERE id = $1`, [ID.LIB])).rows[0];
  check("P6 an ordinary edit saves", edited.ok && libRow.title === "House rules");
  const removed = await service.deleteResource({ verseId: VERSE, userId: OWNER }, ID.PRIVFILE, db);
  const privRow = (await client.query(`SELECT status, deleted_at IS NOT NULL AS gone FROM verse_resources WHERE id = $1`, [ID.PRIVFILE])).rows[0];
  const claimed = await claims();
  check("P6 an ordinary delete soft-deletes and claims its purge", removed.ok && privRow.status === "deleted" && privRow.gone
    && claimed.length === 1 && claimed[0].kind === "resource" && claimed[0].id === ID.PRIVFILE, JSON.stringify(claimed));
  const widened = await service.updateResource({ verseId: VERSE, userId: OWNER }, ID.LIB, { visibility: "public" }, db);
  check("P6 a text resource changes visibility freely", widened.ok);

  // P7 (CP-09) — create, then a fresh read; a custom role with
  // verse.resources.manage creates and edits (S2-7); refusals write nothing.
  const made = await service.createResource({ verseId: VERSE, userId: OWNER },
    { resource_type: "link", title: "Visitor guide", url: "https://example.org/guide", visibility: "members" }, null, db);
  const madeRow = made.ok ? (await client.query(`SELECT title, url, visibility, status, moderation_status, created_by_user_id FROM verse_resources WHERE id = $1`, [made.resource.id])).rows[0] : null;
  const relisted = await service.listResources({ verseId: VERSE, userId: MEMBER }, {}, db);
  check("P7 a link resource is created: the row reads back, and a member's fresh list shows it", made.ok
    && madeRow?.title === "Visitor guide" && madeRow?.visibility === "members" && madeRow?.status === "active" && Number(madeRow?.created_by_user_id) === OWNER
    && relisted.resources?.some((r) => r.id === made.resource.id), JSON.stringify(madeRow));
  await client.query(`UPDATE verses SET governance = $1::jsonb WHERE verse_id = $2`,
    [JSON.stringify({ roles: [{ id: "curator", label: "Curator", capabilities: ["verse.resources.manage", "verse.resources.view"] }] }), VERSE]);
  await client.query(`INSERT INTO verse_memberships VALUES (4, $1, 10, 'member', 9704, 'active', '{"custom_role":"curator"}')`, [VERSE]);
  const byCurator = await service.createResource({ verseId: VERSE, userId: 10 },
    { resource_type: "link", title: "Opening hours", url: "https://example.org/hours", visibility: "members" }, null, db);
  const curatorEdit = byCurator.ok ? await service.updateResource({ verseId: VERSE, userId: 10 }, byCurator.resource.id, { title: "Opening hours (winter)" }, db) : null;
  const curatorRow = byCurator.ok ? (await client.query(`SELECT title, created_by_user_id FROM verse_resources WHERE id = $1`, [byCurator.resource.id])).rows[0] : null;
  check("P7 a custom role holding verse.resources.manage creates and edits (S2-7)", byCurator.ok && curatorEdit?.ok
    && curatorRow?.title === "Opening hours (winter)" && Number(curatorRow?.created_by_user_id) === 10, JSON.stringify({ byCurator: byCurator.code, curatorEdit: curatorEdit?.code }));
  const writeMark = log.length;
  const byMember = await service.createResource({ verseId: VERSE, userId: MEMBER },
    { resource_type: "link", title: "x", url: "https://example.org/x", visibility: "members" }, null, db);
  await client.query(`UPDATE verse_memberships SET metadata = '{"custom_role":"retired"}' WHERE id = 4`);
  const byRetired = await service.createResource({ verseId: VERSE, userId: 10 },
    { resource_type: "link", title: "y", url: "https://example.org/y", visibility: "members" }, null, db);
  check("P7 a plain member and a holder of an undefined role are refused 403, with no write statement",
    byMember.httpStatus === 403 && byRetired.httpStatus === 403 && writesIn(writeMark).length === 0, `${byMember.code}/${byRetired.code} writes=${writesIn(writeMark).length}`);

  // P8 (LG-ALL-res-06) — archive, then a fresh read.
  const archiveMark = log.length;
  const memberArchive = await service.archiveResource({ verseId: VERSE, userId: MEMBER }, made.resource.id, db);
  check("P8 a member can't archive: 403, no write statement", memberArchive.httpStatus === 403 && writesIn(archiveMark).length === 0, memberArchive.code);
  const archived = await service.archiveResource({ verseId: VERSE, userId: OWNER }, made.resource.id, db);
  const archivedRow = (await client.query(`SELECT status FROM verse_resources WHERE id = $1`, [made.resource.id])).rows[0];
  const afterArchive = await service.listResources({ verseId: VERSE, userId: MEMBER }, {}, db);
  check("P8 the owner archives: the row reads back archived and is gone from the member's fresh list", archived.ok && archivedRow?.status === "archived"
    && !afterArchive.resources?.some((r) => r.id === made.resource.id), JSON.stringify({ code: archived.code, status: archivedRow?.status }));

  // P8b (CP-05, LG-ALL-res-06) — restore an archived row, then a fresh read.
  const unarchiveMark = log.length;
  const memberUnarchive = await service.updateResource({ verseId: VERSE, userId: MEMBER }, made.resource.id, { status: "active" }, db);
  check("P8b a member can't restore: 403, no write statement", memberUnarchive.httpStatus === 403 && writesIn(unarchiveMark).length === 0, memberUnarchive.code);
  const unarchived = await service.updateResource({ verseId: VERSE, userId: OWNER }, made.resource.id, { status: "active" }, db);
  const unarchivedRow = (await client.query(`SELECT status, archived_at FROM verse_resources WHERE id = $1`, [made.resource.id])).rows[0];
  const afterUnarchive = await service.listResources({ verseId: VERSE, userId: MEMBER }, {}, db);
  check("P8b the owner restores (PATCH status active): the row reads back active, archived_at cleared, and is back in the member's fresh list",
    unarchived.ok && unarchivedRow?.status === "active" && unarchivedRow?.archived_at === null
    && afterUnarchive.resources?.some((r) => r.id === made.resource.id), JSON.stringify({ code: unarchived.code, row: unarchivedRow }));

  // P9 (LG-ALL-res-09) — a member reports a resource.
  const audit = [];
  const auditRecorder = async (event) => { audit.push(event); return { recorded: true }; };
  const reportBody = { target_type: "resource", message_id: ID.LIB, reason: "spam", details: "Link farm in the description." };
  const filed = await createReport({ verseId: VERSE, reporterUserId: MEMBER, reporterRole: "member", body: reportBody, db, auditRecorder });
  const reportRow = filed.ok ? (await client.query(`SELECT id, target_type, message_id, status, reporter_user_id FROM verse_moderation_reports WHERE id = $1`, [filed.report.id])).rows[0] : null;
  const createdAction = filed.ok ? (await client.query(`SELECT action, metadata FROM verse_moderation_actions WHERE report_id = $1 AND action = 'created'`, [filed.report.id])).rows[0] : null;
  check("P9 a member reports a visible resource: the report reads back open on that resource, with a 'created' action carrying its snapshot title",
    filed.ok && reportRow?.target_type === "resource" && reportRow?.message_id === ID.LIB && reportRow?.status === "open" && Number(reportRow?.reporter_user_id) === MEMBER
    && createdAction?.metadata?.resource_snapshot?.title === "House rules", JSON.stringify({ code: filed.code, error: filed.error, row: reportRow, snapshot: createdAction?.metadata?.resource_snapshot?.title }));
  const filedAgain = await createReport({ verseId: VERSE, reporterUserId: MEMBER, reporterRole: "member", body: reportBody, db, auditRecorder });
  const reportCount = Number((await client.query(`SELECT count(*)::int n FROM verse_moderation_reports WHERE message_id = $1`, [ID.LIB])).rows[0].n);
  check("P9 the same report again is the open duplicate: one row", filedAgain.ok && filedAgain.duplicate === true && reportCount === 1, JSON.stringify({ duplicate: filedAgain.duplicate, reportCount }));

  // P10 (LG-C-mod-03) — decide with remove_target, then restore.
  const removedDecision = await patchReport({ verseId: VERSE, reportId: filed.report?.id, actorUserId: MOD, isOwner: false,
    body: { status: "resolved", resolution_action: "remove_target" }, db, auditRecorder });
  const removedRows = (await client.query(`SELECT (SELECT status FROM verse_moderation_reports WHERE id = $1) AS report_status,
    (SELECT moderation_status FROM verse_resources WHERE id = $2) AS resource_status`, [filed.report?.id, ID.LIB])).rows[0];
  const memberAfterRemove = await service.listResources({ verseId: VERSE, userId: MEMBER }, {}, db);
  check("P10 the moderator resolves with remove_target: the report reads back resolved, the resource removed, and it leaves the member's list",
    removedDecision.ok && removedDecision.resourceModeration?.ok === true && removedRows.report_status === "resolved" && removedRows.resource_status === "removed"
    && !memberAfterRemove.resources?.some((r) => r.id === ID.LIB), JSON.stringify({ code: removedDecision.code, rows: removedRows, rm: removedDecision.resourceModeration?.code }));
  const actionsBefore = Number((await client.query(`SELECT count(*)::int n FROM verse_moderation_actions WHERE report_id = $1`, [filed.report?.id])).rows[0].n);
  const restoredDecision = await patchReport({ verseId: VERSE, reportId: filed.report?.id, actorUserId: MOD, isOwner: false,
    body: { status: "resolved", resolution_action: "restore_target" }, db, auditRecorder });
  const restoredRow = (await client.query(`SELECT moderation_status FROM verse_resources WHERE id = $1`, [ID.LIB])).rows[0];
  const actionsAfter = Number((await client.query(`SELECT count(*)::int n FROM verse_moderation_actions WHERE report_id = $1`, [filed.report?.id])).rows[0].n);
  check("P10 the same decision with restore_target: replayed for the report (no new action row), and the resource reads back clean",
    restoredDecision.ok && restoredDecision.replayed === true && restoredDecision.resourceModeration?.ok === true && restoredRow?.moderation_status === "clean"
    && actionsAfter === actionsBefore, JSON.stringify({ replayed: restoredDecision.replayed, status: restoredRow?.moderation_status, actionsBefore, actionsAfter }));
  // P11 (CP05-RECOVERY-01) — operation identity on create.
  const opKey = "4d2f7a1e-9c3b-4e8a-8f21-5b6c7d8e9f01";
  const keyed = async (key, payload, user = OWNER) => {
    const op = await service.resourceOperationFrom(key, { verseId: VERSE, userId: user, payload });
    return op.ok ? service.createResource({ verseId: VERSE, userId: user }, payload, null, db, { operation: op.operation }) : op;
  };
  const note = { resource_type: "text", title: "Opening hours", visibility: "members", metadata: { body: "Saturdays 10-4." } };
  const rowsWithKey = async (key) => (await client.query(`SELECT id::text, status, client_operation_id::text FROM verse_resources WHERE client_operation_id = $1`, [key])).rows;
  let mark11 = log.length;
  const beforeMigration = await keyed(opKey, note);
  check("P11 before migration #5: a keyed create is 503 reliable_operation_unavailable, with no write statement",
    beforeMigration.ok === false && beforeMigration.httpStatus === 503 && beforeMigration.code === "reliable_operation_unavailable" && writesIn(mark11).length === 0,
    `${beforeMigration.code} writes=${writesIn(mark11).length}`);
  const MIGRATION5 = fs.readFileSync(path.join(sqlDir, "B6S2_2026-10-26_verse_resource_operation_identity.sql"), "utf8");
  await client.query(MIGRATION5);
  await client.query(MIGRATION5);
  const cols = (await client.query(`SELECT column_name, is_nullable FROM information_schema.columns WHERE table_name = 'verse_resources'
    AND column_name IN ('client_operation_id','client_request_hash','client_requested_placement') ORDER BY column_name`)).rows;
  const idx = (await client.query(`SELECT indexdef FROM pg_indexes WHERE indexname = 'verse_resources_client_operation_key'`)).rows[0]?.indexdef || "";
  check("P11 migration #5 applies twice: three nullable columns and a UNIQUE partial index on (verse_id, created_by_user_id, client_operation_id)",
    cols.length === 3 && cols.every((c) => c.is_nullable === "YES") && /UNIQUE INDEX/.test(idx)
      && /\(verse_id, created_by_user_id, client_operation_id\)/.test(idx) && /WHERE \(client_operation_id IS NOT NULL\)/.test(idx), JSON.stringify({ cols, idx }));
  const first = await keyed(opKey, note);
  const firstRows = await rowsWithKey(opKey);
  check("P11 a keyed create commits: one row carries the key", first.ok === true && !first.replayed && firstRows.length === 1
    && firstRows[0].id === first.resource?.id, JSON.stringify({ code: first.code, rows: firstRows }));
  mark11 = log.length;
  const resend = await keyed(opKey, note);
  check("P11 the same key and payload again: `replayed` with the same resource; no write statement; still one row",
    resend.ok === true && resend.replayed === true && resend.resource?.id === first.resource?.id && writesIn(mark11).length === 0
      && (await rowsWithKey(opKey)).length === 1, JSON.stringify({ replayed: resend.replayed, writes: writesIn(mark11).length }));
  mark11 = log.length;
  const differs = await keyed(opKey, { ...note, title: "Opening hours (summer)" });
  check("P11 the same key with a different payload: 409 idempotency_conflict, no write", differs.ok === false && differs.httpStatus === 409
    && differs.code === "idempotency_conflict" && writesIn(mark11).length === 0, `${differs.code} writes=${writesIn(mark11).length}`);
  const settled = await service.readResourceOperation({ verseId: VERSE, userId: OWNER }, opKey, db);
  const unknownKey = "9b8a7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d";
  const notFound = await service.readResourceOperation({ verseId: VERSE, userId: OWNER }, unknownKey, db);
  const othersView = await service.readResourceOperation({ verseId: VERSE, userId: MOD }, opKey, db);
  check("P11 the settlement read: committed with the resource; an unknown key is not_found; another person reading this key gets not_found",
    settled.ok && settled.operation?.state === "committed" && settled.operation.resource?.id === first.resource?.id
      && notFound.ok && notFound.operation?.state === "not_found" && othersView.ok && othersView.operation?.state === "not_found",
    JSON.stringify({ settled: settled.operation?.state, notFound: notFound.operation?.state, others: othersView.operation?.state }));
  const raceKey = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
  const racePayload = { resource_type: "link", title: "Press kit", url: "https://press.example/kit", visibility: "members" };
  const raced = await Promise.all([keyed(raceKey, racePayload), keyed(raceKey, racePayload)]);
  const raceRows = await rowsWithKey(raceKey);
  check("P11 two concurrent sends of one operation commit ONE row; both answers name it (one replayed)",
    raceRows.length === 1 && raced.every((r) => r.ok === true && r.resource?.id === raceRows[0].id) && raced.filter((r) => r.replayed === true).length === 1,
    JSON.stringify({ rows: raceRows.length, answers: raced.map((r) => [r.ok, r.replayed, r.code]) }));
  const archived1 = await service.archiveResource({ verseId: VERSE, userId: OWNER }, first.resource?.id, db);
  const archivedAt = (await client.query(`SELECT archived_at::text FROM verse_resources WHERE id = $1`, [first.resource?.id])).rows[0].archived_at;
  mark11 = log.length;
  const archived2 = await service.archiveResource({ verseId: VERSE, userId: OWNER }, first.resource?.id, db);
  check("P11 archiving an archived item is `replayed`: no write statement, archived_at unchanged", archived1.ok && archived2.ok && archived2.replayed === true
    && writesIn(mark11).length === 0 && (await client.query(`SELECT archived_at::text FROM verse_resources WHERE id = $1`, [first.resource?.id])).rows[0].archived_at === archivedAt,
    JSON.stringify({ replayed: archived2.replayed, writes: writesIn(mark11).length }));
  const deleted1 = await service.deleteResource({ verseId: VERSE, userId: OWNER }, first.resource?.id, db);
  const deletedAt = (await client.query(`SELECT deleted_at::text FROM verse_resources WHERE id = $1`, [first.resource?.id])).rows[0].deleted_at;
  mark11 = log.length;
  const deleted2 = await service.deleteResource({ verseId: VERSE, userId: OWNER }, first.resource?.id, db);
  check("P11 removing a removed item is `replayed`: the row isn't rewritten (deleted_at unchanged), the removal is answered again",
    deleted1.ok && deleted2.ok && deleted2.replayed === true && deleted2.resource?.status === "deleted"
      && (await client.query(`SELECT deleted_at::text FROM verse_resources WHERE id = $1`, [first.resource?.id])).rows[0].deleted_at === deletedAt
      && !writesIn(mark11).some((w) => w.op === "update" && /deleted_at/.test(JSON.stringify(w))),
    JSON.stringify({ replayed: deleted2.replayed, removal: deleted2.removal, writes: writesIn(mark11).map((w) => `${w.op}:${w.table || ""}`) }));
  const settledRemoved = await service.readResourceOperation({ verseId: VERSE, userId: OWNER }, opKey, db);
  const resendRemoved = await keyed(opKey, note);
  check("P11 a removed item's operation reads committed_removed, and its resend is 409 operation_committed_unavailable (committed: true)",
    settledRemoved.operation?.state === "committed_removed" && resendRemoved.ok === false && resendRemoved.httpStatus === 409
      && resendRemoved.code === "operation_committed_unavailable" && resendRemoved.details?.committed === true,
    JSON.stringify({ read: settledRemoved.operation, resend: resendRemoved.code }));
  // P12 (iMac #916 on e0854ff5) — the whole command settles truthfully.
  // SR-RESOPS-01 placements on the real link table; SR-RESOPS-03 the read after a
  // real membership change; SR-RESOPS-02 a held upload's check re-queued into the
  // REAL admission ledger (MS01's media_admissions table) from the stored bytes.
  const placementCol = (await client.query(`SELECT data_type, is_nullable FROM information_schema.columns
    WHERE table_name = 'verse_resources' AND column_name = 'client_requested_placement'`)).rows[0];
  check("P12 amended #5: client_requested_placement is a nullable jsonb column (applied twice in P11)",
    placementCol?.data_type === "jsonb" && placementCol?.is_nullable === "YES", JSON.stringify(placementCol));
  const linkCount = async (id) => Number((await client.query(`SELECT count(*)::int n FROM verse_resource_links WHERE resource_id = $1`, [id])).rows[0].n);
  const pinKey = "2b3c4d5e-6f70-4a81-9b2c-3d4e5f607182";
  const pinned = { resource_type: "text", title: "Pinned rules", metadata: { body: "Rules." }, scope_type: "channel", scope_id: "999" };
  const pinFirst = await keyed(pinKey, pinned);
  let mark12 = log.length;
  const pinReplay = await keyed(pinKey, pinned);
  const pinWrites = writesIn(mark12).length;
  const pinRead = await service.readResourceOperation({ verseId: VERSE, userId: OWNER }, pinKey, db);
  const pinStored = (await client.query(`SELECT client_requested_placement FROM verse_resources WHERE client_operation_id = $1`, [pinKey])).rows[0]?.client_requested_placement;
  check("P12 SR-RESOPS-01 a failed placement: the replay and the read stay partially_applied (not attached), with no write statement and no link row",
    pinFirst.outcome?.state === "partially_applied" && pinReplay.replayed === true && pinReplay.outcome?.state === "partially_applied"
      && pinReplay.outcome?.reason === "REQUESTED_PLACEMENT_NOT_ATTACHED" && JSON.stringify(pinReplay.outcome?.notApplied) === '["requested_placement_attached"]'
      && JSON.stringify(pinRead.operation?.outcome) === JSON.stringify(pinReplay.outcome) && pinWrites === 0 && (await linkCount(pinFirst.resource?.id)) === 0
      && JSON.stringify(pinStored) === '{"scopeId":"999","scopeType":"channel"}',
    JSON.stringify({ replay: pinReplay.outcome, read: pinRead.operation?.outcome?.state, writes: pinWrites, stored: pinStored }));
  const shelfKey = "3c4d5e6f-7081-4a92-8c3d-4e5f60718293";
  const shelf = { resource_type: "text", title: "Shelf note", metadata: { body: "x" }, scope_type: "verse" };
  const shelfFirst = await keyed(shelfKey, shelf);
  mark12 = log.length;
  const shelfReplay = await keyed(shelfKey, shelf);
  check("P12 SR-RESOPS-01 an attached placement: the replay is completed with both parts and the shelf to refresh; nothing written again, still one link",
    shelfFirst.outcome?.state === "completed" && JSON.stringify(shelfReplay.outcome?.applied) === '["resource_created","requested_placement_attached"]'
      && JSON.stringify(shelfReplay.changedScopes) === '[{"scopeType":"verse","scopeId":null}]' && writesIn(mark12).length === 0 && (await linkCount(shelfFirst.resource?.id)) === 1,
    JSON.stringify({ replay: shelfReplay.outcome, scopes: shelfReplay.changedScopes, writes: writesIn(mark12).length }));
  const staffKey = "4d5e6f70-8192-4aa3-9d4e-5f6071829304";
  const staff = { resource_type: "text", title: "Private staff note", visibility: "members", metadata: { body: "Private Verse content" } };
  const staffFirst = await keyed(staffKey, staff, MOD);
  await client.query(`UPDATE verse_memberships SET status = 'left' WHERE verse_id = 61 AND user_id = $1`, [MOD]);
  mark12 = log.length;
  const staffRead = await service.readResourceOperation({ verseId: VERSE, userId: MOD }, staffKey, db);
  const staffOrdinary = await service.getResource({ verseId: VERSE, userId: MOD }, staffFirst.resource?.id, db);
  const staffResend = await keyed(staffKey, staff, MOD);
  const staffWrites = writesIn(mark12).length;
  await client.query(`UPDATE verse_memberships SET status = 'active' WHERE verse_id = 61 AND user_id = $1`, [MOD]);
  const staffBack = await service.readResourceOperation({ verseId: VERSE, userId: MOD }, staffKey, db);
  check("P12 SR-RESOPS-03 a creator who left: the read is 403 FORBIDDEN and discloses nothing (the ordinary read is 404, a resend 403, no write); back in role, it reads committed",
    staffFirst.ok && staffRead.ok === false && staffRead.httpStatus === 403 && staffRead.code === "FORBIDDEN" && !JSON.stringify(staffRead).includes("Private")
      && staffOrdinary.httpStatus === 404 && staffResend.httpStatus === 403 && staffWrites === 0 && staffBack.operation?.state === "committed",
    JSON.stringify({ read: [staffRead.httpStatus, staffRead.code], ordinary: staffOrdinary.httpStatus, resend: staffResend.httpStatus, writes: staffWrites, back: staffBack.operation?.state }));

  const ms01 = fs.readFileSync(path.join(sqlDir, "MEDIA_SAFETY_2026-10-06_01_media_admissions.sql"), "utf8");
  const ledgerAt = ms01.indexOf("CREATE TABLE IF NOT EXISTS public.media_admissions (");
  await client.query(ms01.slice(ledgerAt, ms01.indexOf(");", ledgerAt) + 2));
  const stored = new Map();
  const storageReads = [];
  let uploads12 = 0;
  service.__deps.uploadResourceObject = async ({ file, accessMode }) => {
    uploads12 += 1;
    const objectKey = `verse/61/resources/p12-${uploads12}-${file.originalname}`;
    stored.set(objectKey, Buffer.concat([file.buffer, Buffer.from("|stored")]));
    return { storage_bucket: "rora-resource-private", storage_object_key: objectKey, storage_public_url: null, storage_access_mode: accessMode,
      mime_type: file.mimetype, size_bytes: file.size, original_filename: file.originalname };
  };
  service.__deps.readResourceObject = async ({ objectKey }) => { storageReads.push(objectKey); return stored.get(objectKey); };
  const realAdmit = service.__deps.admitResourceMedia;
  const admitPlan = [];
  let admitCalls = 0;
  service.__deps.admitResourceMedia = async (args) => { admitCalls += 1; if (admitPlan.shift() === "throw") throw new Error("synthetic admission unavailable"); return realAdmit(args); };
  const PNG = Buffer.from("89504e470d0a1a0a0000000d4948445200000001000000010806000000" + "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082", "hex");
  const upload = async (key) => {
    const file = { buffer: Buffer.from(PNG), mimetype: "image/png", originalname: "held.png", size: PNG.length };
    const payload = { resource_type: "image", title: "Held image", visibility: "members" };
    const op = await service.resourceOperationFrom(key, { verseId: VERSE, userId: OWNER, payload, file });
    return service.createResource({ verseId: VERSE, userId: OWNER }, payload, file, db, { operation: op.operation });
  };
  const ledger = async (id) => (await client.query(`SELECT state, objects->0->>'sha256' AS sha FROM media_admissions WHERE subject_type = 'verse_resource' AND subject_id = $1`, [id])).rows;
  const heldKey = "5e6f7081-92a3-4bb4-8e5f-60718293a4b5";
  admitPlan.push("throw");
  const heldFirst = await upload(heldKey);
  const heldId = heldFirst.details?.resourceId;
  const heldRow = async () => (await client.query(`SELECT moderation_status, metadata->'mediaAdmission'->>'state' AS marker FROM verse_resources WHERE id = $1`, [heldId])).rows[0];
  check("P12 SR-RESOPS-02 admission fails after the upload: 503 MEDIA_ADMISSION_UNAVAILABLE says stored and held (resourceId); the row is held; no ledger row",
    heldFirst.httpStatus === 503 && heldFirst.code === "MEDIA_ADMISSION_UNAVAILABLE" && heldFirst.details?.committed === true && heldFirst.details?.held === true
      && (await heldRow())?.moderation_status === "removed" && (await ledger(heldId)).length === 0, JSON.stringify({ code: heldFirst.code, details: heldFirst.details }));
  const notQueued = await service.readResourceOperation({ verseId: VERSE, userId: OWNER }, heldKey, db);
  check("P12 SR-RESOPS-02 the settlement read: committed, admission not_queued, partially_applied (media_check_queued not applied); it queues nothing",
    notQueued.operation?.state === "committed" && notQueued.operation?.admission?.state === "not_queued" && notQueued.operation?.outcome?.state === "partially_applied"
      && JSON.stringify(notQueued.operation?.outcome?.notApplied) === '["media_check_queued"]' && notQueued.operation?.pending === undefined
      && (await ledger(heldId)).length === 0 && storageReads.length === 0, JSON.stringify(notQueued.operation?.outcome));
  const heldReplay = await upload(heldKey);
  const ledgerRows = await ledger(heldId);
  const storedSha = crypto.createHash("sha256").update(stored.get([...stored.keys()][0])).digest("hex");
  check("P12 SR-RESOPS-02 the same upload resent: the check is queued into the real ledger from the STORED bytes; pending; one upload; still held (nothing released)",
    heldReplay.ok && heldReplay.replayed === true && heldReplay.pending === true && JSON.stringify(heldReplay.outcome?.recovered) === '["media_check_queued"]'
      && uploads12 === 1 && storageReads.length === 1 && ledgerRows.length === 1 && ledgerRows[0].state === "checking" && ledgerRows[0].sha === storedSha
      && (await heldRow())?.moderation_status === "removed",
    JSON.stringify({ pending: heldReplay.pending, uploads: uploads12, reads: storageReads.length, ledger: ledgerRows, storedSha }));
  const heldAgain = await upload(heldKey);
  check("P12 SR-RESOPS-02 resent again: the queued check is read, nothing re-queued (one ledger row, no new admission call)",
    heldAgain.pending === true && heldAgain.outcome?.recovered === undefined && (await ledger(heldId)).length === 1 && admitCalls === 2,
    JSON.stringify({ admitCalls, ledger: (await ledger(heldId)).length }));
  const failKey = "6f708192-a3b4-4cc5-9f60-718293a4b5c6";
  admitPlan.push("throw", "throw");
  const failFirst = await upload(failKey);
  const failReplay = await upload(failKey);
  const failRow = (await client.query(`SELECT moderation_status FROM verse_resources WHERE id = $1`, [failFirst.details?.resourceId])).rows[0];
  check("P12 SR-RESOPS-02 re-queuing fails too: 503 stored-and-held again, never confirmed; one upload for the key; the row stays held",
    failReplay.httpStatus === 503 && failReplay.code === "MEDIA_ADMISSION_UNAVAILABLE" && failReplay.details?.held === true && uploads12 === 2
      && failRow?.moderation_status === "removed" && (await ledger(failFirst.details?.resourceId)).length === 0,
    JSON.stringify({ code: failReplay.code, uploads: uploads12, row: failRow }));
  service.__deps.admitResourceMedia = realAdmit;

  // ── G (CP09-SRV-GAPS-01, turn 33) ──────────────────────────────────────────
  // G10: pendingMine is the caller's own held uploads only, with the S2-26
  // admission state per item (queued: P12's re-queued check; not_queued: the
  // one whose check never recorded).
  const pendingOf = async (user) => (await service.listResources({ verseId: VERSE, userId: user }, {}, db));
  const ownerPending = await pendingOf(OWNER);
  const modPending = await pendingOf(MOD);
  const memberPending = await pendingOf(MEMBER);
  const ownerItem = (id) => (ownerPending.pendingMine || []).find((r) => r.id === id);
  check("G10 the uploader's own held uploads, each with its admission state: P12's re-queued check is queued, the never-recorded one not_queued; pendingMineState ok",
    ownerPending.ok && ownerPending.pendingMineState === "ok" && ownerItem(heldId)?.admission?.state === "queued"
      && ownerItem(failFirst.details?.resourceId)?.admission?.state === "not_queued" && ownerItem(heldId)?._moderation?.admission?.state,
    JSON.stringify((ownerPending.pendingMine || []).map((r) => ({ id: r.id.slice(-4), admission: r.admission, moderation: r._moderation?.admission?.state }))));
  check("G10 nobody else receives them: the moderator (a resource manager) and a member get an empty pendingMine, and the held rows are in neither list",
    modPending.ok && memberPending.ok && JSON.stringify(modPending.pendingMine) === "[]" && JSON.stringify(memberPending.pendingMine) === "[]"
      && ![...(modPending.resources || []), ...(memberPending.resources || [])].some((r) => [heldId, failFirst.details?.resourceId].includes(r.id)),
    JSON.stringify({ mod: modPending.pendingMine, member: memberPending.pendingMine }));

  // G12: the byte gate. A refused read issues no URL and writes nothing.
  await client.query(`INSERT INTO verse_resources (id, verse_id, resource_type, title, storage_bucket, storage_object_key, storage_access_mode, mime_type,
    visibility, status, moderation_status, metadata, created_by_user_id) VALUES ($1, 61, 'pdf', 'Owner ledger', 'rora-resource-private',
    'verse/61/resources/owner-ledger.pdf', 'private', 'application/pdf', 'owner_only', 'active', 'clean', '{}'::jsonb, 7)`, ["00000000-0000-4000-8000-0000000000a1"]);
  const OWNER_ONLY = "00000000-0000-4000-8000-0000000000a1";
  const MEMBERS_FILE = "00000000-0000-4000-8000-0000000000a2";
  await client.query(`INSERT INTO verse_resources (id, verse_id, resource_type, title, storage_bucket, storage_object_key, storage_access_mode, mime_type,
    visibility, status, moderation_status, metadata, created_by_user_id) VALUES ($1, 61, 'pdf', 'Members handbook', 'rora-resource-private',
    'verse/61/resources/handbook.pdf', 'private', 'application/pdf', 'members', 'active', 'clean', '{}'::jsonb, 7)`, [MEMBERS_FILE]);
  const gMark = log.length;
  const memberOwnerOnly = await service.getResourceAccess({ verseId: VERSE, userId: MEMBER }, OWNER_ONLY, db);
  const outsiderPrivate = await service.getResourceAccess({ verseId: VERSE, userId: 404 }, MEMBERS_FILE, db);
  const memberHeld = await service.getResourceAccess({ verseId: VERSE, userId: MEMBER }, heldId, db);
  const memberPrivate = await service.getResourceAccess({ verseId: VERSE, userId: MEMBER }, MEMBERS_FILE, db);
  const ownerOwnerOnly = await service.getResourceAccess({ verseId: VERSE, userId: OWNER }, OWNER_ONLY, db);
  const noUrl = (r) => !r.ok && !r.access && !/rora-resource-private|verse\/61\/resources/.test(JSON.stringify(r));
  check("G12 refused byte reads issue no URL: a member asking for an owner-only file and for someone's held upload (404 RESOURCE_NOT_FOUND), a non-member for a members file (refused)",
    noUrl(memberOwnerOnly) && memberOwnerOnly.httpStatus === 404 && noUrl(memberHeld) && memberHeld.httpStatus === 404 && noUrl(outsiderPrivate),
    JSON.stringify({ ownerOnly: memberOwnerOnly.code, held: memberHeld.code, outsider: [outsiderPrivate.httpStatus, outsiderPrivate.code] }));
  check("G12 a viewer's private file is an API content URL (authority re-checked when fetched), never the storage key; the owner reads the owner-only file; no read writes anything",
    memberPrivate.ok && memberPrivate.access?.mode === "private" && /\/verses\/61\/resources\/.+\/content/.test(memberPrivate.access?.url || "")
      && !String(memberPrivate.access?.url).includes("rora-resource-private") && ownerOwnerOnly.ok && writesIn(gMark).length === 0,
    JSON.stringify({ code: memberPrivate.code, url: String(memberPrivate.access?.url || "").replace(/token=[^&]+/, "token=<…>").slice(0, 120), owner: ownerOwnerOnly.ok, writes: writesIn(gMark).length }));

  // G16: an action alone on a decided report changes the target, not the report.
  const decidedReport = filed.report?.id;
  const reportState = async () => (await client.query(`SELECT xmin::text AS x, status, resolved_by, resolution_note FROM verse_moderation_reports WHERE id = $1`, [decidedReport])).rows[0];
  const historyCount = async () => Number((await client.query(`SELECT count(*)::int n FROM verse_moderation_actions WHERE report_id = $1`, [decidedReport])).rows[0].n);
  const beforeAction = await reportState();
  const historyBefore = await historyCount();
  const actionOnly = await patchReport({ verseId: VERSE, reportId: decidedReport, actorUserId: MOD, isOwner: false, body: { resolution_action: "remove_target" }, db, auditRecorder });
  const afterAction = await reportState();
  const libAfter = (await client.query(`SELECT moderation_status FROM verse_resources WHERE id = $1`, [ID.LIB])).rows[0];
  check("G16 an action alone on a decided report: the resource reads back removed; the report row is the same version (xmin), status and note unchanged; no history row",
    actionOnly.ok && actionOnly.resourceModeration?.ok === true && libAfter?.moderation_status === "removed" && beforeAction.status === "resolved"
      && JSON.stringify(afterAction) === JSON.stringify(beforeAction) && await historyCount() === historyBefore,
    JSON.stringify({ before: beforeAction, after: afterAction, resource: libAfter?.moderation_status }));
  const restoreOnly = await patchReport({ verseId: VERSE, reportId: decidedReport, actorUserId: MOD, isOwner: false, body: { resolution_action: "restore_target" }, db, auditRecorder });
  check("G16 restore alone: the resource reads back clean; the report is still untouched",
    restoreOnly.ok && (await client.query(`SELECT moderation_status FROM verse_resources WHERE id = $1`, [ID.LIB])).rows[0]?.moderation_status === "clean"
      && JSON.stringify(await reportState()) === JSON.stringify(beforeAction));
} catch (err) {
  check("proof ran to completion", false, err?.stack || String(err));
} finally {
  await client.end().catch(() => {});
  pgdb.stop();
}

const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.label}${r.detail ? `  [${r.detail}]` : ""}`);
console.log(`\nVERSE-B6S2 CP-03 resource integrity pgproof: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
