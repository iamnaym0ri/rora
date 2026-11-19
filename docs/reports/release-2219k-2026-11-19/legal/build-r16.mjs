// Release 2.2.19k (owner, 19 Nov 2026: "turn on the feature and add changes to the privacy as needed but do NOT email
// nobody, no notice"): write Privacy Policy r16 into shared/legal/catalog.json and select it in shared/legal/release.json.
//   node docs/reports/release-2219k-2026-11-19/legal/build-r16.mjs <repo root>
// r16 = r15 with exactly the four directed sentences extended (r16-wording.json: the account switch's device record,
// notifications for every account on a device, the device cookie, and its retention line) and one changelog line
// appended; the same 2 December 2026 effective date and no notice (owner). Terms stay r11. The upcoming pair becomes
// r11 terms + r16 privacy; every interim notice that covers r15 also covers r16 (r15 stays listed: step L16 repoints the
// served notice row, and the history keeps it). The same pattern as build-r15.mjs (release 2.2.19g).
// release.json: ONLY intendedSelection.privacy and documentHashes.privacy change; the script refuses anything else.
// Idempotent: refuses to run twice. Formatting is kept (2-space JSON, trailing newline), and refused if it would not be.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] || '.');
const here = path.dirname(fileURLToPath(import.meta.url));
const catalogPath = path.join(root, 'shared/legal/catalog.json'), releasePath = path.join(root, 'shared/legal/release.json');
const catalogText = fs.readFileSync(catalogPath, 'utf8'), releaseText = fs.readFileSync(releasePath, 'utf8');
const catalog = JSON.parse(catalogText);
const release = JSON.parse(releaseText);
const wording = JSON.parse(fs.readFileSync(path.join(here, 'r16-wording.json'), 'utf8'));
const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
const write = (value) => JSON.stringify(value, null, 2) + '\n';
if (write(catalog) !== catalogText || write(release) !== releaseText) throw Error('formatting_would_change');

const R15 = wording.base;
if (R15 !== 'privacy:2026-11-16.r15:4bb7f029bb1569cf') throw Error('unexpected_base');
const r15 = catalog.documents[R15];
if (!r15 || sha(r15.contentText) !== r15.sha256 || r15.contentText !== JSON.stringify(r15.content)) throw Error('r15_integrity');
if (catalog.upcoming.privacy !== R15 || release.intendedSelection.privacy !== R15 || release.documentHashes.privacy !== r15.sha256) {
  throw Error('r15_not_selected_or_already_built');
}
const content = JSON.parse(r15.contentText);
for (const change of wording.changes) {
  const section = content.sections.find((s) => s.id === change.section);
  const paragraph = section?.paragraphs?.[change.index];
  if (typeof paragraph !== 'string' || paragraph.split(change.sentenceBefore).length !== 2) throw Error(`sentence_not_found_${change.section}_${change.index}`);
  section.paragraphs[change.index] = paragraph.replace(change.sentenceBefore, change.sentenceAfter);
}
const changes = content.sections.find((s) => s.id === 'changes');
if (!changes) throw Error('no_changes_section');
changes.paragraphs.push(wording.changelog);
const contentText = JSON.stringify(content);
const digest = sha(contentText);
const id = `privacy:${wording.version}:${digest.slice(0, 16)}`;
if (catalog.documents[id]) throw Error('r16_exists');
if (contentText.includes('$rora_legal_r16$')) throw Error('dollar_quote_tag_in_text');

catalog.documents[id] = { kind: 'privacy', sha256: digest, contentText, content, version: wording.version, id, effectiveDate: wording.effectiveDate };
catalog.upcoming = { ...catalog.upcoming, privacy: id };
for (const notice of Object.values(catalog.interimNotices)) {
  const at = (notice.appliesTo || []).indexOf(R15);
  if (at >= 0) notice.appliesTo.splice(at + 1, 0, id);
}

const releaseBefore = JSON.stringify({ ...release, intendedSelection: { ...release.intendedSelection, privacy: null }, documentHashes: { ...release.documentHashes, privacy: null } });
release.intendedSelection.privacy = id;
release.documentHashes.privacy = digest;
const releaseAfter = JSON.stringify({ ...release, intendedSelection: { ...release.intendedSelection, privacy: null }, documentHashes: { ...release.documentHashes, privacy: null } });
if (releaseBefore !== releaseAfter) throw Error('release_would_change_beyond_the_privacy_selection');

fs.writeFileSync(catalogPath, write(catalog));
fs.writeFileSync(releasePath, write(release));
console.log(JSON.stringify({ id, sha256: digest, builtAt: new Date().toISOString() }));
