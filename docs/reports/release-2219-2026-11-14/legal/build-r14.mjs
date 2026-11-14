// Release 2.2.19 (owner item 19): write Privacy Policy r14 and Terms r11 into shared/legal/catalog.json and select
// them in shared/legal/release.json.
//   node docs/reports/release-2219-2026-11-14/legal/build-r14.mjs <repo root>
// r14 = r13 and r11 = r10 terms, each with exactly the owner-directed sentences replaced (r14-wording.json) and one
// changelog line appended; the same 2 December 2026 effective date. The upcoming pair becomes r11 terms + r14 privacy;
// every interim notice that covers r13 (or r10 terms) also covers r14 (or r11), and r13/r10 stay listed until step L14
// repoints the served notice row. Idempotent: refuses to run twice. Formatting kept (2-space JSON, trailing newline).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] || '.');
const here = path.dirname(fileURLToPath(import.meta.url));
const catalogPath = path.join(root, 'shared/legal/catalog.json'), releasePath = path.join(root, 'shared/legal/release.json');
const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
const release = JSON.parse(fs.readFileSync(releasePath, 'utf8'));
const wording = JSON.parse(fs.readFileSync(path.join(here, 'r14-wording.json'), 'utf8'));
const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');

function build(kind) {
  const w = wording[kind];
  const base = catalog.documents[w.base];
  if (!base || sha(base.contentText) !== base.sha256 || base.contentText !== JSON.stringify(base.content)) throw Error(`${kind}_base_integrity`);
  if (catalog.upcoming[kind] !== w.base || release.intendedSelection[kind] !== w.base) throw Error(`${kind}_base_not_selected_or_already_built`);
  const content = JSON.parse(base.contentText);
  for (const change of w.changes) {
    const section = content.sections.find((s) => s.id === change.section);
    const paragraph = section?.paragraphs?.[change.index];
    if (typeof paragraph !== 'string' || paragraph.split(change.sentenceBefore).length !== 2) throw Error(`${kind}_sentence_not_found_${change.section}_${change.index}`);
    section.paragraphs[change.index] = paragraph.replace(change.sentenceBefore, change.sentenceAfter);
  }
  const changes = content.sections.find((s) => s.id === 'changes');
  if (!changes) throw Error(`${kind}_no_changes_section`);
  changes.paragraphs.push(w.changelog);
  const contentText = JSON.stringify(content);
  const digest = sha(contentText);
  const id = `${kind}:${w.version}:${digest.slice(0, 16)}`;
  if (catalog.documents[id]) throw Error(`${kind}_exists`);
  const doc = { kind, sha256: digest, contentText, content, version: w.version, id };
  if ('effectiveDate' in base || kind === 'privacy') doc.effectiveDate = w.effectiveDate;
  catalog.documents[id] = doc;
  catalog.upcoming = { ...catalog.upcoming, [kind]: id };
  for (const notice of Object.values(catalog.interimNotices)) {
    const at = (notice.appliesTo || []).indexOf(w.base);
    if (at >= 0) notice.appliesTo.splice(at + 1, 0, id);
  }
  release.intendedSelection = { ...release.intendedSelection, [kind]: id };
  release.documentHashes = { ...release.documentHashes, [kind]: digest };
  return { id, sha256: digest };
}

const out = { privacy: build('privacy'), terms: build('terms') };
fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\n');
fs.writeFileSync(releasePath, JSON.stringify(release, null, 2) + '\n');
console.log(JSON.stringify(out));
