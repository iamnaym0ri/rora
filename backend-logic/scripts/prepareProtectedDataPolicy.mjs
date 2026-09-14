// Register the r8 Privacy candidate: r7 plus three paragraphs describing what
// this programme actually does — operational growth counts, same-server
// encrypted recovery copies, and server-side encryption of certain stored
// data with its limits — in plain terms and without absolute claims.
// Mirrors prepareRiskPolicy.mjs: the document is added to the catalog under
// its own immutable identity; `current`, `upcoming`, the release selection and
// every approval flag are untouched. Approval is the owner's; this only stages
// the exact text.
//
// Revision history of the candidate (never approved, selected or published):
//   privacy:2026-09-13.r8:ce00cce6fef49cc2  first draft; described recovery copies
//                                            without saying where they are stored and
//                                            predated message encryption — superseded
//   privacy:2026-09-13.r8:e8a45b494378e627  second draft; called verification codes and
//                                            invitation links "encrypted" (they are kept
//                                            only as keyed or one-way hashes) and listed
//                                            session records as already encrypted — superseded
//   (this script's output)                   same-server backups, message text, decryption
//                                            by Rora's systems, hashes named as such, the
//                                            rollout qualifier on every item, coverage limits
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const catalogUrl = new URL('../../shared/legal/catalog.json', import.meta.url);
const catalog = JSON.parse(fs.readFileSync(catalogUrl));
const BASE_ID = 'privacy:2026-09-12.r7:8724ced99a5003a0';
const SUPERSEDED = {
  'privacy:2026-09-13.r8:ce00cce6fef49cc2': 'the first r8 text: it did not say where recovery copies are stored, and it predated message encryption',
  'privacy:2026-09-13.r8:e8a45b494378e627': 'the second r8 text: it called verification codes and invitation links encrypted, although they are kept only as keyed or one-way hashes, and it described session records as already encrypted before the rollout',
};
const base = catalog.documents[BASE_ID];
if (!base || createHash('sha256').update(base.contentText).digest('hex') !== base.sha256) throw Error('base_candidate_drift');
const inEffect = catalog.documents[catalog.current.privacy];
const content = structuredClone(base.content);

export const additions = {
  p3: 'Rora keeps operational counts of accounts: how many exist, how many were registered or deleted on each day, and an estimate of how many were recently in use, derived from sign-in sessions that are still retained. The daily counts contain dates and numbers, not birthdays, email addresses or session identifiers. They are used to operate and plan the service and are not used to profile you. Platform staff who are already permitted to look up accounts can also see the newest accounts by handle. This is separate from the paused audience measurement described above.',
  p10: 'Encrypted recovery copies of the database, stored files and service configuration are made daily and are currently kept for seven days. They are stored on the same server that runs the service, so they help recover from mistakes and software or data failures but would not survive the loss of that server together with its storage. Each copy is encrypted to a recovery key that is not kept on that server. A restored copy is checked against current deletion and restriction records before it is used, so information you removed is not brought back into service, but the copy itself remains until it expires. Information removed from, or newly encrypted in, the live service can therefore remain in recovery copies for up to that period. The daily account counts described above are aggregate numbers and are kept while they are needed to operate the service.',
  p12: 'Some stored information is additionally protected with keys that Rora’s servers hold separately from the database. As this protection is rolled out, sign-in session records, account email addresses, birthdays and the text of private messages and conversation previews are stored encrypted, and verification codes and invitation links are stored only in a form that cannot be turned back into the code or link, so a copy of the database alone reveals less. This is not end-to-end encryption: Rora’s systems decrypt the encrypted information when it is needed to provide the service, for example to show you your messages, to send you a sign-in code, or for authorized staff to review a report. It does not cover everything Rora stores: posts and comments shown to their audience, usernames and profile details, attached files, and information about who communicated with whom and when are protected by access controls rather than by this additional protection. It does not replace the access limits, retention limits and audience choices described elsewhere in this notice.',
};
for (const section of content.sections) if (additions[section.id]) section.paragraphs.push(additions[section.id]);

const contentText = JSON.stringify(content);
const sha256 = createHash('sha256').update(contentText).digest('hex');
const version = '2026-09-13.r8';
const id = `privacy:${version}:${sha256.slice(0, 16)}`;
const doc = { ...base, id, version, sha256, contentText, content, effectiveDate: null };
const existing = catalog.documents[id];
if (existing && existing.contentText !== contentText) throw Error('immutable_identity_collision');

