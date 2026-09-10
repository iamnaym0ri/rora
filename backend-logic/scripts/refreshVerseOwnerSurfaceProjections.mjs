// =====================================================================
// Carry the owner surface into every canonical Verse's stored projection
// =====================================================================
//
// A canonical Verse keeps its owner surface in `verse_configs` and freezes
// `verses.builder_config` (VL018). Readers hold a `verses` row, so until the
// compiled projection carries the surface they read the pre-cutover snapshot
// and show values the owner replaced long ago. The compiler now emits
// `manifest.builderSurface` and Config Core stamps
// `manifest.configAuthority = "canonical"`; this re-stamps the Verses whose
// STORED projection predates that.
//
// It changes no intent. The config is passed through byte-identical and its
// hash is asserted unchanged on both sides of the write — only the compiled
// projection and a fresh revision are written.
//
// WHY NOT phase3ProjectionRepair.mjs. Two reasons, both hard:
//   · its idempotency key is `phase3_projection_repair:<id>:v1`, and 16 Verses
//     already carry it. The fingerprint is computed from the CONFIG, which a
//     projection repair leaves untouched, so a re-run replays and writes
//     nothing for exactly the Verses it repaired before.
//   · it hard-stops unless a projection compiled from the frozen column equals
//     one compiled from the canonical config. That neutrality held in Phase 3.
//     It cannot hold now: a surface that has drifted is the thing being fixed.
//
// MODES
//   plan          READ-ONLY. Compile, classify, and list what would change.
//   apply --yes   LIVE. Re-stamp through the approved Config Core RPC, one
//                 Verse at a time, verifying each row after it commits and
//                 halting on the first failure.
//
// PRECONDITION for apply: the compiler change must be DEPLOYED, so a live
// writer racing this sweep produces the same projection it does.

import "dotenv/config";
import pg from "pg";

import { configCoreService } from "../verseArch/configCore/configCoreService.js";
import { canonicalToCompilerInput } from "../verseArch/configCore/legacyTranslator.js";
import { compilePersistedProjection, classifyStoredProjection } from "../verseArch/configCore/runtimeProjection.js";
import { semanticDiffPaths } from "../verseArch/configCore/shadowParity.js";
import { effectiveBuilderSurface } from "../verseArch/shared/verseOwnerSurface.js";

const IDEMPOTENCY_PREFIX = "owner_surface_carry";
const IDEMPOTENCY_VERSION = "v1";

