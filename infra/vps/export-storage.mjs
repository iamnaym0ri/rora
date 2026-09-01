#!/usr/bin/env node
/**
 * Export self-hosted Supabase Storage to a portable bundle.
 *
 *   node infra/vps/export-storage.mjs <outdir>
 *
 * Writes:
 *   <outdir>/objects/<bucket>/<key>        the bytes, path-preserved
 *   <outdir>/storage-manifest.json         bucket, key, size, sha256, mime, visibility
 *
 * WHY NOT COPY THE DOCKER VOLUME
 *
 * The brief forbids it and it is right to. A volume copy carries the physical
 * layout of one Storage version, and `storage.objects.version` is state the
 * LOCAL Storage service owns — it names the physical file backing a row. Moving
 * rows and files between hosts and keeping the old version column is how you get
 * metadata that points at objects the new host has never heard of. Going through
 * the API means the destination assigns its own versions on upload, which is the
 * only arrangement where the metadata and the bytes cannot disagree.
 *
 * CREDENTIALS
 *
 * Read in-process from the self-hosted `.env`. Never taken from argv, never
 * placed in the environment of a child process, never printed. This program is
 * the reason that rule exists: an earlier session leaked a production password by
 * routing it through a shell to reach a one-liner.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";

const OUT = process.argv[2];
if (!OUT) {
  console.error("usage: export-storage.mjs <outdir>");
  process.exit(2);
}

const ENV_PATH = "/home/iamnaym0ri/projects/rora-infra/supabase/.env";
const env = Object.fromEntries(
  fs.readFileSync(ENV_PATH, "utf8").split("\n")
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const KEY = env.SERVICE_ROLE_KEY;
// Loopback on purpose: the export runs on the data host, so it needs neither the
// Tailnet nor the gateway's public identity.
const BASE = "http://127.0.0.1:8000";
if (!KEY) { console.error("SERVICE_ROLE_KEY not found"); process.exit(2); }

const H = { apikey: KEY, authorization: `Bearer ${KEY}` };

async function api(pathname, init = {}) {
  const r = await fetch(`${BASE}${pathname}`, { ...init, headers: { ...H, ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`${init.method || "GET"} ${pathname} -> HTTP ${r.status}`);
  return r;
}

/** List a bucket exhaustively. The API pages, and a partial listing would produce
 *  a bundle that looks complete and is not. */
async function listAll(bucket, prefix = "") {
  const out = [];
  const LIMIT = 100;
  for (let offset = 0; ; offset += LIMIT) {
    const r = await api(`/storage/v1/object/list/${bucket}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prefix, limit: LIMIT, offset, sortBy: { column: "name", order: "asc" } }),
    });
    const page = await r.json();
    if (!page.length) break;
    for (const e of page) {
      const key = prefix ? `${prefix}/${e.name}` : e.name;
      // A folder comes back with a null id. Recurse rather than treating it as
      // an object, or every nested key is silently lost.
      if (e.id === null) out.push(...await listAll(bucket, key));
      else out.push({ key, size: e.metadata?.size ?? null, mime: e.metadata?.mimetype ?? null });
    }
    if (page.length < LIMIT) break;
  }
  return out;
}

const main = async () => {
  const bres = await api("/storage/v1/bucket");
  const buckets = await bres.json();
  console.log(`buckets: ${buckets.map((b) => `${b.id}${b.public ? "(public)" : "(private)"}`).join(", ")}`);

  const manifest = { exportedAt: new Date().toISOString(), source: "self-hosted supabase (WSL rora-data)", buckets: [] };
  let totalObjects = 0, totalBytes = 0, failures = 0;

  for (const b of buckets) {
    const objects = await listAll(b.id);
    console.log(`  ${b.id}: ${objects.length} object(s)`);
    const rows = [];
    for (const o of objects) {
      const dest = path.join(OUT, "objects", b.id, o.key);
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      try {
        // The authenticated object route works for public and private buckets
        // alike, so one code path covers both and the export cannot silently
        // skip private content.
        const r = await api(`/storage/v1/object/authenticated/${b.id}/${o.key.split("/").map(encodeURIComponent).join("/")}`);
        const buf = Buffer.from(await r.arrayBuffer());
        await fsp.writeFile(dest, buf);
        const sha = createHash("sha256").update(buf).digest("hex");
        rows.push({ key: o.key, size: buf.length, sha256: sha, mime: o.mime,
                    sizeMatchesMetadata: o.size == null || Number(o.size) === buf.length });
        totalObjects += 1; totalBytes += buf.length;
      } catch (err) {
        failures += 1;
        rows.push({ key: o.key, size: o.size, sha256: null, mime: o.mime, error: String(err.message) });
        console.log(`    FAILED ${o.key}: ${err.message}`);
      }
    }
    manifest.buckets.push({ id: b.id, public: b.public, objectCount: rows.length,
                            byteTotal: rows.reduce((a, r) => a + (r.size || 0), 0), objects: rows });
  }

  manifest.totals = { objects: totalObjects, bytes: totalBytes, failures };
  await fsp.writeFile(path.join(OUT, "storage-manifest.json"), JSON.stringify(manifest, null, 2));

  const mismatched = manifest.buckets.flatMap((b) => b.objects.filter((o) => o.sizeMatchesMetadata === false));
  console.log(`\nexported ${totalObjects} object(s), ${(totalBytes / 1048576).toFixed(2)} MiB`);
  console.log(`failures: ${failures}`);
  console.log(`size disagreements with metadata: ${mismatched.length}`);
  process.exit(failures ? 1 : 0);
};

main().catch((e) => { console.error("export failed:", e.message); process.exit(1); });
