// Re-record the legal source bindings of the files given (sha256 of the file bytes, as releaseGuard.mjs checks).
// Replaces each old hash string in shared/legal/release.json in place (formatting preserved). Prints old -> new.
import fs from 'node:fs'; import crypto from 'node:crypto'; import path from 'node:path';
const root = process.argv[2]; const files = process.argv.slice(3);
const relPath = path.join(root, 'shared/legal/release.json');
let text = fs.readFileSync(relPath, 'utf8'); const rel = JSON.parse(text);
for (const f of files) {
  const old = rel.sourceBindings[f]; if (!old) throw Error('not bound: ' + f);
  const now = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex');
  if (old === now) { console.log(`${f}  unchanged ${old.slice(0, 8)}`); continue; }
  if (text.split(old).length !== 2) throw Error('hash not unique in release.json: ' + f);
  text = text.replace(old, now); console.log(`${f}  ${old.slice(0, 8)}… -> ${now.slice(0, 8)}…`);
}
fs.writeFileSync(relPath, text);
