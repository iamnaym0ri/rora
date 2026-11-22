// REFINEMENT List 03 part 4 (coordinator #2555, 22 Nov 2026; carried in release 2.2.19u): the Privacy Policy says that
// Rora keeps copies of recent conversations and opened media on the device.
//   node docs/reports/release-2219u-2026-11-22/legal/build-r18.mjs <repo root>
// Privacy Policy r18 = r17 with exactly the one owner-approved sentence added after "...feature caches." in
// "Cookies, browser storage and device choices" (r18-wording.json) and one changelog line appended; the same 2 December
// 2026 effective date, no notice, no acceptance (as r10-r17). Terms stay r11. The upcoming pair becomes r11 + r18; every
// interim notice that covers r17 also covers r18 (r17 stays listed: step L18 repoints the served notice row).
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
const wording = JSON.parse(fs.readFileSync(path.join(here, 'r18-wording.json'), 'utf8'));
const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
const write = (value) => JSON.stringify(value, null, 2) + '\n';
if (write(catalog) !== catalogText || write(release) !== releaseText) throw Error('formatting_would_change');

const R17 = wording.base;
if (R17 !== 'privacy:2026-11-21.r17:1f7635730ad0538c') throw Error('unexpected_base');
const r17 = catalog.documents[R17];
if (!r17 || sha(r17.contentText) !== r17.sha256 || r17.contentText !== JSON.stringify(r17.content)) throw Error('r17_integrity');
if (catalog.upcoming.privacy !== R17 || release.intendedSelection.privacy !== R17 || release.documentHashes.privacy !== r17.sha256) {
  throw Error('r17_not_selected_or_already_built');
}
const content = JSON.parse(r17.contentText);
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
if (catalog.documents[id]) throw Error('r18_exists');
if (contentText.includes('$rora_legal_r18$')) throw Error('dollar_quote_tag_in_text');

catalog.documents[id] = { kind: 'privacy', sha256: digest, contentText, content, version: wording.version, id, effectiveDate: wording.effectiveDate };
catalog.upcoming = { ...catalog.upcoming, privacy: id };
for (const notice of Object.values(catalog.interimNotices)) {
  const at = (notice.appliesTo || []).indexOf(R17);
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
