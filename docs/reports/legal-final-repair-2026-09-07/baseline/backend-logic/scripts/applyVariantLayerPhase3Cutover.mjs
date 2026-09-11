// =====================================================================
// Variant Layer — Phase 3 — Gate F LIVE CANONICALIZATION driver (§19)
// =====================================================================
//
// Flips eligible production Self-Verses from legacy -> canonical config
// authority, ONE Verse at a time, in canary order, with per-group verification
// (shadow parity stays PASS, builder_config write-guard VL018 active, drift
// scan clean). This is the ONLY script that canonicalizes live Verses; it must
// be run ONLY AFTER the authority-aware backend is deployed with the
// VARIANT_AUTHORITY_AWARE_WRITERS_ENABLED + VARIANT_CANONICAL_PROVIDER_ENABLED
// flags ON (verify via GET /health -> variantLayer).
//
// MODES:
//   plan       READ-ONLY — enumerate eligible verses + canary groups. No writes.
//   dry-run    READ-ONLY — translate/resolve/compile/parity each eligible verse
//              (canonicalizeVerse dryRun). No init, no authority change.
//   canary     LIVE — canonicalize in canary groups with per-group verification.
//              Requires --yes to actually flip (irreversible: reverse needs the
//              authority-fallback procedure). Idempotent: already-canonical
//              verses are a no-op, so a re-run safely resumes.
//
// Safety: reads DATABASE_URL (pg — enumeration/verification/freeze-proof) and
// the SUPABASE_SERVICE_ROLE_KEY (via the shared client the model uses — the
// authorized RPC path). Aggregate-safe output only (opaque ids; no names/slugs/
// content). A failed Verse stays legacy with no partial state and never rolls
// back an already-canonical Verse.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { computeVerseParity, toAggregateSafe } from "../verseArch/configCore/shadowParity.js";
import { canonicalizeVerse, CANON_RESULT, CANARY_RECIPE_ORDER } from "../verseArch/configCore/canonicalizeVerse.js";
import { configCoreService } from "../verseArch/configCore/configCoreService.js";
import { configCoreModel } from "../verseArch/configCore/configCoreModel.js";
import { runDriftScan } from "../verseArch/configCore/configDriftJob.js";
import { TRANSLATOR_VERSION } from "../verseArch/configCore/legacyTranslator.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

