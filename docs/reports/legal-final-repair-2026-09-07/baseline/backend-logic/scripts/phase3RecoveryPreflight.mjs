// =====================================================================
// Variant Layer — Phase 3 RECOVERY — Gate A read-only production preflight
// =====================================================================
//
// Independently confirms the malformed-projection incident WITHOUT any write.
// For every canonical Verse it:
//   - classifies the stored compiled_payload shape (A): wrapper vs top-level
//     runtime, previewMode, numeric-ID match;
//   - recompiles a fresh LEGACY projection (B) and fresh CANONICAL projection
//     (C) the CORRECT way (real numeric verse_id, previewMode:false, .payload);
//   - compares A=B, A=C, B=C semantically (reusing shadowParity's diff + the
//     same volatile-key exclusions).
//
// Aggregate-safe: opaque ids only, no names/slugs/content. Runs inside a READ
// ONLY transaction so it is physically incapable of mutating production.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { semanticDiffPaths } from "../verseArch/configCore/shadowParity.js";
import { translateLegacyToCanonical, canonicalToCompilerInput } from "../verseArch/configCore/legacyTranslator.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");
const templateCompiler = require("../verseArch/templateCompiler/index.cjs");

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
async function q(client, sql, params = []) { return (await client.query(sql, params)).rows; }

// Classify the stored compiled_payload (A).
function classifyStored(a, verseId) {
  const isObj = a && typeof a === "object" && !Array.isArray(a);
  if (!isObj) return { present: false };
  const wrapper = ("valid" in a) && ("payload" in a);
  const topRuntime = !!(a.manifest && typeof a.manifest === "object" && a.routes && ("id" in a));
  const nested = wrapper && a.payload && typeof a.payload === "object" ? a.payload : null;
  return {
    present: true,
    wrapper,
    topRuntime,
    topPreviewMode: a.previewMode === true,
    topIdNumericMatch: a.id === Number(verseId),
    nestedPreviewMode: nested ? nested.previewMode === true : null,
    nestedIdNumericMatch: nested ? nested.id === Number(verseId) : null,
  };
}

// The CORRECT persisted-projection compile: numeric id, previewMode false, .payload.
function compilePayloadCorrect(templateKey, input, verseId) {
  const r = templateCompiler.compileVersePayload(templateKey, input, { verseId: Number(verseId), previewMode: false });
  return r && r.valid ? r.payload : null;
}

