// Re-record ONE source binding in shared/legal/release.json after an authorised edit of that file
// (owner grant Part 1b: rora-frontend/src/pages/legal/UpcomingPolicy.jsx). Everything else is asserted unchanged.
//   node refresh-binding.mjs <repoRoot> <boundFile> <originalCopyOfThatFile>
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [root, file, original] = process.argv.slice(2);
const releaseFile = path.join(root, 'shared/legal/release.json');
const text = fs.readFileSync(releaseFile, 'utf8');
const release = JSON.parse(text);
const before = structuredClone(release);
const sha = (b) => createHash('sha256').update(b).digest('hex');
if (JSON.stringify(release, null, 2) + '\n' !== text) throw Error('format_not_reproducible');
if (!(file in release.sourceBindings)) throw Error('not_a_bound_file');
const oldHash = release.sourceBindings[file];
if (oldHash !== sha(fs.readFileSync(original))) throw Error('recorded_binding_is_not_the_original_file');
const newHash = sha(fs.readFileSync(path.join(root, file)));
if (newHash === oldHash) throw Error('file_unchanged');
release.sourceBindings[file] = newHash;
for (const [k, v] of Object.entries(before)) if (k !== 'sourceBindings' && !isDeepStrictEqual(release[k], v)) throw Error(`changed:${k}`);
const others = Object.keys(before.sourceBindings).filter((f) => f !== file);
if (!others.every((f) => release.sourceBindings[f] === before.sourceBindings[f]) || Object.keys(release.sourceBindings).join() !== Object.keys(before.sourceBindings).join()) throw Error('other_binding_changed');
fs.writeFileSync(releaseFile, JSON.stringify(release, null, 2) + '\n');
console.log(JSON.stringify({ file, oldHash, newHash, otherBindingsUnchanged: others.length }));
