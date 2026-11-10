// Release 2.2.13 (board #2366 C; owner-approved 10 Nov): Privacy Policy r11 = the noticed r10 privacy text plus ONE
// factual correction (the paragraph "What a report to NCMEC contains." replaced with the owner's exact text) and ONE
// appended changelog line. A correction like r10: same 2 December 2026 effective date, no new notice clock. Terms stay r10.
//   node docs/reports/platform-sweep-2026-10/server/release-2-2-13/legal-r11-build.mjs <repo root>
// Writes shared/legal/catalog.json (adds the r11 document, points upcoming.privacy at it, lists r11 on the three privacy
// notices that already cover r9 and r10) and shared/legal/release.json (privacy selection and hash; the owner's review of
// the full r11 text becomes a grant step). Refuses unless r10 is byte-identical to what was noticed and r11 is
// exactly r10 plus the one paragraph and the one changelog line. Idempotent: a re-run on its own output changes nothing.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(process.argv[2] || '.');
const CATALOG = path.join(root, 'shared/legal/catalog.json');
const RELEASE = path.join(root, 'shared/legal/release.json');
const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
const catalog = JSON.parse(fs.readFileSync(CATALOG, 'utf8'));
const release = JSON.parse(fs.readFileSync(RELEASE, 'utf8'));

const R10 = { id: 'privacy:2026-11-07.r10:d9d31006a4682a3d', sha256: 'd9d31006a4682a3df91cfb4901c726cbd1bb7f00582099f0becc8829cfe4b222' };
const R10_TERMS = 'terms:2026-11-07.r10:061447ce159b0e4f';
const VERSION = '2026-11-10.r11';
const SECTION = 'p16', INDEX = 7;
const OLD_START = 'What a report to NCMEC contains. The operator files each report to the CyberTipline.';
// Owner-approved text, board #2366 C (10 Nov), verbatim.
const NEW_PARAGRAPH = "What a report to NCMEC contains. A match with known child sexual abuse material is reported automatically through NCMEC's CyberTipline reporting service; any other report is filed by the operator. An automatic report contains the uploader's account ID and username, the IP address and time of the upload, the file's original name, and the matched file itself, which is sent only to NCMEC and is not viewed by anyone at Rora. A report the operator files can also include the display name, email and age band (never your full birthday); how and when the account was created and when it last signed in; where the file was shared (a post, direct message, profile or community); and the file's fingerprints and the type of match. A report the operator files does not include the file.";
const CHANGELOG = '10 November 2026: one correction to the version of 7 November 2026, with the same 2 December 2026 effective date. A match with known child sexual abuse material is now reported to NCMEC automatically, and an automatic report includes the matched file, which is sent only to NCMEC and is not viewed by anyone at Rora (see "Child safety: preservation and reports to NCMEC"); the earlier text said the operator files each report and that the file is not sent with it. The correction makes the description match how Rora works. Nothing else changed.';
const NOTICES = ['backups-interim', 'provider-gifs-privacy', 'cloudflare-edge-check'];

const r10 = catalog.documents[R10.id];
if (!r10 || r10.sha256 !== R10.sha256 || sha(r10.contentText) !== R10.sha256) throw Error('r10_bytes_changed');
const content = JSON.parse(r10.contentText);
const section = content.sections.find((s) => s.id === SECTION);
if (!section || !section.paragraphs[INDEX].startsWith(OLD_START)) throw Error('r10_paragraph_not_found');
const changes = content.sections.at(-1);
if (changes.id !== 'changes' || changes.paragraphs.length !== 1) throw Error('r10_changes_shape');
section.paragraphs[INDEX] = NEW_PARAGRAPH;
changes.paragraphs.push(CHANGELOG);
const contentText = JSON.stringify(content);
const digest = sha(contentText);
const id = `privacy:${VERSION}:${digest.slice(0, 16)}`;
const existing = Object.entries(catalog.documents).find(([, d]) => d.kind === 'privacy' && d.version === VERSION);
if (existing && existing[0] !== id) throw Error(`r11_already_present_with_other_bytes ${existing[0]}`);
catalog.documents[id] = { kind: 'privacy', sha256: digest, contentText, content, version: VERSION, id, effectiveDate: r10.effectiveDate };
if (catalog.upcoming.terms !== R10_TERMS || ![R10.id, id].includes(catalog.upcoming.privacy)) throw Error('catalog_upcoming_unexpected');
catalog.upcoming = { terms: R10_TERMS, privacy: id };
for (const key of NOTICES) {
  const n = catalog.interimNotices[key];
  if (!n || !n.appliesTo.includes(R10.id)) throw Error(`notice_${key}_does_not_cover_r10`);
  if (!n.appliesTo.includes(id)) n.appliesTo.splice(n.appliesTo.indexOf(R10.id) + 1, 0, id);
}
if (release.intendedSelection.terms !== R10_TERMS || ![R10.id, id].includes(release.intendedSelection.privacy)) throw Error('release_selection_unexpected');
if (release.activationAllowed !== false || release.effectiveDate !== '2026-12-02') throw Error('release_date_or_activation_unexpected');
release.intendedSelection.privacy = id;
release.documentHashes.privacy = digest;
// The owner approved the replacement paragraph; the full r11 text (with its changelog line) is confirmed separately.
// Only a NEW r11 resets the flag: a re-run after the owner's confirmation (10 Nov) leaves it as recorded.
if (!existing) release.requirements.reviewedFinalDocuments = false;
fs.writeFileSync(CATALOG, JSON.stringify(catalog, null, 2) + '\n');
fs.writeFileSync(RELEASE, JSON.stringify(release, null, 2) + '\n');
console.log(JSON.stringify({ id, sha256: digest, bytes: Buffer.byteLength(contentText), effectiveDate: r10.effectiveDate, notices: NOTICES }));
