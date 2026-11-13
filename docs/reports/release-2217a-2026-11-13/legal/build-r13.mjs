// Release 2.2.17a: write Privacy Policy r13 into shared/legal/catalog.json and select it in shared/legal/release.json.
//   node docs/reports/release-2217a-2026-11-13/legal/build-r13.mjs <repo root>
// r13 = r12 with exactly one sentence of section p13 paragraph 2 replaced (owner-approved wording, r13-wording.json)
// and one changelog line appended; same 2 December 2026 effective date. The upcoming pair becomes r10 terms + r13
// privacy; every interim notice that covers r12 also covers r13 (r12 stays listed until step L13 repoints the served
// notice row). Idempotent: refuses to run twice. Formatting is kept (2-space JSON, trailing newline).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] || '.');
const here = path.dirname(fileURLToPath(import.meta.url));
const catalogPath = path.join(root, 'shared/legal/catalog.json'), releasePath = path.join(root, 'shared/legal/release.json');
const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
const release = JSON.parse(fs.readFileSync(releasePath, 'utf8'));
const wording = JSON.parse(fs.readFileSync(path.join(here, 'r13-wording.json'), 'utf8'));
const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
const R12 = wording.base;
const r12 = catalog.documents[R12];
if (!r12 || sha(r12.contentText) !== r12.sha256 || r12.contentText !== JSON.stringify(r12.content)) throw Error('r12_integrity');
if (catalog.upcoming.privacy !== R12 || release.intendedSelection.privacy !== R12) throw Error('r12_not_selected_or_already_built');
const content = JSON.parse(r12.contentText);
for (const change of wording.changes) {
  const section = content.sections.find((s) => s.id === change.section);
  const paragraph = section?.paragraphs?.[change.index];
  if (typeof paragraph !== 'string' || paragraph.split(change.sentenceBefore).length !== 2) throw Error(`sentence_not_found_${change.section}_${change.index}`);
  section.paragraphs[change.index] = paragraph.replace(change.sentenceBefore, change.sentenceAfter);
}
const changes = content.sections.find((s) => s.id === 'changes');
changes.paragraphs.push(wording.changelog);
const contentText = JSON.stringify(content);
const digest = sha(contentText);
const id = `privacy:${wording.version}:${digest.slice(0, 16)}`;
if (catalog.documents[id]) throw Error('r13_exists');
catalog.documents[id] = { kind: 'privacy', sha256: digest, contentText, content, version: wording.version, id, effectiveDate: wording.effectiveDate };
catalog.upcoming = { ...catalog.upcoming, privacy: id };
for (const notice of Object.values(catalog.interimNotices)) {
  const at = (notice.appliesTo || []).indexOf(R12);
  if (at >= 0) notice.appliesTo.splice(at + 1, 0, id);
}
release.intendedSelection = { ...release.intendedSelection, privacy: id };
release.documentHashes = { ...release.documentHashes, privacy: digest };
fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\n');
fs.writeFileSync(releasePath, JSON.stringify(release, null, 2) + '\n');
console.log(JSON.stringify({ id, sha256: digest }));
