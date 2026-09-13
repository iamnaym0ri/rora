// Register the r8 Privacy candidate: r7 plus three paragraphs describing what
// this programme actually does — operational growth counts, encrypted recovery
// points, and server-side protection of certain stored data — in plain terms
// and without absolute claims. Mirrors prepareRiskPolicy.mjs: the document is
// added to the catalog under its own immutable identity; `current`,
// `upcoming`, the release selection and every approval flag are untouched.
// Approval is the owner's; this only stages the exact text.
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const catalogUrl = new URL('../../shared/legal/catalog.json', import.meta.url);
const catalog = JSON.parse(fs.readFileSync(catalogUrl));
const base = catalog.documents['privacy:2026-09-12.r7:8724ced99a5003a0'];
if (!base || createHash('sha256').update(base.contentText).digest('hex') !== base.sha256) throw Error('base_candidate_drift');
const content = structuredClone(base.content);

const additions = {
  p3: 'Rora keeps operational counts of accounts: how many exist, how many were registered or deleted on each day, and an estimate of how many were recently in use derived from retained sign-in sessions. These counts are used to operate the service and are not used to profile you. Platform staff who may already look up accounts can also see the newest accounts by handle. This is separate from the paused audience measurement described above and does not use birthdays.',
  p10: 'Encrypted recovery copies of the database, stored files and service configuration are taken on a schedule and kept for a limited number of days so the service can be restored after a failure. Each copy is encrypted to a key that is not stored with it. A restored copy is checked against current deletion and restriction records before it is used, so information you removed is not brought back into service; the copy itself remains until it expires. Recovery copies are a retained copy in the sense of this section.',
  p12: 'Some stored information is additionally protected on the server, including sign-in session records, verification codes, invitation links and, as this protection is rolled out, account email addresses and birthdays. This protection reduces what a copy of the database alone would reveal. It is not end-to-end encryption: Rora’s own systems can read this information to operate the service, and it does not replace the access limits, retention limits and audience choices described elsewhere in this notice.',
};
for (const section of content.sections) if (additions[section.id]) section.paragraphs.push(additions[section.id]);

const contentText = JSON.stringify(content);
const sha256 = createHash('sha256').update(contentText).digest('hex');
const version = '2026-09-13.r8';
const id = `privacy:${version}:${sha256.slice(0, 16)}`;
const doc = { ...base, id, version, sha256, contentText, content, effectiveDate: null };
const existing = catalog.documents[id];
if (existing && existing.contentText !== contentText) throw Error('immutable_identity_collision');
catalog.documents[id] = doc;
fs.writeFileSync(catalogUrl, JSON.stringify(catalog, null, 2) + '\n');

const report = new URL('../../docs/reports/protected-data-2026-09-13/', import.meta.url);
fs.writeFileSync(new URL('policy-redline.md', report), `# Exact proposed Privacy additions (r8)

Base: ${base.id} (the r7 candidate, itself unapproved; r8 contains r7's four paragraphs unchanged). Proposed immutable document: ${id} (SHA256 ${sha256}). All existing paragraphs and all Terms clauses remain byte-for-byte unchanged. No historical accepted body, selection, approval flag, publication timestamp or assent is changed by registering this candidate.

If r7 is approved on its own, these three paragraphs need their own approval as a later revision; if r8 is approved, it covers both. Neither is in effect until the owner completes the notice and selection steps in release-checks §6 of the risk remediation report.

## Information observed or derived during use (p3)

Append after the existing final paragraph:

+ ${additions.p3}

## Retention, deletion and remaining copies (p10)

Append after the existing final paragraph:

+ ${additions.p10}

## International processing and security (p12)

Append after the existing final paragraph:

+ ${additions.p12}

These paragraphs describe verified coverage and limitations. They do not say "all information is encrypted", "only you can read your messages" or "deleting your account immediately removes every copy", because none of those is true of the delivered system.
`);
fs.writeFileSync(new URL('policy-selection.json', report), JSON.stringify({ previousCandidatePrivacy: base.id, proposedPrivacy: id, proposedPrivacySha256: sha256, terms: 'terms:2026-09-08.r5:d8976c930f732319', effectiveDate: null, publicationApproved: false, currentUnchanged: catalog.current, upcomingUnchanged: catalog.upcoming }, null, 2) + '\n');
process.stdout.write(JSON.stringify({ id, sha256, currentUnchanged: catalog.current, upcomingUnchanged: catalog.upcoming }) + '\n');
