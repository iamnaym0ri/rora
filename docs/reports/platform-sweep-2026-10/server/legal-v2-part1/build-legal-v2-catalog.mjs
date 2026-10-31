// Legal v2 (PLATFORM-SWEEP, owner grant Part 1 and Part 1b, 31 Oct 2026): add the v2 Terms and Privacy drafts to
// shared/legal/catalog.json as two new content-addressed documents, make them `upcoming`, and point
// release.json's selection, document hashes and effective date at them. Same conventions as
// backend-logic/scripts/prepareProtectedDataPolicy.mjs (contentText = JSON.stringify(content),
// id = kind:version:sha256[0:16], catalog written with 2-space JSON) and
// docs/reports/legal-completion-2026-09-06/build-legal-catalog.py (content = {title, sections}).
//
// Markdown → catalog text, exactly and only:
//   - a section is "## <title> {#<id>}"; the id is kept from the draft;
//   - every non-empty line inside a section is one paragraph (each draft paragraph is one line);
//   - a bullet line "- <text>" becomes its own paragraph "• <text>" (owner grant Part 1b);
//   - the bold markers "**" are removed; apart from the "• " list mark, no character is added, removed or changed
//     (straight quotes stay straight; no typographic substitution);
//   - the draft header (H1, the draft-status blockquote, the rule) is not document text.
// Nothing here activates, publishes or dates a notice for users; `current`, the existing documents,
// `interimNotices` and activationAllowed=false are asserted unchanged.
//
//   node build-legal-v2-catalog.mjs <repoRoot> <draft-privacy-v2.md> <draft-terms-v2.md> [--check-format]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const [root, privacyDraft, termsDraft, flag] = process.argv.slice(2);
const VERSION = '2026-10-31.r9';
const EFFECTIVE_DATE = '2026-12-02';
const TITLES = { privacy: 'Privacy Policy', terms: 'Terms of Service' };
const catalogFile = path.join(root, 'shared/legal/catalog.json');
const releaseFile = path.join(root, 'shared/legal/release.json');
const catalogText = fs.readFileSync(catalogFile, 'utf8');
const releaseText = fs.readFileSync(releaseFile, 'utf8');
const catalog = JSON.parse(catalogText);
const release = JSON.parse(releaseText);
const write = (value) => JSON.stringify(value, null, 2) + '\n';
// The serialisation this tool uses must reproduce both files byte for byte before any change.
if (write(catalog) !== catalogText || write(release) !== releaseText) throw Error('format_not_reproducible');
if (flag === '--check-format') { console.log('format reproducible'); process.exit(0); }

function parseDraft(file, kind) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  if (!lines[0].startsWith(`# ${TITLES[kind]} `)) throw Error(`unexpected_draft_title:${kind}`);
  const sections = [];
  const map = [];
  let current = null;
  lines.forEach((line, index) => {
    const heading = line.match(/^## (.+) \{#([A-Za-z0-9_-]+)\}$/);
    if (heading) { current = { id: heading[2], title: heading[1], paragraphs: [] }; sections.push(current); return; }
    if (line.startsWith('#') && index !== 0) throw Error(`unexpected_heading:${kind}:${index + 1}`);
    if (!current || line.trim() === '') return;
    let text = line.startsWith('- ') ? `• ${line.slice(2)}` : line;
    text = text.replaceAll('**', '');
    if (/^(>|\||#|---)/.test(text) || /[`*]|\]\(|^\s|\s$/.test(text)) throw Error(`unconverted_markup:${kind}:${index + 1}`);
    current.paragraphs.push(text);
    map.push({ line: index + 1, section: current.id, bullet: line.startsWith('- '), boldRemoved: line.includes('**') });
  });
  const ids = sections.map((s) => s.id);
  if (new Set(ids).size !== ids.length || sections.some((s) => !s.paragraphs.length)) throw Error(`bad_sections:${kind}`);
  return { content: { title: TITLES[kind], sections }, map };
}

const before = structuredClone(catalog);
const releaseBefore = structuredClone(release);
const built = {};
for (const [kind, file] of [['privacy', privacyDraft], ['terms', termsDraft]]) {
  const { content, map } = parseDraft(file, kind);
  const contentText = JSON.stringify(content);
  const sha256 = createHash('sha256').update(contentText).digest('hex');
  const id = `${kind}:${VERSION}:${sha256.slice(0, 16)}`;
  const doc = { kind, sha256, contentText, content, version: VERSION, id, effectiveDate: EFFECTIVE_DATE };
  if (catalog.documents[id] && !isDeepStrictEqual(catalog.documents[id], doc)) throw Error('immutable_identity_collision');
  if (JSON.stringify(JSON.parse(contentText)) !== JSON.stringify(content)) throw Error('content_roundtrip');
  catalog.documents[id] = doc;
  built[kind] = { id, sha256, sections: content.sections.length, paragraphs: map.length, bullets: map.filter((m) => m.bullet).length,
    boldRemoved: map.filter((m) => m.boldRemoved).length, sectionIds: content.sections.map((s) => s.id), draftSha256: createHash('sha256').update(fs.readFileSync(file)).digest('hex') };
}
catalog.upcoming = { terms: built.terms.id, privacy: built.privacy.id };
release.intendedSelection = { terms: built.terms.id, privacy: built.privacy.id };
release.documentHashes = { privacy: built.privacy.sha256, terms: built.terms.sha256 };
release.effectiveDate = EFFECTIVE_DATE;

// What the grant keeps unchanged.
if (!isDeepStrictEqual(catalog.current, before.current)) throw Error('current_changed');
for (const [id, doc] of Object.entries(before.documents)) if (!isDeepStrictEqual(catalog.documents[id], doc)) throw Error(`existing_document_changed:${id}`);
if (!isDeepStrictEqual(catalog.interimNotices, before.interimNotices)) throw Error('interim_notices_changed');
if (catalog.schemaVersion !== before.schemaVersion) throw Error('schema_changed');
if (release.activationAllowed !== false) throw Error('activation_allowed');
for (const key of ['requirements', 'featureProfile', 'sourceBindings', 'activationAllowed'])
  if (!isDeepStrictEqual(release[key], releaseBefore[key])) throw Error(`release_${key}_changed`);
if (Object.keys(catalog).join() !== Object.keys(before).join() || Object.keys(release).join() !== Object.keys(releaseBefore).join()) throw Error('key_order_changed');

fs.writeFileSync(catalogFile, write(catalog));
fs.writeFileSync(releaseFile, write(release));
console.log(JSON.stringify({ version: VERSION, effectiveDate: EFFECTIVE_DATE, built,
  upcoming: catalog.upcoming, previousUpcoming: before.upcoming, previousIntendedSelection: releaseBefore.intendedSelection }, null, 2));
