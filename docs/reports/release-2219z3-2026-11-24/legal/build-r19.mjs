// Release 2.2.19z.3 (owner, 24 Nov 2026, coordinator #2750: "Approve for the switch, no notice."): the 2 December texts
// as approved. Privacy Policy r19 = r18 and Terms r12 = r11, each with exactly the approved passages changed
// (r19-wording.json, r12-wording.json: Texas, Utah and Louisiana 18+ in the five paragraphs, and the unchecked-image
// sentence) and one changelog line appended; the same 2 December 2026 effective date, no notice, no acceptance (as
// r10-r18). The upcoming pair becomes r12 + r19. Every interim notice that covers r18 also covers r19, and every one that
// covers terms r11 also covers r12 (the older revisions stay listed: step L19 repoints the served notice row).
//   node docs/reports/release-2219z3-2026-11-24/legal/build-r19.mjs <repo root>
// release.json: ONLY intendedSelection and documentHashes change; the script refuses anything else.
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
const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
const write = (value) => JSON.stringify(value, null, 2) + '\n';
if (write(catalog) !== catalogText || write(release) !== releaseText) throw Error('formatting_would_change');

const BASES = { privacy: 'privacy:2026-11-22.r18:16df9baed99b52cd', terms: 'terms:2026-11-14.r11:b2559880b4ee2b0c' };
const built = {};
for (const kind of ['terms', 'privacy']) {
  const wording = JSON.parse(fs.readFileSync(path.join(here, kind === 'privacy' ? 'r19-wording.json' : 'r12-wording.json'), 'utf8'));
  const baseId = wording.base;
  if (baseId !== BASES[kind]) throw Error(`unexpected_base_${kind}`);
  const base = catalog.documents[baseId];
  if (!base || base.kind !== kind || sha(base.contentText) !== base.sha256 || base.contentText !== JSON.stringify(base.content)) throw Error(`base_integrity_${kind}`);
  if (catalog.upcoming[kind] !== baseId || release.intendedSelection[kind] !== baseId || release.documentHashes[kind] !== base.sha256) {
    throw Error(`base_not_selected_or_already_built_${kind}`);
  }
  if (wording.effectiveDate !== base.effectiveDate || wording.effectiveDate !== release.effectiveDate) throw Error(`date_${kind}`);
  const content = JSON.parse(base.contentText);
  for (const change of wording.changes) {
    const section = content.sections.find((s) => s.id === change.section);
    const paragraph = section?.paragraphs?.[change.index];
    if (typeof paragraph !== 'string' || paragraph.split(change.sentenceBefore).length !== 2) throw Error(`sentence_not_found_${change.section}_${change.index}`);
    section.paragraphs[change.index] = paragraph.replace(change.sentenceBefore, change.sentenceAfter);
  }
  const changes = content.sections.find((s) => s.id === 'changes');
  if (!changes) throw Error(`no_changes_section_${kind}`);
  changes.paragraphs.push(wording.changelog);
  const contentText = JSON.stringify(content);
  const digest = sha(contentText);
  const id = `${kind}:${wording.version}:${digest.slice(0, 16)}`;
  if (catalog.documents[id]) throw Error(`exists_${id}`);
  if (contentText.includes('$rora_legal_r19$')) throw Error('dollar_quote_tag_in_text');
  catalog.documents[id] = { kind, sha256: digest, contentText, content, version: wording.version, id, effectiveDate: wording.effectiveDate };
  catalog.upcoming = { ...catalog.upcoming, [kind]: id };
  for (const notice of Object.values(catalog.interimNotices)) {
    const at = (notice.appliesTo || []).indexOf(baseId);
    if (at >= 0) notice.appliesTo.splice(at + 1, 0, id);
  }
  built[kind] = { id, sha256: digest };
}

const neutral = (r) => JSON.stringify({ ...r, intendedSelection: null, documentHashes: null });
const releaseBefore = neutral(release);
release.intendedSelection = { terms: built.terms.id, privacy: built.privacy.id };
release.documentHashes = { privacy: built.privacy.sha256, terms: built.terms.sha256 };
if (neutral(release) !== releaseBefore) throw Error('release_would_change_beyond_the_selection');

fs.writeFileSync(catalogPath, write(catalog));
fs.writeFileSync(releasePath, write(release));
console.log(JSON.stringify({ ...built, builtAt: new Date().toISOString() }));
