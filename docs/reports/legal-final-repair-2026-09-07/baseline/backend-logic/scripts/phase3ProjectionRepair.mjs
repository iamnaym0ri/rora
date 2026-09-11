// =====================================================================
// Variant Layer — Phase 3 RECOVERY — Audited projection repair driver (Gate D)
// =====================================================================
//
// Repairs the malformed stored projections on the canonical Verses. Each repair
// is a no-intent-change `migration` revision (actor 'system') that re-stamps the
// VALIDATED runtime projection (numeric id, previewMode:false, top-level
// manifest) via configCoreService.applySystemProjectionRepair. The canonical
// config is UNCHANGED (config_hash preserved); only the compiled projection +
// a fresh effective hash are (re)written, atomically with a new revision. It
// NEVER touches builder_config, PINNED_LEGACY, or predefined Verses.
//
// MODES:
//   plan    READ-ONLY — recompute B (legacy) & C (canonical) validated with the
//           REAL numeric id, prove B==C, classify the stored payload (A), and
//           list what WOULD be repaired. No writes.
//   apply   LIVE — repair in canary order (channel_hub, reader, then the rest)
//           with per-group verification. Requires --yes. Idempotent/resumable
//           (a Verse whose stored projection is already valid & equal to C is
//           skipped; the RPC idempotency key replays a partial run safely).
//
// PRECONDITION for apply: the corrected boundary code must be DEPLOYED and
// VARIANT_PHASE3_MAINTENANCE_ENABLED must be ON in production (so no live writer
// races the repair). The repair itself runs through the service-role RPC path.
//
// Safety: reads DATABASE_URL (pg — enumeration/verification) and writes ONLY via
// the approved Config Core RPC (service). Aggregate-safe output (opaque ids).

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { configCoreService } from "../verseArch/configCore/configCoreService.js";
import { canonicalToCompilerInput, TRANSLATOR_VERSION } from "../verseArch/configCore/legacyTranslator.js";
import { compilePersistedProjection, classifyStoredProjection } from "../verseArch/configCore/runtimeProjection.js";
import { semanticDiffPaths } from "../verseArch/configCore/shadowParity.js";
import { CANARY_RECIPE_ORDER } from "../verseArch/configCore/canonicalizeVerse.js";
import { runDriftScan } from "../verseArch/configCore/configDriftJob.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

