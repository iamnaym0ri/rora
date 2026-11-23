// VERSE-B6S2 CP-09 (turn 11) — PATCH /verses/:id/admin/config through its REAL
// handler on the Config Core path production takes, on a disposable embedded
// PostgreSQL (tests/support/configCoreEphemeralPg.mjs: the repository's Config
// Core migration plus the Phase 3 chain). Never reads or writes production.
//
// Production's /health (26 Oct) reports authorityAwareWriters: true and
// canonicalBuilderConfigFrozenByDb: true, so an owner's config save on a
// canonical Verse goes through configCoreService.applyMutation. This proof turns
// on exactly that flag (VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED); the realtime
// broadcast flag stays off (it only signals other clients).
//
// The shared service-role client's `from`/`rpc` point at tests/helpers/pgRestSubset.mjs,
// so verseModel, configCoreModel and configCoreService run their own queries and
// RPCs. Each Verse is made canonical by the production cutover itself
// (canonicalizeVerse → apply_verse_config_init), from a builder config the real
// compiler accepts.
//
//   D  LG-ALL-design-05 / -06 (Channel Hub legacy "Customize design" / "Reset
//      design"): the owner's designProfile save → a new config revision whose
//      config and projection carry it, read fresh; the reset → the next revision
//      with an empty profile; a non-owner and a stale replay write nothing.
//   V  LG-ALL-design-02 (Verse search image), the release half: once a
//      search-slot admission is released, the API's release effect
//      (applyReleasedVerseDesignVisual) writes the visual through this same
//      route; it reads back in the config and the projection. The guard refuses
//      an unverified image URL, and a slot that changed meanwhile isn't
//      overwritten. The upload/admission half (storage + screening) is a named
//      gap. media_admissions is the repository's MEDIA_SAFETY 01 table.
//   R  LG-R-recipe-02 (Reader archive identity): reader.displayName and
//      reader.description → a new revision; the projection's archive name and
//      subtitle read back; the official Verse name is unchanged (V5).
//
// Run: LD_LIBRARY_PATH=/tmp/b6-pglib node tests/verseB6S2AdminConfigRoutePgProof.mjs

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "pgproof-not-a-real-key";
process.env.VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED = "1";
delete process.env.VARIANT_REALTIME_INVALIDATION_ENABLED;
delete process.env.VARIANT_PHASE3_MAINTENANCE_ENABLED;

import { startConfigCorePg } from "./support/configCoreEphemeralPg.mjs";
import { createPgRestSubset } from "./helpers/pgRestSubset.mjs";
import pg from "pg";
import fs from "node:fs";

const { supabase } = await import("../shared/db.js");
const verseService = await import("../verseArch/verseService.js");
const { configCoreModel } = await import("../verseArch/configCore/configCoreModel.js");
const { configCoreService } = await import("../verseArch/configCore/configCoreService.js");
const { canonicalizeVerse } = await import("../verseArch/configCore/canonicalizeVerse.js");
const { compileVersePayload, validateCompiledPayload, resolveRecipeSelection } = await import("../verseArch/templateCompiler/index.cjs");

const results = [];
const check = (label, ok, detail = "") => results.push({ label, ok: Boolean(ok), detail });
const OWNER = 7, OTHER = 8;
const HUB = 81, READER = 82;

