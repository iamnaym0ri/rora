// REFINEMENT List 01 S6 (coordinator #2436, 21 Nov 2026; carried in release 2.2.19q): legal texts match GIPHY-direct GIFs.
//   node docs/reports/release-2219q-2026-11-21/legal/build-r17.mjs <repo root>
// 1. Privacy Policy r17 = r16 with exactly the two directed sentences corrected (r17-wording.json: GIPHY now receives the
//    device's IP address for picker and direct-message GIFs) and one changelog line appended; the same 2 December 2026
//    effective date, no notice, no acceptance (as r10-r16). Terms stay r11. The upcoming pair becomes r11 + r17; every
//    interim notice that covers r16 also covers r17 (r16 stays listed: step L17 repoints the served notice row).
// 2. The interim notices provider-gifs-privacy and provider-gifs-terms are revised (gif-notices-wording.json): notices,
//    not versions, so no document id, hash, acceptance or date changes; their sha256 is recomputed (paragraphs joined by a
//    blank line, UTF-8) and their appliesTo lists are kept (privacy gains r17 like every r16 notice).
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
const wording = JSON.parse(fs.readFileSync(path.join(here, 'r17-wording.json'), 'utf8'));
const notices = JSON.parse(fs.readFileSync(path.join(here, 'gif-notices-wording.json'), 'utf8'));
const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
const write = (value) => JSON.stringify(value, null, 2) + '\n';
if (write(catalog) !== catalogText || write(release) !== releaseText) throw Error('formatting_would_change');

const R16 = wording.base;
if (R16 !== 'privacy:2026-11-19.r16:852be77135ca3afa') throw Error('unexpected_base');
const r16 = catalog.documents[R16];
if (!r16 || sha(r16.contentText) !== r16.sha256 || r16.contentText !== JSON.stringify(r16.content)) throw Error('r16_integrity');
if (catalog.upcoming.privacy !== R16 || release.intendedSelection.privacy !== R16 || release.documentHashes.privacy !== r16.sha256) {
  throw Error('r16_not_selected_or_already_built');
}
const content = JSON.parse(r16.contentText);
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
if (catalog.documents[id]) throw Error('r17_exists');
if (contentText.includes('$rora_legal_r17$')) throw Error('dollar_quote_tag_in_text');

catalog.documents[id] = { kind: 'privacy', sha256: digest, contentText, content, version: wording.version, id, effectiveDate: wording.effectiveDate };
catalog.upcoming = { ...catalog.upcoming, privacy: id };
for (const notice of Object.values(catalog.interimNotices)) {
  const at = (notice.appliesTo || []).indexOf(R16);
  if (at >= 0) notice.appliesTo.splice(at + 1, 0, id);
}

// The two GIF notices: title, paragraphs, sha256 and a source note; nothing else.
for (const [key, paragraphs] of Object.entries(notices.notices)) {
  const notice = catalog.interimNotices[key];
  if (!notice || notice.acceptance !== 'none' || !Array.isArray(paragraphs) || !paragraphs.length) throw Error(`notice_${key}`);
  if (sha(notice.paragraphs.join('\n\n')) !== notice.sha256) throw Error(`notice_${key}_integrity`);
  if (notice.title === notices.title) throw Error(`notice_${key}_already_revised`);
  const keys = Object.keys(notice);
  notice.title = notices.title;
  notice.paragraphs = paragraphs;
  notice.sha256 = sha(paragraphs.join('\n\n'));
  notice.source = `${notice.source}${notices.sourceSuffix}`;
  if (JSON.stringify(Object.keys(notice)) !== JSON.stringify(keys)) throw Error(`notice_${key}_shape`);
}

const releaseBefore = JSON.stringify({ ...release, intendedSelection: { ...release.intendedSelection, privacy: null }, documentHashes: { ...release.documentHashes, privacy: null } });
release.intendedSelection.privacy = id;
release.documentHashes.privacy = digest;
const releaseAfter = JSON.stringify({ ...release, intendedSelection: { ...release.intendedSelection, privacy: null }, documentHashes: { ...release.documentHashes, privacy: null } });
if (releaseBefore !== releaseAfter) throw Error('release_would_change_beyond_the_privacy_selection');

fs.writeFileSync(catalogPath, write(catalog));
fs.writeFileSync(releasePath, write(release));
console.log(JSON.stringify({ id, sha256: digest, notices: Object.fromEntries(Object.keys(notices.notices).map((k) => [k, catalog.interimNotices[k].sha256])), builtAt: new Date().toISOString() }));