let checks = 0, failures = 0;
function check(label, ok, detail = "") { checks += 1; console.log(`  ${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`); if (!ok) failures += 1; }
function info(label, value) { console.log(`  • ${label}: ${value}`); }
async function q(client, sql, params = []) { return (await client.query(sql, params)).rows; }
function opaque(verseId) { return "v#" + createHash("sha256").update(String(verseId)).digest("hex").slice(0, 10); }
function projHash(p) { return p == null ? null : createHash("sha256").update(JSON.stringify(p)).digest("hex").slice(0, 16); }
function readEnvValue(key) {
  if (process.env[key] && process.env[key].trim()) return process.env[key].trim();
  try {
    const env = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const m = env.match(new RegExp("^" + key + "=(.+)$", "m"));
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch { /* noop */ }
  return null;
}

// Enumerate canonical Verses with everything a repair/verify needs.
async function enumerateCanonical(client) {
  const rows = await q(client, `
    select c.verse_id, c.config_revision, c.config, c.config_hash, c.effective_hash,
           c.compiled_config_revision, c.compiled_payload_version,
           v.template_key, v.builder_config, v.compiled_payload
      from verse_configs c join verses v on v.verse_id = c.verse_id
     where c.config_authority = 'canonical'
     order by c.verse_id`);
  const out = [];
  for (const r of rows) {
    const ri = (await q(client, `select recipe_key from verse_recipe_instances where verse_id=$1 and status='active' limit 1`, [r.verse_id]))[0] || null;
    out.push({ ...r, recipeKey: ri?.recipe_key || r.config?.identity?.recipeKey || "unknown" });
  }
  return out;
}

// Recompute B (legacy) and C (canonical) as VALIDATED projections; classify A.
function analyze(row) {
  const templateKey = row.template_key || "aesthetic_club";
  const C = compilePersistedProjection({ templateKey, compilerInput: canonicalToCompilerInput(row.config), verseId: row.verse_id });
  const B = compilePersistedProjection({ templateKey, compilerInput: row.builder_config || {}, verseId: row.verse_id });
  const bEqualsC = semanticDiffPaths(B, C).length === 0;
  const storedClass = classifyStoredProjection(row.compiled_payload, row.verse_id);
  const aEqualsC = storedClass.present ? semanticDiffPaths(row.compiled_payload, C).length === 0 : false;
  const needsRepair = !(storedClass.valid && aEqualsC);
  return { C, B, bEqualsC, storedClass, aEqualsC, needsRepair };
}

// Canary groups over the verses that still need repair.
function buildGroups(rows) {
  const notDone = rows.filter((r) => r.a.needsRepair);
  const byOrder = [...notDone].sort((x, y) => {
    const xi = CANARY_RECIPE_ORDER.indexOf(x.recipeKey); const yi = CANARY_RECIPE_ORDER.indexOf(y.recipeKey);
    return (xi < 0 ? 99 : xi) - (yi < 0 ? 99 : yi) || x.verse_id - y.verse_id;
  });
  const groups = []; const taken = new Set();
  const pilot = byOrder.find((r) => r.recipeKey === "channel_hub");
  if (pilot) { groups.push({ name: "pilot (1 channel_hub)", members: [pilot] }); taken.add(pilot.verse_id); }
  const reader = byOrder.find((r) => r.recipeKey === "reader" && !taken.has(r.verse_id));
  if (reader) { groups.push({ name: "reader pilot (1 reader)", members: [reader] }); taken.add(reader.verse_id); }
  // one representative of each remaining recipe
  const reps = [];
  const seen = new Set();
  for (const r of byOrder) {
    if (taken.has(r.verse_id) || seen.has(r.recipeKey)) continue;
    seen.add(r.recipeKey); taken.add(r.verse_id); reps.push(r);
  }
  if (reps.length) groups.push({ name: `one-per-remaining-recipe (${reps.length})`, members: reps });
  const rest = byOrder.filter((r) => !taken.has(r.verse_id));
  if (rest.length) groups.push({ name: `rest (${rest.length})`, members: rest });
  return groups;
}

function makeDriftModel(client) {
  return {
    async listCanonicalVerses() { return q(client, `select verse_id from verse_configs where config_authority='canonical' order by verse_id`); },
    async readRevisionOneProvenance(verseId) { const r = (await q(client, `select impact from verse_config_revisions where verse_id=$1 and revision=1 limit 1`, [verseId]))[0]; return r?.impact?.provenance || null; },
    async readBuilderConfig(verseId) { const r = (await q(client, `select builder_config from verses where verse_id=$1`, [verseId]))[0]; return r?.builder_config || null; },
  };
}

async function verifyGroup(client, memberIds, originalHashById) {
  console.log("\n  -- per-group verification --");
  const rows = await q(client, `
    select c.verse_id, c.config_revision, c.config_hash, c.compiled_config_revision, v.compiled_payload
      from verse_configs c join verses v on v.verse_id=c.verse_id
     where c.verse_id = any($1::bigint[]) order by c.verse_id`, [memberIds]);
  let allValid = true, allStamp = true, allHash = true;
  for (const r of rows) {
    const cls = classifyStoredProjection(r.compiled_payload, r.verse_id);
    if (!cls.valid) { allValid = false; console.log(`    ✗ ${opaque(r.verse_id)} stored projection still invalid (shape=${cls.shape})`); }
    if (Number(r.compiled_config_revision) !== Number(r.config_revision)) { allStamp = false; console.log(`    ✗ ${opaque(r.verse_id)} stamp ${r.compiled_config_revision} != rev ${r.config_revision}`); }
    if (originalHashById.get(Number(r.verse_id)) !== r.config_hash) { allHash = false; console.log(`    ✗ ${opaque(r.verse_id)} config_hash changed (intent drift!)`); }
  }
  check("group: every repaired projection is a VALID top-level runtime payload", allValid, `${rows.length} verified`);
  check("group: compiled_config_revision == config_revision", allStamp);
  check("group: config_hash unchanged (no intent change)", allHash);
}

async function main() {
  const mode = process.argv[2];
  const yes = process.argv.includes("--yes");
  if (!["plan", "apply"].includes(mode)) { console.error("usage: phase3ProjectionRepair.mjs <plan|apply> [--yes]"); process.exit(2); }
  const dbUrl = readEnvValue("DATABASE_URL");
  if (!dbUrl) { console.error("✗ DATABASE_URL not found"); process.exit(2); }
  if (mode === "apply" && !readEnvValue("SUPABASE_SERVICE_ROLE_KEY")) { console.error("✗ SUPABASE_SERVICE_ROLE_KEY not found (needed for the RPC path)"); process.exit(2); }

  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    const who = (await q(client, "select current_database() db, current_user usr"))[0];
    console.log(`Connected: db=${who.db} user=${who.usr}`);

    const rows = await enumerateCanonical(client);
    info("canonical verses", rows.length);
    const originalHashById = new Map(rows.map((r) => [Number(r.verse_id), r.config_hash]));

    // Analyze all; a B!=C anywhere is a HARD STOP (translation not neutral).
    let stop = false;
    for (const r of rows) {
      try { r.a = analyze(r); }
      catch (err) { r.a = { error: err.code || err.message, needsRepair: true }; check(`analyze ${opaque(r.verse_id)} (${r.recipeKey})`, false, `compile failed: ${err.code || err.message}`); stop = true; continue; }
      if (!r.a.bEqualsC) { check(`${opaque(r.verse_id)} (${r.recipeKey}) B==C`, false, "fresh legacy != fresh canonical — NOT NEUTRAL"); stop = true; }
      console.log(`  ${opaque(r.verse_id)} recipe=${r.recipeKey} rev=${r.config_revision} storedShape=${r.a.storedClass.shape} storedValid=${r.a.storedClass.valid} B==C=${r.a.bEqualsC} A==C=${r.a.aEqualsC} needsRepair=${r.a.needsRepair}`);
    }
    const needing = rows.filter((r) => r.a && r.a.needsRepair);
    info("verses needing repair", needing.length);

    if (stop) { console.error("\n✗ STOP: at least one Verse is not behavior-neutral (B!=C) or failed to compile. No repair performed."); process.exitCode = 1; return; }

    if (mode === "plan") {
      const groups = buildGroups(rows);
      console.log("\n  Canary groups (plan):");
      for (const g of groups) console.log(`   - ${g.name}: ${g.members.map((m) => `${opaque(m.verse_id)}(${m.recipeKey})`).join(", ")}`);
      console.log(`\n✓ plan complete — ${needing.length} verse(s) would be repaired, ${checks} checks, ${failures} failed (read-only, no writes)`);
      return;
    }

    // apply
    if (!yes) { console.log("\n⚠  apply mode requires --yes to perform the LIVE projection repair."); return; }
    const groups = buildGroups(rows);
    console.log("\n== LIVE PROJECTION REPAIR (canary) ==");
    const manifest = [];
    for (const g of groups) {
      console.log(`\n  ▶ group: ${g.name}`);
      const memberIds = [];
      for (const m of g.members) {
        const newVersion = (Number(m.compiled_payload_version) || 1) + 1;
        const impact = {
          reason: "phase3_projection_repair",
          previousProjectionHash: projHash(m.compiled_payload),
          repairedProjectionHash: projHash(m.a.C),
          priorShape: m.a.storedClass.shape,
          resolverVersion: "resolver_v1",
          translatorVersion: TRANSLATOR_VERSION,
        };
        let r;
        try {
          r = await configCoreService.applySystemProjectionRepair({
            verseId: m.verse_id, expectedRevision: Number(m.config_revision), config: m.config,
            compiledPayload: m.a.C, payloadVersion: newVersion,
            idempotencyKey: `phase3_projection_repair:${m.verse_id}:v1`, impact,
            events: [{ eventType: "config.applied", subjectType: "verse", subjectId: String(m.verse_id), privacyClass: "internal", payload: {} }],
          });
        } catch (err) {
          check(`repair ${opaque(m.verse_id)} (${m.recipeKey})`, false, `error=${err.code || err.message}`);
          console.error("   ✗ halting the repair — leaving maintenance ON."); failures += 1; break;
        }
        check(`repair ${opaque(m.verse_id)} (${m.recipeKey})`, true, `rev=${r.revision} replayed=${r.replayed} eff=${(r.effectiveHash || "").slice(0, 8)}`);
        memberIds.push(Number(m.verse_id));
        manifest.push({ opaqueId: opaque(m.verse_id), recipe: m.recipeKey, revision: r.revision, replayed: r.replayed,
          prevShape: impact.priorShape, prevHash: impact.previousProjectionHash, newHash: impact.repairedProjectionHash });
      }
      if (memberIds.length) await verifyGroup(client, memberIds, originalHashById);
      if (failures > 0) { console.error("\n✗ group failed — stopping before the next group."); break; }
    }

    // Final aggregate verification.
    if (failures === 0) {
      console.log("\n  -- final verification --");
      const after = await enumerateCanonical(client);
      let invalid = 0;
      for (const r of after) { if (!classifyStoredProjection(r.compiled_payload, r.verse_id).valid) invalid += 1; }
      check("ALL canonical projections are valid top-level runtime payloads", invalid === 0, `${after.length - invalid}/${after.length} valid`);
      const drift = await runDriftScan({ model: makeDriftModel(client), expectedTranslatorVersion: TRANSLATOR_VERSION });
      check("drift scan clean (0 alerts)", drift.alerts.length === 0, `scanned=${drift.scanned} ok=${drift.ok} alerts=${drift.alerts.length}`);
      const pinned = (await q(client, `select count(*)::int n from verses v where v.is_predefined=false and v.owner_user_id is not null and not exists (select 1 from verse_recipe_instances ri where ri.verse_id=v.verse_id and ri.status='active') and exists (select 1 from verse_configs c where c.verse_id=v.verse_id)`))[0].n;
      const predef = (await q(client, `select count(*)::int n from verses v where v.is_predefined=true and exists (select 1 from verse_configs c where c.verse_id=v.verse_id)`))[0].n;
      check("no PINNED_LEGACY verse has a canonical row", pinned === 0, `${pinned}`);
      check("no predefined verse has a canonical row", predef === 0, `${predef}`);
      console.log("\n  --- aggregate-safe repair manifest (opaque ids) ---");
      for (const e of manifest) console.log(`   ${e.opaqueId} recipe=${e.recipe} rev=${e.revision} replayed=${e.replayed} shape=${e.prevShape}->runtime prevHash=${e.prevHash} newHash=${e.newHash}`);
    }

    if (failures > 0) { console.error(`\n✗ ${failures}/${checks} check(s) failed — production may still need attention. Maintenance stays ON.`); process.exitCode = 1; }
    else console.log(`\n✓ repair complete — ${checks} checks, 0 failed. Production no longer serves malformed projections.`);
  } finally {
    await client.end();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
