// Hash-normalised comparison of two freeze builds (freeze-build.mjs outputs). Vite names each chunk after its
// content hash and every importer embeds those names, so one changed module renames many files. Here each
// 8-character name hash is replaced by "#" in file names AND contents; then the two builds are compared file by
// file. Also checks each side's combined hash against phone-freeze.json, to prove the reference side IS the
// recorded 2.2.13 reference.
//   node freeze-diff.mjs <ref out> <new out> <phone-freeze.json>
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const [refRoot, newRoot, manifestFile] = process.argv.slice(2);
const sha256 = (d) => createHash('sha256').update(d).digest('hex');
const HASHED = /-[A-Za-z0-9_-]{8}(?=\.(?:js|css|mjs|woff2?|ttf|png|svg|jpe?g|webp|json|wasm)\b)/g;
function tree(dir) {
  const files = {};
  (function walk(d) {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full); else files[path.relative(dir, full).split(path.sep).join('/')] = readFileSync(full);
    }
  })(dir);
  return files;
}
function combined(files) {
  const sorted = Object.keys(files).sort().map((k) => `${sha256(files[k])}  ${k}`).join('\n');
  return sha256(sorted);
}
function normalise(files) {
  const out = {};
  for (const [name, bytes] of Object.entries(files)) {
    const key = name.replace(HASHED, '-#');
    const text = /\.(js|css|html|json|map|txt|webmanifest|svg)$/.test(name) ? bytes.toString('utf8').replace(HASHED, '-#') : null;
    // Several chunks can share a base name (e.g. two composerPreview chunks): compare them as a sorted group.
    (out[key] ||= []).push(text === null ? sha256(bytes) : sha256(text));
  }
  for (const key of Object.keys(out)) out[key] = out[key].sort().join(',');
  return out;
}
const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
const report = {};
for (const [target, key] of [['app', 'app'], ['web-phone', 'webPhone']]) {
  const ref = tree(path.join(refRoot, target)), now = tree(path.join(newRoot, target));
  const nr = normalise(ref), nn = normalise(now);
  const differ = [...new Set([...Object.keys(nr), ...Object.keys(nn)])].sort().filter((k) => nr[k] !== nn[k])
    .map((k) => (!(k in nr) ? `added ${k}` : !(k in nn) ? `missing ${k}` : `changed ${k}`));
  report[target] = {
    referenceSideIsRecorded: combined(ref) === manifest.targets[key].bundle.combined,
    referenceFiles: Object.keys(ref).length, newFiles: Object.keys(now).length,
    renamedOnlyByHash: Object.keys(now).filter((k) => !(k in ref)).length,
    contentDifferencesAfterNormalising: differ,
  };
}
console.log(JSON.stringify(report, null, 1));
