/**
 * The embedded-postgres binaries load their libraries by soname (libpq.so.5,
 * libicuuc.so.60, ...), but the package ships only the versioned files; its
 * own postinstall (hydrate-symlinks) creates the soname links inside
 * node_modules and does not run under an install that skips scripts. Without
 * them initdb exits 127 ("libpq.so.5: cannot open shared object file").
 *
 * This helper creates exactly the links the package's pg-symlinks.json lists,
 * in a temporary directory OUTSIDE node_modules (which is never edited), and
 * prepends that directory to LD_LIBRARY_PATH. embedded-postgres spawns initdb
 * and postgres with a copy of process.env, so they inherit it. Idempotent;
 * Linux only (elsewhere it does nothing).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

let prepared = null;
export function prepareEmbeddedPostgresLibs() {
  if (prepared !== null || process.platform !== "linux") return prepared;
  const require = createRequire(import.meta.url);
  let root;
  // The package exports only its entry point (not package.json): walk up from it to the package root.
  try { root = path.dirname(require.resolve(`@embedded-postgres/linux-${process.arch}`)); }
  catch { prepared = false; return prepared; }
  while (!fs.existsSync(path.join(root, "package.json")) && path.dirname(root) !== root) root = path.dirname(root);
  const map = path.join(root, "native", "pg-symlinks.json");
  if (!fs.existsSync(map)) { prepared = false; return prepared; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rora-embedded-pg-libs-"));
  for (const { source, target } of JSON.parse(fs.readFileSync(map, "utf8"))) {
    const from = path.join(root, source);
    const link = path.join(dir, path.basename(target));
    if (fs.existsSync(from) && !fs.existsSync(link)) fs.symlinkSync(from, link);
  }
  // The links, then the package's own library directory (libssl/libcrypto/libz ship there under their sonames).
  process.env.LD_LIBRARY_PATH = [dir, path.join(root, "native", "lib"), process.env.LD_LIBRARY_PATH].filter(Boolean).join(path.delimiter);
  prepared = dir;
  return prepared;
}