// A superseded draft is removed only while nothing refers to it: never the
// served, upcoming or release-selected document.
const release = JSON.parse(fs.readFileSync(new URL('../../shared/legal/release.json', import.meta.url)));
const referenced = new Set([catalog.current.privacy, catalog.upcoming?.privacy, release.intendedSelection?.privacy].filter(Boolean));
const removed = [];
for (const old of Object.keys(SUPERSEDED)) {
  if (old === id || !catalog.documents[old]) continue;
  if (referenced.has(old)) throw Error(`superseded_candidate_in_use:${old}`);
  delete catalog.documents[old];
  removed.push(old);
}
catalog.documents[id] = doc;
fs.writeFileSync(catalogUrl, JSON.stringify(catalog, null, 2) + '\n');

// ─── Review files ────────────────────────────────────────────────────────────
const report = new URL('../../docs/reports/protected-data-2026-09-13/', import.meta.url);
const titles = Object.fromEntries(content.sections.map((s) => [s.id, s.title]));

function fullText(document) {
  const lines = [`# ${document.content.title}`, '', `Document: ${document.id}`, `SHA256: ${document.sha256}`, 'Status: proposed candidate — not approved, not selected, no effective date.', ''];
  for (const section of document.content.sections) {
    lines.push(`## ${section.title} {#${section.id}}`, '');
    for (const paragraph of section.paragraphs) lines.push(paragraph, '');
  }
  return lines.join('\n');
}
fs.writeFileSync(new URL('privacy-r8-proposed.md', report), fullText(doc));

function paragraphDiff(from, to) {
  const out = [];
  for (const section of to.content.sections) {
    const before = from.content.sections.find((s) => s.id === section.id)?.paragraphs || [];
    const added = section.paragraphs.filter((p) => !before.includes(p));
    const dropped = before.filter((p) => !section.paragraphs.includes(p));
    if (!added.length && !dropped.length) continue;
    out.push(`### ${section.title} (#${section.id})`, '');
    for (const p of dropped) out.push(`- ${p}`, '');
    for (const p of added) out.push(`+ ${p}`, '');
  }
  for (const section of from.content.sections) {
    if (!to.content.sections.some((s) => s.id === section.id)) out.push(`### Removed section: ${section.title} (#${section.id})`, '');
  }
  return out.length ? out.join('\n') : '_No paragraph differences._\n';
}

fs.writeFileSync(new URL('policy-redline.md', report), `# Proposed Privacy r8 — exact changes for review

**Proposed document:** \`${id}\` (SHA256 \`${sha256}\`)
**Stated baseline:** \`${BASE_ID}\` (the r7 candidate, itself unapproved). r8 contains every r7 paragraph unchanged and adds the three paragraphs below.
**Document in effect today:** \`${catalog.current.privacy}\` — section B shows every paragraph-level difference from it.
**Superseded drafts** (never approved, selected or published; removed from the catalog while nothing referred to them):
${Object.entries(SUPERSEDED).map(([sid, why]) => `- \`${sid}\` — ${why}.`).join('\n')}

Status: preparation for review only. Nothing here approves, publishes, selects or schedules a document; \`current\`, \`upcoming\`, the release selection and the Terms (T19) are unchanged, and no notice was sent.

## A. Against the stated baseline (r7)

### ${titles.p3} (#p3) — appended as the final paragraph

+ ${additions.p3}

### ${titles.p10} (#p10) — appended as the final paragraph

+ ${additions.p10}

### ${titles.p12} (#p12) — appended as the final paragraph

+ ${additions.p12}

## B. Against the document in effect (${catalog.current.privacy})

Lines starting with \`-\` are in the document in effect and not in r8; lines starting with \`+\` are in r8 and not in the document in effect. Differences that come from r5–r7 are included, because none of those candidates is in effect either.

${paragraphDiff(inEffect, doc)}
## What the wording deliberately does not say

It does not say "all information is encrypted", "only you can read your messages", "backups are stored off-site", or "deleting your account immediately removes every copy". None of those is true of the delivered system. It also does not call verification codes or invitation links encrypted: they are kept only as keyed or one-way hashes.
`);

fs.writeFileSync(new URL('policy-selection.json', report), JSON.stringify({
  baseCandidatePrivacy: BASE_ID, proposedPrivacy: id, proposedPrivacySha256: sha256,
  supersededCandidates: Object.keys(SUPERSEDED), removedFromCatalog: removed,
  terms: 'terms:2026-09-08.r5:d8976c930f732319', effectiveDate: null, publicationApproved: false, selected: false,
  currentUnchanged: catalog.current, upcomingUnchanged: catalog.upcoming, releaseSelectionUnchanged: release.intendedSelection,
}, null, 2) + '\n');
process.stdout.write(JSON.stringify({ id, sha256, removed, currentUnchanged: catalog.current, upcomingUnchanged: catalog.upcoming }) + '\n');
