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
//
// Run: node tests/verseB6S2ResourceIntegrityPgProof.mjs   (docker, postgres:17)
// Evidence: docs/reports/verse-batch6/stage2/evidence/s2-cp03-resource-integrity-pgproof.txt

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "pgproof-not-a-real-key";
process.env.RORA_PUBLIC_MEDIA_ORIGIN ||= "https://api.rora.test";
process.env.RORA_MEDIA_REFERENCE_SECRET ||= "b6s2-pgproof";

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const sqlDir = path.join(here, "..", "scripts", "sql");
const service = await import("../verseArch/resources/verseResourceService.js");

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
