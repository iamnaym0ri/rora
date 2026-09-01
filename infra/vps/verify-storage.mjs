#!/usr/bin/env node
/**
 * Verify restored Storage against the exported manifest.
 *
 *   node infra/vps/verify-storage.mjs <bundle>/storage
 *
 * Brief §21: "A metadata row alone does not prove a binary exists." So every
 * object is FETCHED and its bytes hashed — a row count comparison would pass on
 * a host with correct metadata and no files at all, which is exactly the failure
 * mode the version rule creates when someone copies a volume.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const DIR = process.argv[2];
if (!DIR) { console.error("usage: verify-storage.mjs <bundle>/storage"); process.exit(2); }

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
const H = { apikey: env.SERVICE_ROLE_KEY, authorization: `Bearer ${env.SERVICE_ROLE_KEY}` };
const BASE = "http://127.0.0.1:8000";

const manifest = JSON.parse(fs.readFileSync(path.join(DIR, "storage-manifest.json"), "utf8"));

const main = async () => {
  let checked = 0, missing = 0, wrongHash = 0, wrongSize = 0;
  for (const b of manifest.buckets) {
    for (const o of b.objects) {
      if (!o.sha256) continue;
      const enc = o.key.split("/").map(encodeURIComponent).join("/");
      const r = await fetch(`${BASE}/storage/v1/object/authenticated/${b.id}/${enc}`, { headers: H });
      checked++;
      if (!r.ok) { console.log(`  MISSING  ${b.id}/${o.key} -> HTTP ${r.status}`); missing++; continue; }
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length !== o.size) { console.log(`  SIZE     ${b.id}/${o.key} ${buf.length} != ${o.size}`); wrongSize++; continue; }
      if (createHash("sha256").update(buf).digest("hex") !== o.sha256) {
        console.log(`  HASH     ${b.id}/${o.key}`); wrongHash++;
      }
    }
  }
  const bad = missing + wrongHash + wrongSize;
  console.log(`  storage: ${checked} object(s) fetched — missing ${missing}, size ${wrongSize}, hash ${wrongHash}`);

  // Range and HEAD are part of the Media Gateway contract, so a restored host
  // that cannot do them is not actually equivalent even if every byte is right.
  const sample = manifest.buckets.flatMap((b) =>
    b.objects.filter((o) => o.sha256 && o.size > 1024).map((o) => ({ b: b.id, o })))[0];
  if (sample) {
    const enc = sample.o.key.split("/").map(encodeURIComponent).join("/");
    const u = `${BASE}/storage/v1/object/authenticated/${sample.b}/${enc}`;
    const rr = await fetch(u, { headers: { ...H, range: "bytes=0-99" } });
    const hr = await fetch(u, { method: "HEAD", headers: H });
    console.log(`  range: HTTP ${rr.status} (want 206), ${(await rr.arrayBuffer()).byteLength} bytes`);
    console.log(`  head : HTTP ${hr.status}, content-length ${hr.headers.get("content-length")}`);
    if (rr.status !== 206) { console.log("  FAIL: Range did not return 206"); process.exit(1); }
  }
  process.exit(bad ? 1 : 0);
};
main().catch((e) => { console.error("verify failed:", e.message); process.exit(1); });
