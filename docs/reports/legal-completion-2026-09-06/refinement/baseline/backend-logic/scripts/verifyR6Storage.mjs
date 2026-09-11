// R6 read-only verification: confirms the storage_access_mode migration was
// applied (column + CHECK + index) and the private bucket exists & is private.
// NO writes, NO uploads, NO secrets printed. Run from backend-logic/:
//   node scripts/verifyR6Storage.mjs
import dotenv from "dotenv";
dotenv.config();
import pg from "pg";
import { createClient } from "@supabase/supabase-js";

const out = [];
const log = (ok, label, detail = "") => out.push(`${ok === true ? "✅" : ok === false ? "❌" : "•"} ${label}${detail ? ` — ${detail}` : ""}`);

let schemaOk = false;
let bucketOk = false;

// ── 1. Schema (DATABASE_URL via pg, read-only information_schema / pg_catalog) ──
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  log(false, "DATABASE_URL not set — cannot introspect schema");
} else {
  const client = new pg.Client({ connectionString: DATABASE_URL, ssl: { rejectUnauthorized: false } });
  try {
    await client.connect();

    const col = await client.query(
      `SELECT data_type, is_nullable, column_default
         FROM information_schema.columns
        WHERE table_name = 'verse_resources' AND column_name = 'storage_access_mode'`
    );
    if (col.rowCount === 0) {
      log(false, "column verse_resources.storage_access_mode MISSING (migration not applied)");
    } else {
      const r = col.rows[0];
      const good = r.data_type === "text" && r.is_nullable === "NO" && /['"]?public['"]?/.test(String(r.column_default || ""));
      log(good, "column storage_access_mode present",
        `type=${r.data_type}, nullable=${r.is_nullable}, default=${r.column_default}`);
    }

    const chk = await client.query(
      `SELECT pg_get_constraintdef(oid) AS def
         FROM pg_constraint
        WHERE conname = 'verse_resources_storage_access_mode_chk'`
    );
    if (chk.rowCount === 0) {
      log(false, "CHECK verse_resources_storage_access_mode_chk MISSING");
    } else {
      const def = String(chk.rows[0].def);
      const good = def.includes("public") && def.includes("private");
      log(good, "CHECK constraint present", def);
    }

    const idx = await client.query(
      `SELECT indexname FROM pg_indexes
        WHERE tablename = 'verse_resources' AND indexname = 'verse_resources_verse_access_mode_idx'`
    );
    log(idx.rowCount > 0, "index verse_resources_verse_access_mode_idx present");

    // Distribution of existing rows by mode (read-only sanity).
    const dist = await client.query(
      `SELECT storage_access_mode, count(*)::int AS n FROM verse_resources GROUP BY 1 ORDER BY 1`
    );
    const summary = dist.rows.map((d) => `${d.storage_access_mode}=${d.n}`).join(", ") || "(no rows)";
    log(null, "existing row distribution by mode", summary);

    schemaOk = col.rowCount > 0 && chk.rowCount > 0;
  } catch (err) {
    log(false, "schema introspection failed", err?.message || String(err));
  } finally {
    await client.end().catch(() => {});
  }
}

// ── 2. Bucket (service-role storage API, read-only listBuckets) ──
const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const PRIVATE_BUCKET = process.env.SUPABASE_RESOURCE_PRIVATE_BUCKET || "rora-resource-private";
log(null, "expected private bucket name", PRIVATE_BUCKET +
  (process.env.SUPABASE_RESOURCE_PRIVATE_BUCKET ? " (from SUPABASE_RESOURCE_PRIVATE_BUCKET)" : " (code default)"));

if (!SUPABASE_URL || !SERVICE_KEY) {
  log(false, "SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set — cannot check bucket");
} else {
  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  try {
    const { data: buckets, error } = await admin.storage.listBuckets();
    if (error) {
      log(false, "listBuckets failed", error.message);
    } else {
      const names = (buckets || []).map((b) => b.name);
      const target = (buckets || []).find((b) => b.name === PRIVATE_BUCKET);
      log(null, "buckets visible to service role", names.join(", ") || "(none)");
      if (!target) {
        log(false, `private bucket "${PRIVATE_BUCKET}" NOT found`);
      } else {
        const isPrivate = target.public === false;
        log(isPrivate, `private bucket "${PRIVATE_BUCKET}" exists`,
          `public=${target.public}${isPrivate ? "" : " ⚠ should be OFF"}`);
        bucketOk = isPrivate;
      }
    }
  } catch (err) {
    log(false, "bucket check threw", err?.message || String(err));
  }
}

// ── 3. Provisioned flag (affects diagnostics labels only, not function) ──
const provFlag = String(process.env.VERSE_RESOURCE_PRIVATE_STORAGE || "").trim().toLowerCase();
const provSet = ["1", "true", "yes", "on"].includes(provFlag);
log(provSet ? true : null, "VERSE_RESOURCE_PRIVATE_STORAGE provisioned flag",
  provSet ? "set (diagnostics will report provisioned)" : "NOT set (functionality works; overview shows provisioned=false)");

console.log("\n=== R6 STORAGE VERIFICATION ===");
for (const line of out) console.log(line);
console.log(`\nREADY FOR LIVE E2E: ${schemaOk && bucketOk ? "YES ✅" : "NO ❌ (see ❌ lines above)"}`);
process.exit(schemaOk && bucketOk ? 0 : 1);