async function call(handler, { user, params = {}, body = {}, query = {} }) {
  const req = { user: user ? { id: user } : undefined, params, body, query, headers: {}, get: () => undefined, session: null, method: "PATCH" };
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

function builderConfigFor(archetype, recipe, name, slug) {
  const r = resolveRecipeSelection({ archetype, recipe });
  return {
    tone: "expressive", privacy: "public", hero: { type: "palette", value: "#7c5cff" }, name, slug,
    archetype: r.resolved.archetype, recipe: r.resolved.recipe, variant: r.resolved.variant, mode: r.resolved.mode, recipeStarter: r.resolved.starter,
  };
}

const harness = await startConfigCorePg({ applyPhase3: true });
const client = harness.admin;
const log = [];
let rest;
const writesIn = (from) => log.slice(from).filter((s) => s.op !== "select");
try {
  // Neighbours the handler reads or writes beside Config Core (column lists from the models).
  await client.query(`
    ALTER TABLE verses ADD COLUMN IF NOT EXISTS governance jsonb, ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now(),
      ADD COLUMN IF NOT EXISTS updated_at timestamptz;
    CREATE TABLE IF NOT EXISTS verse_owner_audit_events (id bigserial PRIMARY KEY, verse_id bigint NOT NULL, actor_user_id bigint, actor_subaccount_id bigint,
      action_type text NOT NULL, target_type text, target_id text, summary text, before_state jsonb, after_state jsonb, impact jsonb,
      metadata jsonb NOT NULL DEFAULT '{}', trace_id text, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE IF NOT EXISTS verse_chat_rooms (id bigserial PRIMARY KEY, verse_id bigint, name text, status text DEFAULT 'active', recipe_origin_key text, recipe_origin_kind text);
    CREATE TABLE IF NOT EXISTS verse_chat_channels (id bigserial PRIMARY KEY, verse_id bigint, room_id bigint, slug text, status text DEFAULT 'active', recipe_origin_key text, recipe_origin_kind text);
  `);

  // PostgREST answers bigint as a JSON number and timestamptz as ISO 8601.
  rest = new pg.Client({ ...harness.connConfig,
    types: { getTypeParser: (oid, format) => (oid === 20 ? Number : oid === 1184 ? (v) => new Date(v).toISOString() : pg.types.getTypeParser(oid, format)) } });
  await rest.connect();
  const db = createPgRestSubset(rest, { log });
  supabase.from = (table) => db.from(table);
  supabase.rpc = (name, args) => db.rpc(name, args);

  async function seedCanonical(verseId, archetype, recipe, name, slug) {
    const builder = builderConfigFor(archetype, recipe, name, slug);
    const compiled = compileVersePayload("aesthetic_club", builder, { verseId });
    const validated = validateCompiledPayload("aesthetic_club", compiled.payload);
    if (!compiled.valid || !validated.valid) throw new Error(`seed compile failed for ${recipe}`);
    await client.query(`INSERT INTO verses (verse_id, owner_user_id, slug, template_key, status, visibility, builder_config, compiled_payload, payload_version)
      VALUES ($1, $2, $3, 'aesthetic_club', 'active', 'public', $4::jsonb, $5::jsonb, 1)`, [verseId, OWNER, slug, JSON.stringify(builder), JSON.stringify(validated.payload)]);
    const r = resolveRecipeSelection({ archetype, recipe }).resolved;
    await client.query(`INSERT INTO verse_recipe_instances (verse_id, archetype_key, recipe_key, variant_key, mode_key, starter_key, status)
      VALUES ($1, $2, $3, $4, $5, $6, 'active')`, [verseId, r.archetype, r.recipe, r.variant, r.mode, r.starter]);
    return canonicalizeVerse({ service: configCoreService, model: configCoreModel, verseId, actorId: OWNER });
  }
  const state = async (verseId) => (await client.query(`SELECT c.config_authority, c.config_revision, c.config,
      v.builder_config, v.compiled_payload, v.payload_version
      FROM verses v LEFT JOIN verse_configs c ON c.verse_id = v.verse_id WHERE v.verse_id = $1`, [verseId])).rows[0];

  const hubSeed = await seedCanonical(HUB, "chat_community", "channel_hub", "Field Notes", "field-notes");
  const hub0 = await state(HUB);
  check("seed: the Hub Verse is made canonical by the production cutover (revision 1)", hub0?.config_authority === "canonical" && Number(hub0?.config_revision) === 1,
    JSON.stringify({ result: hubSeed.result, reason: hubSeed.reason, message: hubSeed.message, authority: hub0?.config_authority }));

  const settle = () => new Promise((resolve) => setTimeout(resolve, 300)); // owner audit is fire-and-forget
  const findPathsTop = (obj, needle, prefix = "") => Object.entries(obj || {}).flatMap(([k, v]) => v && typeof v === "object" ? findPathsTop(v, needle, `${prefix}${k}.`) : (v === needle ? [`${prefix}${k}`] : []));
  const audits = async (verseId) => (await client.query("SELECT action_type, actor_user_id FROM verse_owner_audit_events WHERE verse_id = $1 ORDER BY id", [verseId])).rows;
  const accentOf = (row) => row?.compiled_payload?.manifest?.runtime?.themeTokens?.accent ?? null;
  const defaultAccent = accentOf(hub0);

  // D1 — LG-ALL-design-05 "Customize design" (designProfile) through the route.
  const customize = await call(verseService.updateVerseAdminConfig, { user: OWNER, params: { id: String(HUB) },
    body: { builder_config: { designProfile: { accent: "#ff6600" } }, idempotencyKey: "proof-customize-1" } });
  await settle();
  const hub1 = await state(HUB);
  check("D1 customize: 200; a fresh read shows revision 2 with builderSurface.designProfile.accent, and the projection's theme accent", customize.status === 200
    && Number(hub1?.config_revision) === 2 && hub1?.config?.builderSurface?.designProfile?.accent === "#ff6600" && accentOf(hub1) === "#ff6600"
    && Number(hub1?.payload_version) === 2, JSON.stringify({ status: customize.status, code: customize.body?.code, revision: hub1?.config_revision, accent: accentOf(hub1) }));
  const patched = (rows) => rows.filter((row) => row.action_type === "owner.config.patched");
  const hubAudits = await audits(HUB);
  check("D1 the frozen builder_config column is not written (canonical lane); exactly one owner.config.patched row by the owner (beside Rora's recipe-recompile bookkeeping row)",
    !JSON.stringify(hub1?.builder_config || {}).includes("#ff6600") && patched(hubAudits).length === 1 && Number(patched(hubAudits)[0]?.actor_user_id) === OWNER,
    JSON.stringify(hubAudits));

  // D2 — LG-ALL-design-06 "Reset design": the command's exact body (designProfile: {}).
  const reset = await call(verseService.updateVerseAdminConfig, { user: OWNER, params: { id: String(HUB) },
    body: { builder_config: { designProfile: {} }, idempotencyKey: "proof-reset-1" } });
  await settle();
  const hub2 = await state(HUB);
  check("D2 reset: 200; revision 3 with an empty designProfile, and the projection's accent back to the recipe default", reset.status === 200
    && Number(hub2?.config_revision) === 3 && Object.keys(hub2?.config?.builderSurface?.designProfile || {}).length === 0
    && accentOf(hub2) === defaultAccent && defaultAccent !== "#ff6600", JSON.stringify({ status: reset.status, code: reset.body?.code, revision: hub2?.config_revision, accent: accentOf(hub2), defaultAccent }));

  // D3 — the same reset sent again with its key (a lost answer): no new revision.
  const resetAgain = await call(verseService.updateVerseAdminConfig, { user: OWNER, params: { id: String(HUB) },
    body: { builder_config: { designProfile: {} }, idempotencyKey: "proof-reset-1" } });
  const hub3 = await state(HUB);
  check("D3 the same reset again with its idempotency key: no new revision (the config reads back unchanged)", Number(hub3?.config_revision) === 3
    && JSON.stringify(hub3?.config) === JSON.stringify(hub2?.config), JSON.stringify({ status: resetAgain.status, code: resetAgain.body?.code, revision: hub3?.config_revision }));

  // D4 — not the owner: refused before any write. D3's owner audit is fire-and-forget: let it land first, or it is
  // counted in D4's window (2.2.19z triage: the "1 write statement" was D3's owner.config.patched row, actor 7).
  await settle();
  let mark = log.length;
  const stranger = await call(verseService.updateVerseAdminConfig, { user: OTHER, params: { id: String(HUB) },
    body: { builder_config: { designProfile: { accent: "#000000" } }, idempotencyKey: "proof-stranger" } });
  check("D4 a non-owner: 403 NOT_VERSE_OWNER, no write statement, revision unchanged", stranger.status === 403 && stranger.body?.code === "NOT_VERSE_OWNER"
    && writesIn(mark).length === 0 && Number((await state(HUB))?.config_revision) === 3, JSON.stringify({ status: stranger.status, writes: writesIn(mark).length }));

  // V — LG-ALL-design-02, the release half (the API's release effect).
  const ms01 = fs.readFileSync(new URL("../scripts/sql/MEDIA_SAFETY_2026-10-06_01_media_admissions.sql", import.meta.url), "utf8");
  const tableAt = ms01.indexOf("CREATE TABLE IF NOT EXISTS public.media_admissions (");
  await client.query(ms01.slice(tableAt, ms01.indexOf(");", tableAt) + 2));
  // The guard's object lookup reads media_upload_stages (2026-09-10 staging
  // migration): its columns, without the two foreign keys to tables this
  // database doesn't have. The search URL has no stage, so only its released
  // admission can verify it.
  const staging = fs.readFileSync(new URL("../scripts/sql/2026-09-10_user_media_staging.sql", import.meta.url), "utf8");
  const stageAt = staging.indexOf("CREATE TABLE public.media_upload_stages (");
  await client.query(staging.slice(stageAt, staging.indexOf(");", stageAt) + 2)
    .replace(" REFERENCES owned_media_objects(id) ON DELETE SET NULL", "").replace(" REFERENCES rora(id) ON DELETE CASCADE", ""));
  const searchUrl = "https://api.rora.test/media/owned/7d1c9a0e-5b2f-4c6d-8e9a-0b1c2d3e4f50";
  await client.query(`INSERT INTO public.media_admissions (subject_type, subject_id, revision, owner_user_id, state, released_at, pending_target)
    VALUES ('verse_visual', $1, $2, $3, 'released', now(), $4::jsonb)`,
  [`${HUB}:browseAnimationUrl`, "a".repeat(64), OWNER, JSON.stringify({ table: "verses", key: { verse_id: HUB }, path: ["showcase", "browseAnimationUrl"], value: searchUrl })]);
  const revBefore = Number((await state(HUB))?.config_revision);
  const released = await verseService.applyReleasedVerseDesignVisual({ verseId: HUB, field: "browseAnimationUrl", value: searchUrl, previousValue: null });
  await settle();
  const hubV = await state(HUB);
  const searchPaths = findPathsTop(hubV?.compiled_payload, searchUrl);
  check("V1 the released search image is applied through the route: a new revision whose config carries showcase.browseAnimationUrl; the projection carries it",
    released.applied === true && Number(hubV?.config_revision) === revBefore + 1 && hubV?.config?.builderSurface?.showcase?.browseAnimationUrl === searchUrl && searchPaths.length > 0,
    JSON.stringify({ released, revision: hubV?.config_revision, searchPaths }));
  let markV = log.length;
  const unverified = await call(verseService.updateVerseAdminConfig, { user: OWNER, params: { id: String(HUB) },
    body: { builder_config: { showcase: { browseAnimationUrl: "https://elsewhere.example/cat.gif" } }, idempotencyKey: "proof-unverified" } });
  check("V2 an image URL with no released admission is refused (400 external_media_unverified), no write", unverified.status === 400
    && unverified.body?.code === "external_media_unverified" && writesIn(markV).length === 0, JSON.stringify(unverified.body));
  const stale = await verseService.applyReleasedVerseDesignVisual({ verseId: HUB, field: "browseAnimationUrl", value: "https://api.rora.test/media/owned/00000000-0000-4000-8000-000000000099", previousValue: null });
  check("V3 a release whose slot changed meanwhile isn't applied (slot_changed); the live image stays", stale.applied === false && stale.reason === "slot_changed"
    && (await state(HUB))?.config?.builderSurface?.showcase?.browseAnimationUrl === searchUrl, JSON.stringify(stale));

  // R — LG-R-recipe-02: Reader archive identity through the same route.
  const readerSeed = await seedCanonical(READER, "editorial_journal", "reader", "The Reading Room", "the-reading-room");
  const reader0 = await state(READER);
  check("seed: the Reader Verse is made canonical by the production cutover", reader0?.config_authority === "canonical",
    JSON.stringify({ result: readerSeed.result, reason: readerSeed.reason, message: readerSeed.message }));
  const identity = await call(verseService.updateVerseAdminConfig, { user: OWNER, params: { id: String(READER) },
    body: { builder_config: { reader: { displayName: "The Long Archive", description: "Letters, essays and field notes." } }, idempotencyKey: "proof-reader-identity-1" } });
  await settle();
  const reader1 = await state(READER);
  const ui = reader1?.compiled_payload?.manifest?.ui || reader1?.compiled_payload?.ui || {};
  const findPaths = (obj, needle, prefix = "") => Object.entries(obj || {}).flatMap(([k, v]) => v && typeof v === "object" ? findPaths(v, needle, `${prefix}${k}.`) : (v === needle ? [`${prefix}${k}`] : []));
  const namePaths = findPaths(reader1?.compiled_payload, "The Long Archive");
  check("R1 archive identity: 200; revision 2 whose config carries reader.displayName and reader.description; the projection carries the archive name",
    identity.status === 200 && Number(reader1?.config_revision) === 2 && reader1?.config?.builderSurface?.reader?.displayName === "The Long Archive"
    && reader1?.config?.builderSurface?.reader?.description === "Letters, essays and field notes." && namePaths.length > 0,
    JSON.stringify({ status: identity.status, code: identity.body?.code, error: identity.body?.error, revision: reader1?.config_revision, namePaths }));
  check("R1 the official Verse name is unchanged (V5): the archive name is not the Verse name", reader1?.compiled_payload?.name === reader0?.compiled_payload?.name
    && reader1?.compiled_payload?.name !== "The Long Archive", JSON.stringify({ before: reader0?.compiled_payload?.name, after: reader1?.compiled_payload?.name }));
  await settle();
  const readerBeforeStranger = await state(READER);
  mark = log.length;
  const wrongVerse = await call(verseService.updateVerseAdminConfig, { user: OTHER, params: { id: String(READER) },
    body: { builder_config: { reader: { displayName: "Taken over" } }, idempotencyKey: "proof-reader-stranger" } });
  check("R2 a non-owner can't change the archive identity: 403, no write", wrongVerse.status === 403 && writesIn(mark).length === 0
    && JSON.stringify((await state(READER))?.config) === JSON.stringify(readerBeforeStranger?.config), JSON.stringify({ status: wrongVerse.status }));
} catch (error) {
  check("proof ran to the end", false, error?.stack || String(error));
} finally {
  await harness.admin.end().catch(() => {});
  if (typeof rest !== "undefined") await rest.end().catch(() => {});
  await harness.stop?.();
}

for (const r of results) process.stdout.write(`${r.ok ? "PASS" : "FAIL"} ${r.label}${r.detail ? `\n     ${r.detail}` : ""}\n`);
const failed = results.filter((r) => !r.ok).length;
process.stdout.write(`Admin config route PostgreSQL proof: ${results.length - failed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
