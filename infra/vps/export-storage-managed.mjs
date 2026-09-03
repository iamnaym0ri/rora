/**
 * Export MANAGED Supabase Storage to the same portable bundle shape that
 * `export-storage.mjs` produces for a self-hosted host.
 *
 *   node infra/vps/export-storage-managed.mjs <outdir>
 *
 * Writes:
 *   <outdir>/objects/<bucket>/<key>        the bytes, path-preserved
 *   <outdir>/storage-manifest.json         bucket, key, size, sha256, mime, visibility
 *
 * WHY A SECOND EXPORTER
 *
 * `export-storage.mjs` is hardwired to `http://127.0.0.1:8000` and the
 * self-hosted `.env`, because it runs ON the data host. The final refresh has to
 * pull from managed Supabase instead, and the destination importer
 * (`import-storage.mjs`) is unchanged — so this produces byte-identical bundle
 * semantics from a different source rather than teaching the importer a second
 * input shape.
 *
 * The version rule that governs the whole storage half is stated in
 * `import-storage.mjs` and holds here too: `storage.objects.version` names the
 * physical file and the DESTINATION Storage service owns it. This exporter
 * therefore records bytes and hashes, never versions.
 *
 * CREDENTIALS
 *
 * Read in-process from the application `.env`. Never taken from argv, never
 * placed in a child process environment, never printed.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";

const OUT = process.argv[2];
if (!OUT) {
  console.error("usage: export-storage-managed.mjs <outdir>");
  process.exit(2);
}

const ENV_PATH = process.env.RORA_APP_ENV_FILE
  || "/home/iamnaym0ri/projects/rora/backend-logic/.env";
const env = Object.fromEntries(
  fs.readFileSync(ENV_PATH, "utf8").split("\n")
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const KEY = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_A_KEY;
const BASE = (env.SUPABASE_URL || "").replace(/\/+$/, "");
if (!KEY) { console.error("no service role key found in " + ENV_PATH); process.exit(2); }
if (!BASE) { console.error("SUPABASE_URL not found in " + ENV_PATH); process.exit(2); }

const H = { apikey: KEY, authorization: `Bearer ${KEY}` };

async function api(pathname, init = {}) {
  const r = await fetch(`${BASE}${pathname}`, { ...init, headers: { ...H, ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`${init.method || "GET"} ${pathname} -> HTTP ${r.status}`);
  return r;
}

/**
 * List a bucket exhaustively.
 *
 * The API pages at 100 by default and a partial listing produces a bundle that
 * looks complete and is not — which is exactly the failure this migration
 * cannot afford, because the count would still "match" a truncated expectation.
 * Recurses into prefixes: the list endpoint returns folders as zero-id rows.
 */
async function listAll(bucket, prefix = "") {
  const out = [];
  let offset = 0;
  for (;;) {
    const r = await api(`/storage/v1/object/list/${bucket}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prefix, limit: 100, offset, sortBy: { column: "name", order: "asc" } }),
    });
    const page = await r.json();
    if (!Array.isArray(page) || page.length === 0) break;
    for (const row of page) {
      const key = prefix ? `${prefix}/${row.name}` : row.name;
      // A folder row carries no id and no metadata; recurse into it.
      if (row.id === null || row.id === undefined) out.push(...await listAll(bucket, key));
      else out.push({ key, size: row.metadata?.size ?? null, mime: row.metadata?.mimetype ?? null });
    }
    if (page.length < 100) break;
    offset += page.length;
  }
  return out;
}

const main = async () => {
  await fsp.mkdir(OUT, { recursive: true });
  const buckets = await (await api("/storage/v1/bucket")).json();
  const manifest = { source: BASE, exportedAt: new Date().toISOString(), buckets: [] };
  let totalObjects = 0, totalBytes = 0, failures = 0;

  for (const b of buckets) {
    const listed = await listAll(b.id);
    const rows = [];
    for (const o of listed) {
      const enc = o.key.split("/").map(encodeURIComponent).join("/");
      let buf = null;
      try {
        const r = await api(`/storage/v1/object/${b.id}/${enc}`);
        buf = Buffer.from(await r.arrayBuffer());
      } catch (e) {
        console.log(`  FAILED ${b.id}/${o.key}: ${e.message}`);
        failures++;
        rows.push({ ...o, sha256: null, exported: false });
        continue;
      }
      const dest = path.join(OUT, "objects", b.id, o.key);
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      await fsp.writeFile(dest, buf);
      const sha = createHash("sha256").update(buf).digest("hex");
      // Recorded, not enforced: a disagreement between the metadata size and the
      // bytes actually served is a source-side fact the destination should know.
      const sizeMatchesMetadata = o.size == null ? null : o.size === buf.length;
      rows.push({ key: o.key, size: buf.length, metadataSize: o.size, sizeMatchesMetadata,
                  sha256: sha, mime: o.mime, exported: true });
      totalObjects++; totalBytes += buf.length;
    }
    manifest.buckets.push({ id: b.id, public: b.public, objectCount: rows.length,
                            byteTotal: rows.reduce((a, r) => a + (r.size || 0), 0), objects: rows });
    console.log(`bucket ${b.id} (${b.public ? "public" : "private"}): ${rows.length} object(s)`);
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
