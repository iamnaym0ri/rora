#!/usr/bin/env node
/**
 * Import an exported Storage bundle into THIS host's Storage service.
 *
 *   node infra/vps/import-storage.mjs <bundle>/storage
 *
 * Uploads with upsert, so it is idempotent and safe to re-run after a partial
 * transfer.
 *
 * WHY UPLOAD RATHER THAN COPY FILES (brief §8)
 *
 * `storage.objects.version` names the physical file backing a row, and the local
 * Storage service owns it. The database restore has already written the SOURCE
 * host's version values into storage.objects. Uploading through the API makes
 * THIS host assign its own versions and update those rows — which is the point.
 * Dropping files into the volume instead would leave metadata pointing at
 * objects this host never wrote: every read 404s while the row insists the
 * object is there.
 *
 * So the order is: restore metadata, overwrite bytes through the API, and never
 * reapply an old version snapshot afterwards.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const DIR = process.argv[2];
if (!DIR) { console.error("usage: import-storage.mjs <bundle>/storage"); process.exit(2); }

// The data host's layout is /opt/rora-data on a native VPS and
// ~/projects/rora-infra on the original WSL host. RORA_ENV_FILE overrides both,
// so the same script works in either place without editing.
const ENV_PATH = process.env.RORA_ENV_FILE
  || (fs.existsSync("/opt/rora-data/supabase/.env")
        ? "/opt/rora-data/supabase/.env"
        : path.join(process.env.HOME, "projects/rora-infra/supabase/.env"));
const env = Object.fromEntries(
  fs.readFileSync(ENV_PATH, "utf8").split("\n")
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
const KEY = env.SERVICE_ROLE_KEY;
if (!KEY) { console.error("SERVICE_ROLE_KEY not found in " + ENV_PATH); process.exit(2); }
const BASE = "http://127.0.0.1:8000";
const H = { apikey: KEY, authorization: `Bearer ${KEY}` };

const manifest = JSON.parse(fs.readFileSync(path.join(DIR, "storage-manifest.json"), "utf8"));

const main = async () => {
  // Buckets first: an upload into a bucket that does not exist fails with a
  // message about the object, which sends people looking in the wrong place.
  const have = await (await fetch(`${BASE}/storage/v1/bucket`, { headers: H })).json();
  const haveIds = new Set(have.map((b) => b.id));
  for (const b of manifest.buckets) {
    if (haveIds.has(b.id)) { console.log(`bucket ${b.id}: exists`); continue; }
    const r = await fetch(`${BASE}/storage/v1/bucket`, {
      method: "POST", headers: { ...H, "content-type": "application/json" },
      body: JSON.stringify({ id: b.id, name: b.id, public: b.public }),
    });
    console.log(`bucket ${b.id}: create -> HTTP ${r.status}`);
  }

  let ok = 0, failed = 0, mismatched = 0;
  for (const b of manifest.buckets) {
    for (const o of b.objects) {
      if (!o.sha256) { console.log(`  skip (not exported) ${b.id}/${o.key}`); continue; }
      const src = path.join(DIR, "objects", b.id, o.key);
      let buf;
      try { buf = fs.readFileSync(src); }
      catch { console.log(`  MISSING FILE ${b.id}/${o.key}`); failed++; continue; }

      // Verify before upload. A bundle corrupted in transfer must be caught here,
      // not discovered later as a broken image in the product.
      const sha = createHash("sha256").update(buf).digest("hex");
      if (sha !== o.sha256) { console.log(`  HASH MISMATCH ${b.id}/${o.key}`); mismatched++; continue; }

      const enc = o.key.split("/").map(encodeURIComponent).join("/");
      const r = await fetch(`${BASE}/storage/v1/object/${b.id}/${enc}`, {
        method: "POST",
        headers: { ...H, "content-type": o.mime || "application/octet-stream", "x-upsert": "true" },
        body: buf,
      });
      if (r.ok) ok++;
      else { console.log(`  upload failed ${b.id}/${o.key} -> HTTP ${r.status}`); failed++; }
    }
    console.log(`bucket ${b.id}: ${b.objects.length} object(s) processed`);
  }
  console.log(`\nuploaded ${ok}, failed ${failed}, hash mismatches ${mismatched}`);
  process.exit(failed || mismatched ? 1 : 0);
};
main().catch((e) => { console.error("import failed:", e.message); process.exit(1); });