let checks = 0, failures = 0;
function check(label, ok, detail = "") {
  checks += 1;
  console.log(`  ${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures += 1;
}
function info(label, value) { console.log(`  • ${label}: ${value}`); }
async function q(client, sql, params = []) { return (await client.query(sql, params)).rows; }
function opaque(verseId) { return "v#" + createHash("sha256").update(String(verseId)).digest("hex").slice(0, 10); }
function readEnvValue(key) {
  if (process.env[key] && process.env[key].trim()) return process.env[key].trim();
  try {
    const env = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const m = env.match(new RegExp("^" + key + "=(.+)$", "m"));
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch { /* noop */ }
  return null;
}

// Enumerate eligible verses (self-verse, not predefined, owner not null, WITH an
// active recipe instance). Returns [{ verseId, templateKey, recipeKey, builderConfig, recipeInstance, manifest, storedCompiledPayload, isCanonical }].
async function enumerateEligible(client) {
  const rows = await q(client,
    `select v.verse_id, v.template_key, v.builder_config, v.compiled_payload,
            (select cfg.config_authority from verse_configs cfg where cfg.verse_id = v.verse_id) as config_authority
       from verses v
      where v.is_predefined = false and v.owner_user_id is not null
      order by v.verse_id`);
  const eligible = [];
  for (const v of rows) {
    const ri = (await q(client,
      `select id, verse_id, archetype_key, recipe_key, variant_key, mode_key, starter_key, recipe_version, catalog_version
         from verse_recipe_instances where verse_id=$1 and status='active' limit 1`, [v.verse_id]))[0] || null;
    if (!ri || !ri.recipe_key || !ri.archetype_key) continue; // PINNED_LEGACY — excluded
    eligible.push({
      verseId: v.verse_id,
      templateKey: v.template_key || "aesthetic_club",
      recipeKey: ri.recipe_key,
      builderConfig: v.builder_config || {},
      recipeInstance: ri,
      manifest: v.compiled_payload?.manifest || null,
      storedCompiledPayload: v.compiled_payload || null,
      isCanonical: v.config_authority === "canonical",
    });
  }
  return eligible;
}

// Canary groups (§19.4): one Channel Hub pilot, then one Reader, then the rest.
function buildCanaryGroups(eligible) {
  const notYet = eligible.filter((e) => !e.isCanonical);
  const byOrder = [...notYet].sort((a, b) => {
    const ai = CANARY_RECIPE_ORDER.indexOf(a.recipeKey); const bi = CANARY_RECIPE_ORDER.indexOf(b.recipeKey);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || a.verseId - b.verseId;
  });
  const groups = [];
  const taken = new Set();
  const pilot = byOrder.find((e) => e.recipeKey === "channel_hub");
  if (pilot) { groups.push({ name: "pilot (1 channel_hub)", members: [pilot] }); taken.add(pilot.verseId); }
  const reader = byOrder.find((e) => e.recipeKey === "reader" && !taken.has(e.verseId));
  if (reader) { groups.push({ name: "reader pilot (1 reader)", members: [reader] }); taken.add(reader.verseId); }
  const rest = byOrder.filter((e) => !taken.has(e.verseId));
  if (rest.length) groups.push({ name: `rest (${rest.length})`, members: rest });
  return groups;
}

// Read-only shadow parity over ALL eligible; asserts behavior-neutral (PASS).
function runShadowParity(eligible) {
  const status = { pass: 0, mismatch: 0, not_canonicalizable: 0 };
  for (const e of eligible) {
    const r = computeVerseParity({
      templateKey: e.templateKey, builderConfig: e.builderConfig, recipeInstance: e.recipeInstance,
      manifest: e.manifest, storedCompiledPayload: e.storedCompiledPayload,
      verseId: e.verseId, opaqueId: opaque(e.verseId),
    });
    status[r.status] = (status[r.status] || 0) + 1;
  }
  return status;
}

// Freeze proof: a raw builder_config UPDATE on a canonical verse must raise
// VL018. Runs inside BEGIN..ROLLBACK — never persists.
async function proveFreeze(client, verseId) {
  await client.query("BEGIN");
  try {
    let raised = null;
    try {
      await client.query(
        `UPDATE verses SET builder_config = jsonb_set(coalesce(builder_config,'{}'::jsonb), '{__vl_freeze_probe}', 'true') WHERE verse_id=$1`,
        [verseId]);
    } catch (err) { raised = err.code || err.message; }
    return raised === "VL018";
  } finally {
    await client.query("ROLLBACK");
  }
}

// Drift model adapter (pg-backed) for runDriftScan.
function makeDriftModel(client) {
  return {
    async listCanonicalVerses() {
      return q(client, `select verse_id from verse_configs where config_authority='canonical' order by verse_id`);
    },
    async readRevisionOneProvenance(verseId) {
      const r = (await q(client, `select impact from verse_config_revisions where verse_id=$1 and revision=1 limit 1`, [verseId]))[0];
      return r?.impact?.provenance || null;
    },
    async readBuilderConfig(verseId) {
      const r = (await q(client, `select builder_config from verses where verse_id=$1`, [verseId]))[0];
      return r?.builder_config || null;
    },
  };
}

async function verifyGroup(client, eligible, canonicalizedVerseIds) {
  console.log("\n  -- per-group verification --");
  // 1. Shadow parity still PASS for all eligible.
  const parity = runShadowParity(eligible);
  check("shadow parity: all eligible behavior-neutral (0 mismatch / not_canonicalizable)",
    parity.mismatch === 0 && parity.not_canonicalizable === 0, JSON.stringify(parity));
  // 2. Freeze proof on every canonicalized verse.
  let freezeOk = true;
  for (const vid of canonicalizedVerseIds) { if (!(await proveFreeze(client, vid))) freezeOk = false; }
  check("builder_config write-guard (VL018) active on all canonicalized verses", freezeOk, `${canonicalizedVerseIds.length} verified`);
  // 3. Drift scan clean.
  const drift = await runDriftScan({ model: makeDriftModel(client), expectedTranslatorVersion: TRANSLATOR_VERSION });
  check("drift scan clean (0 alerts)", drift.alerts.length === 0, `scanned=${drift.scanned} ok=${drift.ok} alerts=${drift.alerts.length}`);
  // 4. Counts coherent.
  const cfgN = (await q(client, `select count(*)::int n from verse_configs where config_authority='canonical'`))[0].n;
  const revN = (await q(client, `select count(*)::int n from verse_config_revisions where revision=1`))[0].n;
  check("verse_configs canonical count == canonicalized so far", cfgN === canonicalizedVerseIds.length, `configs=${cfgN} expected=${canonicalizedVerseIds.length}`);
  check("verse_config_revisions has a revision 1 per canonical verse", revN >= canonicalizedVerseIds.length, `rev1=${revN}`);
}

async function main() {
  const mode = process.argv[2];
  const yes = process.argv.includes("--yes");
  const modes = ["plan", "dry-run", "canary"];
  if (!modes.includes(mode)) { console.error(`usage: applyVariantLayerPhase3Cutover.mjs <${modes.join("|")}> [--yes]`); process.exit(2); }

  const dbUrl = readEnvValue("DATABASE_URL");
  if (!dbUrl) { console.error("✗ DATABASE_URL not found"); process.exit(2); }
  if (!readEnvValue("SUPABASE_SERVICE_ROLE_KEY")) { console.error("✗ SUPABASE_SERVICE_ROLE_KEY not found (needed for the RPC path)"); process.exit(2); }

  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    const who = (await q(client, "select current_database() db, current_user usr"))[0];
    console.log(`Connected: db=${who.db} user=${who.usr}`);

    // Preflight: Phase 3 delta must be installed.
    const cols = await q(client,
      `select column_name from information_schema.columns where table_name='verse_configs'
        and column_name in ('compiled_config_revision','compiled_payload_version')`);
    const trg = await q(client, `select 1 from pg_trigger where tgname='verses_builder_config_freeze'`);
    const deltaOk = cols.length === 2 && trg.length === 1;
    check("Phase 3 delta installed (projection cols + write-guard trigger)", deltaOk);
    if (!deltaOk) { console.error("\n✗ Phase 3 delta not installed — run applyVariantLayerPhase3.mjs apply first."); process.exitCode = 1; return; }

    const eligible = await enumerateEligible(client);
    const byRecipe = {};
    for (const e of eligible) byRecipe[e.recipeKey] = (byRecipe[e.recipeKey] || 0) + 1;
    const alreadyCanonical = eligible.filter((e) => e.isCanonical).length;
    info("eligible self-verses (with recipe instance)", eligible.length);
    info("already canonical", alreadyCanonical);
    info("per-recipe", JSON.stringify(byRecipe));

    // Pre-flip shadow parity must be clean.
    const preParity = runShadowParity(eligible);
    check("pre-cutover shadow parity all PASS", preParity.mismatch === 0 && preParity.not_canonicalizable === 0, JSON.stringify(preParity));

    const groups = buildCanaryGroups(eligible);
    console.log("\n  Canary groups:");
    for (const g of groups) console.log(`   - ${g.name}: ${g.members.map((m) => `${opaque(m.verseId)}(${m.recipeKey})`).join(", ")}`);
    if (groups.length === 0) info("nothing to canonicalize", "all eligible verses are already canonical");

    if (mode === "plan") { /* read-only — done */ }
    else if (mode === "dry-run") {
      console.log("\n== DRY-RUN (translate/resolve/compile/parity — NO writes) ==");
      for (const e of eligible.filter((x) => !x.isCanonical)) {
        const r = await canonicalizeVerse({ service: configCoreService, model: configCoreModel, verseId: e.verseId, actorId: null, dryRun: true });
        check(`dry-run ${opaque(e.verseId)} (${e.recipeKey})`, r.result === CANON_RESULT.CANONICALIZED && r.dryRun === true,
          `result=${r.result}${r.reason ? " reason=" + r.reason : ""} cfg=${(r.configHash || "").slice(0, 8)} eff=${(r.effectiveHash || "").slice(0, 8)}`);
      }
    } else if (mode === "canary") {
      if (!yes) {
        console.log("\n⚠  canary mode requires --yes to perform the LIVE authority flip (irreversible).");
        console.log("   Re-run: node --env-file=backend-logic/.env backend-logic/scripts/applyVariantLayerPhase3Cutover.mjs canary --yes");
        return;
      }
      console.log("\n== CANARY LIVE CANONICALIZATION ==");
      const manifest = [];
      const canonicalizedIds = eligible.filter((e) => e.isCanonical).map((e) => e.verseId); // resume-safe
      for (const g of groups) {
        console.log(`\n  ▶ group: ${g.name}`);
        for (const m of g.members) {
          const r = await canonicalizeVerse({ service: configCoreService, model: configCoreModel, verseId: m.verseId, actorId: null });
          const okFlip = r.result === CANON_RESULT.CANONICALIZED || r.result === CANON_RESULT.ALREADY_CANONICAL;
          check(`canonicalize ${opaque(m.verseId)} (${m.recipeKey})`, okFlip,
            `result=${r.result}${r.reason ? " reason=" + r.reason : ""} rev=${r.configRevision ?? "-"} verified=${r.canonicalVerified === true}`);
          if (okFlip && !canonicalizedIds.includes(m.verseId)) canonicalizedIds.push(m.verseId);
          manifest.push({ opaqueId: opaque(m.verseId), recipe: m.recipeKey, result: r.result, revision: r.configRevision ?? null,
            replayed: r.replayed === true, configHash: (r.configHash || "").slice(0, 8), effectiveHash: (r.effectiveHash || "").slice(0, 8),
            canonicalVerified: r.canonicalVerified === true });
          if (!okFlip) { console.error(`   ✗ ${opaque(m.verseId)} did not canonicalize — stays legacy (no partial state). Halting.`); failures += 1; break; }
        }
        // Re-read eligibility to refresh isCanonical flags for parity, then verify.
        const refreshed = await enumerateEligible(client);
        await verifyGroup(client, refreshed, canonicalizedIds);
        if (failures > 0) { console.error("\n✗ group verification failed — stopping before the next group."); break; }
      }
      // Final census.
      console.log("\n  --- aggregate-safe cutover manifest (opaque ids) ---");
      for (const e of manifest) console.log(`   ${e.opaqueId} recipe=${e.recipe} result=${e.result} rev=${e.revision} cfg=${e.configHash} eff=${e.effectiveHash} verified=${e.canonicalVerified}`);
      const finalCfg = (await q(client, `select count(*)::int n from verse_configs where config_authority='canonical'`))[0].n;
      const eligibleN = (await enumerateEligible(client)).length;
      check("final canonical count == eligible count", finalCfg === eligibleN, `canonical=${finalCfg} eligible=${eligibleN}`);
      const pinned = (await q(client,
        `select count(*)::int n from verses v where v.is_predefined=false and v.owner_user_id is not null
           and not exists (select 1 from verse_recipe_instances ri where ri.verse_id=v.verse_id and ri.status='active')
           and exists (select 1 from verse_configs c where c.verse_id=v.verse_id)`))[0].n;
      check("no PINNED_LEGACY verse received a canonical row", pinned === 0, `${pinned} offenders`);
      const predef = (await q(client,
        `select count(*)::int n from verses v where v.is_predefined=true and exists (select 1 from verse_configs c where c.verse_id=v.verse_id)`))[0].n;
      check("no predefined verse received a canonical row", predef === 0, `${predef} offenders`);
    }

    if (failures > 0) { console.error(`\n✗ ${failures}/${checks} check(s) failed`); process.exitCode = 1; }
    else console.log(`\n✓ ${mode} complete — ${checks} checks, 0 failed`);
  } finally {
    await client.end();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
