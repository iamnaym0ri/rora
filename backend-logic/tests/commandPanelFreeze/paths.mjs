// Command freeze: portable source paths (VERSE-B6S2 CP03-FREEZE-WIN-01).
// ---------------------------------------------------------------------------
// The freeze records source files by their path relative to a root
// ("commands/commandConfirmation.js", "rora-frontend/src/…") and resolves those
// relative paths again later. Slicing the root's length off an absolute path
// and stripping a leading "/" is only correct on POSIX: on Windows the slice
// leaves "\commands\…", and resolving that is drive-rooted ("C:\commands\…",
// ENOENT), while any path that survived would carry backslashes into frozen
// values compared against POSIX keys. Both helpers take the path
// implementation as a parameter so the contract can drive the win32 shape on
// any machine.

import nodePath from "node:path";
import { statSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * The directory of a module, from its `import.meta.url`. A URL's `pathname` is
 * not a path: it keeps percent-encoding (a checkout with a space reads
 * "space%20checkout") and puts a slash before a Windows drive ("/C:/rw/…").
 * CP03-FREEZE-WIN-02 (iMac #897).
 */
export function moduleDir(url, impl = nodePath) {
  return impl.dirname(fileURLToPath(url, { windows: impl === nodePath.win32 }));
}

/**
 * `file` relative to `root`, with "/" separators, or null when `file` is not
 * inside `root` (the root itself included).
 */
export function posixRelative(root, file, impl = nodePath) {
  const rel = impl.relative(root, file);
  if (!rel || rel === ".." || rel.startsWith(`..${impl.sep}`) || impl.isAbsolute(rel)) return null;
  return rel.split(impl.sep).join("/");
}

function isFile(candidate) {
  try { return statSync(candidate).isFile(); } catch { return false; }
}

/**
 * A relative import (`spec`, as written in source) from `fromFile` (a "/"-path
 * relative to `srcRoot`), resolved to the "/"-path of the file it names inside
 * `srcRoot`, trying the extensions the client omits. Null when nothing inside
 * `srcRoot` matches: the scanner reads only the shared client.
 */
export function resolveModuleIn({ srcRoot, impl = nodePath, exists = isFile }, fromFile, spec) {
  const base = impl.resolve(impl.dirname(impl.resolve(srcRoot, fromFile)), spec);
  for (const candidate of [base, `${base}.js`, `${base}.jsx`, `${base}.mjs`]) {
    if (!exists(candidate)) continue;
    const rel = posixRelative(srcRoot, candidate, impl);
    if (rel) return rel;
  }
  return null;
}