async function main() {
  const dbUrl = readEnvValue("DATABASE_URL");
  if (!dbUrl) { console.error("✗ DATABASE_URL not found"); process.exit(2); }
  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET TRANSACTION READ ONLY");
    const who = (await q(client, "select current_database() db, current_user usr, version() v"))[0];
    const ro = (await q(client, "show transaction_read_only"))[0].transaction_read_only;
    console.log(`Connected: db=${who.db} user=${who.usr} ro=${ro}`);
    console.log(`PG: ${who.v.split(",")[0]}`);

    const census = (await q(client, `
      select
        (select count(*)::int from verses) total,
        (select count(*)::int from verses where is_predefined=false and owner_user_id is not null) owned_self,
        (select count(*)::int from verses where is_predefined=true) predefined,
        (select count(*)::int from verse_configs where config_authority='canonical') canonical,
        (select count(*)::int from verse_configs) configs,
        (select count(*)::int from verse_config_revisions) revisions,
        (select count(*)::int from verse_events) events,
        (select coalesce(max(revision),0)::int from verse_config_revisions) max_rev,
        (select coalesce(max(last_event_id),0)::int from event_consumer_cursors) cursor_max
    `))[0];
    console.log("Census:", JSON.stringify(census));

    const rows = await q(client, `
      select c.verse_id, c.config_revision, c.config_hash, c.effective_hash, c.compiled_config_revision,
             v.template_key, v.builder_config, v.compiled_payload
        from verse_configs c join verses v on v.verse_id = c.verse_id
       where c.config_authority='canonical'
       order by c.verse_id`);

    const totals = { rows: 0, storedWrapper: 0, storedTopRuntime: 0, nestedPreview: 0, topIdMatch: 0,
      Bvalid: 0, Cvalid: 0, Avalid: 0, AeqB: 0, AeqC: 0, BeqC: 0, hashOk: 0, stampCurrent: 0 };
    const agg = {};
    for (const r of rows) {
      const ri = (await q(client, `select recipe_key, archetype_key, variant_key, mode_key, starter_key, recipe_version, catalog_version
        from verse_recipe_instances where verse_id=$1 and status='active' limit 1`, [r.verse_id]))[0] || null;
      const recipeKey = ri?.recipe_key || r.builder_config?.recipe || "unknown";
      const tpl = r.template_key || "aesthetic_club";
      const A = r.compiled_payload;
      const cls = classifyStored(A, r.verse_id);
      const manifest = A?.manifest || A?.payload?.manifest || null;

      const B = compilePayloadCorrect(tpl, r.builder_config || {}, r.verse_id);
      let C = null;
      try {
        const { config } = translateLegacyToCanonical({ builderConfig: r.builder_config || {}, recipeInstance: ri, manifest });
        C = compilePayloadCorrect(tpl, canonicalToCompilerInput(config), r.verse_id);
      } catch { C = null; }

      const Avalid = !!(cls.topRuntime && cls.topIdNumericMatch && cls.topPreviewMode === false);
      const AeqB = (A && B) ? semanticDiffPaths(A, B).length === 0 : false;
      const AeqC = (A && C) ? semanticDiffPaths(A, C).length === 0 : false;
      const BeqC = (B && C) ? semanticDiffPaths(B, C).length === 0 : false;
      const hashOk = /^[0-9a-f]{64}$/.test(r.config_hash || "") && /^[0-9a-f]{64}$/.test(r.effective_hash || "");
      const stampCurrent = Number(r.compiled_config_revision) === Number(r.config_revision);

      totals.rows++;
      if (cls.wrapper) totals.storedWrapper++;
      if (cls.topRuntime) totals.storedTopRuntime++;
      if (cls.nestedPreviewMode) totals.nestedPreview++;
      if (cls.topIdNumericMatch) totals.topIdMatch++;
      if (B) totals.Bvalid++;
      if (C) totals.Cvalid++;
      if (Avalid) totals.Avalid++;
      if (AeqB) totals.AeqB++;
      if (AeqC) totals.AeqC++;
      if (BeqC) totals.BeqC++;
      if (hashOk) totals.hashOk++;
      if (stampCurrent) totals.stampCurrent++;

      const a = agg[recipeKey] || (agg[recipeKey] = { rows: 0, wrapper: 0, BeqC: 0, AeqB: 0, Avalid: 0 });
      a.rows++; if (cls.wrapper) a.wrapper++; if (BeqC) a.BeqC++; if (AeqB) a.AeqB++; if (Avalid) a.Avalid++;

      console.log(`  ${opaque(r.verse_id)} recipe=${recipeKey} rev=${r.config_revision} shape=${cls.wrapper ? "WRAPPER" : cls.topRuntime ? "runtime" : "other"} nestedPreview=${cls.nestedPreviewMode} Avalid=${Avalid} Bvalid=${!!B} Cvalid=${!!C} A=B=${AeqB} A=C=${AeqC} B=C=${BeqC} hashOk=${hashOk} stamp=${stampCurrent}`);
    }
    console.log("\nTOTALS:", JSON.stringify(totals));
    console.log("PER-RECIPE:", JSON.stringify(agg));

    const pinnedWithCfg = (await q(client, `select count(*)::int n from verses v where v.is_predefined=false and v.owner_user_id is not null
        and not exists (select 1 from verse_recipe_instances ri where ri.verse_id=v.verse_id and ri.status='active')
        and exists (select 1 from verse_configs c where c.verse_id=v.verse_id)`))[0].n;
    const predefWithCfg = (await q(client, `select count(*)::int n from verses v where v.is_predefined=true and exists (select 1 from verse_configs c where c.verse_id=v.verse_id)`))[0].n;
    console.log(`PROTECTED: pinnedWithCfg=${pinnedWithCfg} predefWithCfg=${predefWithCfg}`);

    await client.query("ROLLBACK");
    console.log("\n(read-only transaction rolled back; no writes performed)");
  } finally {
    await client.end();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