let checks = 0;
let failures = 0;
function check(label, ok, detail = "") {
  checks += 1;
  if (!ok) failures += 1;
  console.log(`   ${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

/** Opaque per-run ids, so a shared terminal never carries a Verse roster. */
const opaqueIds = new Map();
function opaque(verseId) {
  if (!opaqueIds.has(Number(verseId))) opaqueIds.set(Number(verseId), `V${opaqueIds.size + 1}`);
  return opaqueIds.get(Number(verseId));
}

async function q(client, sql, params = []) {
  return (await client.query(sql, params)).rows;
}

/**
 * Key-ORDER-INSENSITIVE JSON, because half of these comparisons cross a jsonb
 * round trip. Postgres stores jsonb with its own key order (length, then
 * bytewise), so a stored surface and the freshly compiled one that produced it
 * serialize differently through plain `JSON.stringify` and compare unequal —
 * which is exactly the false alarm that halted the first run of this sweep
 * after it had written a perfectly correct projection.
 */
function stableJson(value) {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
}

async function enumerateCanonical(client) {
  return q(client, `
    select c.verse_id, c.config_revision, c.config, c.config_hash,
           c.compiled_payload_version,
           v.template_key, v.status, v.is_predefined, v.builder_config, v.compiled_payload
      from verse_configs c join verses v on v.verse_id = c.verse_id
     where c.config_authority = 'canonical'
       and v.status = 'active'
       and coalesce(v.is_predefined, false) = false
     order by c.verse_id`);
}

/**
 * What the sweep would do to one Verse, and whether it is safe to do it.
 *
 * `surfaceCarried` is the whole question: a stored projection that already
 * declares its authority AND carries the config's own surface needs nothing.
 */
function analyze(row) {
  const templateKey = row.template_key || "aesthetic_club";
  const compilerInput = canonicalToCompilerInput(row.config);
  const fresh = compilePersistedProjection({ templateKey, compilerInput, verseId: Number(row.verse_id) });

  const manifest = fresh?.manifest || {};
  const authorityStamped = manifest.configAuthority === "canonical";
  // The stamped surface must be the config's own, or the sweep would be
  // publishing something the owner never set.
  const surfaceFaithful = stableJson(manifest.builderSurface) === stableJson(compilerInput);

  const storedClass = classifyStoredProjection(row.compiled_payload, Number(row.verse_id));
  const storedManifest = row.compiled_payload?.manifest || {};
  const surfaceCarried = storedManifest.configAuthority === "canonical"
    && stableJson(storedManifest.builderSurface) === stableJson(compilerInput);
  const diffPaths = storedClass.present ? semanticDiffPaths(row.compiled_payload, fresh) : ["<absent>"];

  // What readers see now versus after — the reason this sweep exists.
  const before = effectiveBuilderSurface({ builder_config: row.builder_config, compiled_payload: row.compiled_payload });
  const after = effectiveBuilderSurface({ builder_config: row.builder_config, compiled_payload: fresh });
  const repairedKeys = Object.keys({ ...before, ...after })
    .filter((key) => stableJson(before[key]) !== stableJson(after[key]));

  return { fresh, authorityStamped, surfaceFaithful, storedClass, surfaceCarried, diffPaths, repairedKeys };
}

async function main() {
  const mode = process.argv[2];
  const yes = process.argv.includes("--yes");
  if (!["plan", "apply"].includes(mode)) {
    console.error("usage: refreshVerseOwnerSurfaceProjections.mjs <plan|apply> [--yes]");
    process.exit(2);
  }
  if (!process.env.DATABASE_URL) { console.error("✗ DATABASE_URL not set"); process.exit(2); }
  if (mode === "apply" && !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error("✗ SUPABASE_SERVICE_ROLE_KEY not set (needed for the RPC path)");
    process.exit(2);
  }

  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    const who = (await q(client, "select current_database() db, current_user usr"))[0];
    console.log(`Connected: db=${who.db} user=${who.usr}`);

    const rows = await enumerateCanonical(client);
    console.log(`canonical active verses: ${rows.length}`);

    let stop = false;
    for (const row of rows) {
      try {
        row.a = analyze(row);
      } catch (err) {
        check(`analyze ${opaque(row.verse_id)}`, false, `compile failed: ${err.code || err.message}`);
        stop = true;
        continue;
      }
      if (!row.a.authorityStamped) {
        check(`${opaque(row.verse_id)} authority stamped`, false, "fresh projection is not marked canonical — is the compiler change present?");
        stop = true;
      }
      if (!row.a.surfaceFaithful) {
        check(`${opaque(row.verse_id)} surface faithful`, false, "compiled builderSurface != the config's own surface");
        stop = true;
      }
    }
    if (stop) {
      console.error("\n✗ STOP: refusing to write. No Verse was touched.");
      process.exitCode = 1;
      return;
    }

    const needing = rows.filter((row) => !row.a.surfaceCarried);
    console.log(`already carrying the surface: ${rows.length - needing.length}`);
    console.log(`to re-stamp: ${needing.length}`);
    for (const row of needing) {
      const repaired = row.a.repairedKeys.length ? row.a.repairedKeys.join(", ") : "(no reader-visible change)";
      console.log(`  ${opaque(row.verse_id)} rev=${row.config_revision} storedShape=${row.a.storedClass.shape} fields readers gain: ${repaired}`);
    }

    if (mode === "plan") {
      console.log(`\n✓ plan complete — ${needing.length} verse(s) would be re-stamped, ${checks} checks, ${failures} failed (read-only, no writes)`);
      return;
    }

    if (!yes) { console.log("\n⚠  apply mode requires --yes to perform the LIVE re-stamp."); return; }

    console.log("\n== LIVE PROJECTION RE-STAMP ==");
    let applied = 0;
    let replayed = 0;
    for (const row of needing) {
      const verseId = Number(row.verse_id);
      const nextVersion = (Number(row.compiled_payload_version) || 1) + 1;
      let result;
      try {
        result = await configCoreService.applySystemProjectionRepair({
          verseId,
          expectedRevision: Number(row.config_revision),
          // Byte-identical: this sweep re-stamps a projection, never an intent.
          config: row.config,
          compiledPayload: row.a.fresh,
          payloadVersion: nextVersion,
          idempotencyKey: `${IDEMPOTENCY_PREFIX}:${verseId}:${IDEMPOTENCY_VERSION}`,
          impact: {
            reason: "owner_surface_carry",
            fieldsReadersGain: row.a.repairedKeys,
            priorShape: row.a.storedClass.shape,
          },
          events: [{ eventType: "config.applied", subjectType: "verse", subjectId: String(verseId), privacyClass: "internal", payload: {} }],
        });
      } catch (err) {
        check(`re-stamp ${opaque(verseId)}`, false, `error=${err.code || err.message}`);
        console.error("   ✗ halting — every Verse committed before this one is already verified.");
        break;
      }

      // Verify from the row itself, not from the return value: the point of the
      // sweep is what a reader will now find in `verses`.
      const [after] = await q(client,
        "select compiled_payload, builder_config, config_hash is not null as has_hash from verses v join verse_configs c on c.verse_id=v.verse_id where v.verse_id=$1",
        [verseId]);
      const manifest = after?.compiled_payload?.manifest || {};
      const carried = manifest.configAuthority === "canonical"
        && stableJson(manifest.builderSurface) === stableJson(canonicalToCompilerInput(row.config));
      const hashHeld = (await q(client, "select config_hash from verse_configs where verse_id=$1", [verseId]))[0]?.config_hash === row.config_hash;
      check(`re-stamp ${opaque(verseId)}`, carried && hashHeld,
        `rev=${result.revision} replayed=${result.replayed} surfaceCarried=${carried} configUnchanged=${hashHeld}`);
      if (!carried || !hashHeld) {
        console.error("   ✗ halting — the stored row did not come back as expected.");
        break;
      }
      if (result.replayed) replayed += 1; else applied += 1;
    }

    console.log(`\n${failures === 0 ? "✓" : "✗"} re-stamp complete — ${applied} written, ${replayed} replayed, ${checks} checks, ${failures} failed`);
    if (failures) process.exitCode = 1;
  } finally {
    await client.end();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
