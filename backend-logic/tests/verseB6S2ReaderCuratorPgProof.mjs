// VERSE-B6S2 CP-09 (turn 14) — LG-R-recipe-03, the Reader curator profile and
// favourites, written through the REAL Reader routes' own handlers on a
// disposable PostgreSQL 17 (docker postgres:17), each write followed by a
// fresh read of the curator's persona row.
//
// The shared service-role client's `from`/`rpc` point at
// tests/helpers/pgRestSubset.mjs, so readerRuntimeService and verseModel run
// their own queries. The Verse carries a real compiled Reader payload (the
// real compiler), so the Reader authority and recipe-compatibility checks run
// unchanged. Only auth and rate-limit middleware are skipped.
//
//   C1  PATCH …/reader/curator/me (owner): display name, bio and links read back
//       on the owner's persona; other profile keys (the notes) are kept.
//   C2  a member is refused (403 READER_PUBLICATION_FORBIDDEN), with no write.
//   C3  an over-long bio (400 READER_CURATOR_BIO_TOO_LONG) and an unsafe link
//       (400 READER_CURATOR_LINK_INVALID) are refused with no write.
//   C4  PUT …/reader/curator/favourites: one live work reads back; an archived
//       work is refused (409), and so are four works (400), with no write.
//   C5  S2-R-FAV on a database: after the favourite work is archived, the next
//       curator save answers no stale favourite, and the stored list is kept.
//
// The profile writer's fire-and-forget moderation hook finds no moderation
// tables here and logs 42P01; it is caught by design (a moderation outage
// can't block a profile save) and not part of this proof.
// Run: node tests/verseB6S2ReaderCuratorPgProof.mjs

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "pgproof-not-a-real-key";
process.env.RORA_PUBLIC_MEDIA_ORIGIN ||= "https://api.rora.test";
process.env.RORA_MEDIA_REFERENCE_SECRET ||= "b6s2-pgproof";

import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";

const { supabase } = await import("../shared/db.js");
const { default: readerRouter } = await import("../verseArch/recipes/readerRoutes.js");
const { compileVersePayload, validateCompiledPayload, resolveRecipeSelection } = await import("../verseArch/templateCompiler/index.cjs");

const results = [];
const check = (label, ok, detail = "") => results.push({ label, ok: Boolean(ok), detail });
const VERSE = 41, OWNER = 7, MEMBER = 8;

function handlerOf(router, method, path) {
  const layer = router.stack.find((l) => l.route?.path === path && l.route.methods[method]);
  if (!layer) throw new Error(`no ${method} ${path}`);
  return layer.route.stack[layer.route.stack.length - 1].handle;
}
async function call(handler, { user, params = {}, body = {} }) {
  const req = { user: user ? { id: user } : undefined, params, body, query: {}, headers: {}, get: () => undefined, session: null };
  return await new Promise((resolve, reject) => {
    const res = {
      statusCode: 200, locals: {}, headers: {},
      status(code) { this.statusCode = code; return this; },
      set(k, v) { this.headers[k] = v; return this; },
      setHeader(k, v) { this.headers[k] = v; },
      json(b) { resolve({ status: this.statusCode, body: b }); return this; },
      send(b) { resolve({ status: this.statusCode, body: b }); return this; },
      end() { resolve({ status: this.statusCode, body: null }); return this; },
    };
    Promise.resolve(handler(req, res, (err) => (err ? reject(err) : resolve({ status: "next" })))).catch(reject);
  });
}

const pgdb = await startDisposablePostgres("b6s2-reader-curator", { image: "postgres:17" });
const client = new pg.Client({
  connectionString: pgdb.connectionString,
  types: { getTypeParser: (oid, format) => (oid === 20 ? Number : oid === 1184 ? (v) => new Date(v).toISOString() : pg.types.getTypeParser(oid, format)) },
});
const log = [];
const writesIn = (from) => log.slice(from).filter((s) => s.op !== "select");
try {
  await client.connect();
  // The columns the Reader authority, verseModel and the curator writer read.
  await client.query(`
    CREATE TABLE public.verses (verse_id bigint PRIMARY KEY, slug text, template_key text, is_predefined boolean DEFAULT false, owner_user_id bigint,
      visibility text, status text, builder_config jsonb, compiled_payload jsonb, governance jsonb, payload_version int DEFAULT 1,
      metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz DEFAULT now());
    CREATE TABLE public.verse_memberships (id bigserial PRIMARY KEY, verse_id bigint NOT NULL, user_id bigint NOT NULL, role text NOT NULL DEFAULT 'member',
      subaccount_id bigint, status text NOT NULL DEFAULT 'active', joined_at timestamptz DEFAULT now(), metadata jsonb NOT NULL DEFAULT '{}',
      created_at timestamptz DEFAULT now(), updated_at timestamptz);
    CREATE TABLE public.verse_sub_accounts (id bigint PRIMARY KEY, user_id bigint NOT NULL, verse_id bigint, versetype text, profiledata jsonb,
      acc_settings jsonb, deactivated_at timestamptz, purged_at timestamptz, purge_after timestamptz, leave_reason text, created_at timestamptz DEFAULT now());
    CREATE TABLE public.verse_recipe_instances (id bigserial PRIMARY KEY, verse_id bigint, archetype_key text, recipe_key text, variant_key text,
      mode_key text, starter_key text, recipe_version text, catalog_version text, compiled_recipe_hash text, status text, created_by bigint,
      created_at timestamptz DEFAULT now(), updated_at timestamptz, source_builder_config jsonb, compiled_recipe_snapshot jsonb,
      design_profile jsonb, runtime_flags jsonb, drift_state jsonb);
    CREATE TABLE public.rora_posts (id bigserial PRIMARY KEY, user_id bigint NOT NULL, verse_subaccount_id bigint, scope text DEFAULT 'verse',
      verse_type text, verse_id text, post_type text, text_content text, media jsonb DEFAULT '[]', visibility text DEFAULT 'public',
      metadata jsonb DEFAULT '{}', created_at timestamptz DEFAULT now());
  `);
  const r = resolveRecipeSelection({ archetype: "editorial_journal", recipe: "reader" }).resolved;
  const builder = { tone: "expressive", privacy: "public", hero: { type: "palette", value: "#7c5cff" }, name: "The Reading Room", slug: "the-reading-room",
    archetype: r.archetype, recipe: r.recipe, variant: r.variant, mode: r.mode, recipeStarter: r.starter };
  const compiled = compileVersePayload("aesthetic_club", builder, { verseId: VERSE });
  const payload = validateCompiledPayload("aesthetic_club", compiled.payload).payload;
  await client.query(`INSERT INTO verses (verse_id, slug, template_key, owner_user_id, visibility, status, builder_config, compiled_payload)
    VALUES ($1, 'the-reading-room', 'aesthetic_club', $2, 'public', 'active', $3::jsonb, $4::jsonb)`, [VERSE, OWNER, JSON.stringify(builder), JSON.stringify(payload)]);
  await client.query(`INSERT INTO verse_recipe_instances (verse_id, archetype_key, recipe_key, variant_key, mode_key, starter_key, status)
    VALUES ($1, $2, $3, $4, $5, $6, 'active')`, [VERSE, r.archetype, r.recipe, r.variant, r.mode, r.starter]);
  await client.query(`INSERT INTO verse_sub_accounts (id, user_id, verse_id, versetype, profiledata, acc_settings) VALUES
    (701, $1, $2, 'editorial_journal', '{"displayName":"Curator","readerNotes":[{"id":"11111111-1111-4111-8111-111111111111","text":"Welcome","createdAt":"2026-10-20T00:00:00Z"}]}', '{}'),
    (702, $3, $2, 'editorial_journal', '{"displayName":"Reader"}', '{}')`, [OWNER, VERSE, MEMBER]);
  await client.query(`INSERT INTO verse_memberships (verse_id, user_id, role, subaccount_id, status) VALUES ($1, $2, 'owner', 701, 'active'), ($1, $3, 'member', 702, 'active')`,
    [VERSE, OWNER, MEMBER]);
  const work = async (title, extra = {}) => (await client.query(`INSERT INTO rora_posts (user_id, verse_subaccount_id, verse_type, verse_id, post_type, text_content, metadata)
    VALUES ($1, 701, 'editorial_journal', $2, 'post', $3, $4::jsonb) RETURNING id`, [OWNER, String(VERSE), title, JSON.stringify({ reader: { kind: "work", title, ...extra } })])).rows[0].id;
  const w1 = await work("On harbours");
  const w2 = await work("Letters");
  const archived = await work("Old notes", { archivedAt: "2026-10-01T00:00:00Z" });

  const db = createPgRestSubset(client, { log });
  supabase.from = (table) => db.from(table);
  supabase.rpc = (name, args) => db.rpc(name, args);
  const patchCurator = handlerOf(readerRouter, "patch", "/:id/reader/curator/me");
  const putFavourites = handlerOf(readerRouter, "put", "/:id/reader/curator/favourites");
  const profile = async () => (await client.query("SELECT profiledata FROM verse_sub_accounts WHERE id = 701")).rows[0].profiledata;
  const params = { id: String(VERSE) };

  // C1
  const saved = await call(patchCurator, { user: OWNER, params, body: { displayName: "Ada, curator", bio: "I keep the harbour letters.", links: [{ label: "Site", url: "https://example.org/ada" }] } });
  const p1 = await profile();
  check("C1 the owner saves the curator profile: 200; display name, bio and links read back on the persona; the notes are kept",
    saved.status === 200 && p1.displayName === "Ada, curator" && p1.bio === "I keep the harbour letters." && p1.links?.[0]?.url === "https://example.org/ada"
    && p1.links?.[0]?.label === "Site" && Array.isArray(p1.readerNotes) && p1.readerNotes.length === 1 && saved.body.curator?.displayName === "Ada, curator",
    JSON.stringify({ status: saved.status, code: saved.body?.code, profile: p1 }));

  // C2
  let mark = log.length;
  const byMember = await call(patchCurator, { user: MEMBER, params, body: { displayName: "Taken over" } });
  check("C2 a member can't edit the curator: 403 READER_PUBLICATION_FORBIDDEN, no write", byMember.status === 403
    && byMember.body.code === "READER_PUBLICATION_FORBIDDEN" && writesIn(mark).length === 0 && (await profile()).displayName === "Ada, curator", JSON.stringify(byMember.body));

  // C3
  mark = log.length;
  const longBio = await call(patchCurator, { user: OWNER, params, body: { bio: "x".repeat(5000) } });
  const badLink = await call(patchCurator, { user: OWNER, params, body: { links: [{ label: "Bad", url: "javascript:alert(1)" }] } });
  check("C3 an over-long bio (400 READER_CURATOR_BIO_TOO_LONG) and an unsafe link (400 READER_CURATOR_LINK_INVALID) write nothing",
    longBio.status === 400 && longBio.body.code === "READER_CURATOR_BIO_TOO_LONG" && badLink.status === 400 && badLink.body.code === "READER_CURATOR_LINK_INVALID"
    && writesIn(mark).length === 0 && (await profile()).bio === "I keep the harbour letters.", JSON.stringify({ longBio: longBio.body.code, badLink: badLink.body.code }));

  // C4
  const fav = await call(putFavourites, { user: OWNER, params, body: { workIds: [w1] } });
  check("C4 favourites: one live work → 200; the stored list reads back", fav.status === 200
    && JSON.stringify((await profile()).readerFavourites) === JSON.stringify([String(w1)]) && JSON.stringify(fav.body.favouriteWorkIds) === JSON.stringify([String(w1)]),
    JSON.stringify({ status: fav.status, body: fav.body }));
  mark = log.length;
  const favArchived = await call(putFavourites, { user: OWNER, params, body: { workIds: [w1, archived] } });
  const favTooMany = await call(putFavourites, { user: OWNER, params, body: { workIds: [w1, w2, archived, 999] } });
  check("C4 an archived work (409) and four works (400) are refused, with no write", favArchived.status === 409 && favTooMany.status === 400
    && writesIn(mark).length === 0 && JSON.stringify((await profile()).readerFavourites) === JSON.stringify([String(w1)]),
    JSON.stringify({ archived: favArchived.body.code, tooMany: favTooMany.body.code }));

  // C5
  await client.query(`UPDATE rora_posts SET metadata = jsonb_set(metadata, '{reader,archivedAt}', '"2026-10-26T00:00:00Z"') WHERE id = $1`, [w1]);
  const afterArchive = await call(patchCurator, { user: OWNER, params, body: { bio: "Still keeping the letters." } });
  check("C5 S2-R-FAV: after the favourite is archived, a curator save answers no stale favourite; the stored list is kept (restoring it restores the favourite)",
    afterArchive.status === 200 && Array.isArray(afterArchive.body.curator?.favouriteWorkIds) && afterArchive.body.curator.favouriteWorkIds.length === 0
    && JSON.stringify((await profile()).readerFavourites) === JSON.stringify([String(w1)]), JSON.stringify({ status: afterArchive.status, answer: afterArchive.body.curator?.favouriteWorkIds }));
} catch (error) {
  check("proof ran to the end", false, error?.stack || String(error));
} finally {
  await client.end().catch(() => {});
  await pgdb.stop?.();
}
for (const r of results) process.stdout.write(`${r.ok ? "PASS" : "FAIL"} ${r.label}${r.detail ? `\n     ${r.detail}` : ""}\n`);
const failed = results.filter((r) => !r.ok).length;
process.stdout.write(`Reader curator PostgreSQL proof: ${results.length - failed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
