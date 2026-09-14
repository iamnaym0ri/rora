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
//   privacy:2026-09-13.r8:6514b3ab595a06aa  third draft; said recovery copies are kept for
//                                            seven days (the job kept the seven newest copies
//                                            by count, and every copy while backups failed) and
//                                            qualified coverage with "as this protection is
//                                            rolled out" — superseded
//   (this script's output)                   the retention rule the job enforces with its failure
//                                            exception, review and pruning; the completed
//                                            rollout's coverage, which depends on HANDOFF steps
//                                            6–10 succeeding before activation
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const catalogUrl = new URL('../../shared/legal/catalog.json', import.meta.url);
const catalog = JSON.parse(fs.readFileSync(catalogUrl));
const BASE_ID = 'privacy:2026-09-12.r7:8724ced99a5003a0';
const SUPERSEDED = {
  'privacy:2026-09-13.r8:ce00cce6fef49cc2': 'the first r8 text: it did not say where recovery copies are stored, and it predated message encryption',
  'privacy:2026-09-13.r8:e8a45b494378e627': 'the second r8 text: it called verification codes and invitation links encrypted, although they are kept only as keyed or one-way hashes, and it described session records as already encrypted before the rollout',
  'privacy:2026-09-13.r8:6514b3ab595a06aa': 'the third r8 text: it said recovery copies are kept for seven days, while the job kept the seven newest copies by count, kept every copy while backups failed and kept older copies after skipped days; it qualified encryption coverage with “as this protection is rolled out” instead of describing the completed rollout; and “to send you a sign-in code” could be read as decrypting a code rather than the address it is sent to',
};
// The #p10 and #p12 paragraphs of the third draft, for the exact redline against it.
const PREVIOUS_ID = 'privacy:2026-09-13.r8:6514b3ab595a06aa';
const PREVIOUS = {
  p10: 'Encrypted recovery copies of the database, stored files and service configuration are made daily and are currently kept for seven days. They are stored on the same server that runs the service, so they help recover from mistakes and software or data failures but would not survive the loss of that server together with its storage. Each copy is encrypted to a recovery key that is not kept on that server. A restored copy is checked against current deletion and restriction records before it is used, so information you removed is not brought back into service, but the copy itself remains until it expires. Information removed from, or newly encrypted in, the live service can therefore remain in recovery copies for up to that period. The daily account counts described above are aggregate numbers and are kept while they are needed to operate the service.',
  p12: 'Some stored information is additionally protected with keys that Rora’s servers hold separately from the database. As this protection is rolled out, sign-in session records, account email addresses, birthdays and the text of private messages and conversation previews are stored encrypted, and verification codes and invitation links are stored only in a form that cannot be turned back into the code or link, so a copy of the database alone reveals less. This is not end-to-end encryption: Rora’s systems decrypt the encrypted information when it is needed to provide the service, for example to show you your messages, to send you a sign-in code, or for authorized staff to review a report. It does not cover everything Rora stores: posts and comments shown to their audience, usernames and profile details, attached files, and information about who communicated with whom and when are protected by access controls rather than by this additional protection. It does not replace the access limits, retention limits and audience choices described elsewhere in this notice.',
};
if (catalog.documents[PREVIOUS_ID]) {
  const paragraphs = catalog.documents[PREVIOUS_ID].content.sections.flatMap((section) => section.paragraphs);
  for (const text of Object.values(PREVIOUS)) if (!paragraphs.includes(text)) throw Error('previous_draft_text_drift');
}
const base = catalog.documents[BASE_ID];
if (!base || createHash('sha256').update(base.contentText).digest('hex') !== base.sha256) throw Error('base_candidate_drift');
const inEffect = catalog.documents[catalog.current.privacy];
const content = structuredClone(base.content);

export const additions = {
  p3: 'Rora keeps operational counts of accounts: how many exist, how many were registered or deleted on each day, and an estimate of how many were recently in use, derived from sign-in sessions that are still retained. The daily counts contain dates and numbers, not birthdays, email addresses or session identifiers. They are used to operate and plan the service and are not used to profile you. Platform staff who are already permitted to look up accounts can also see the newest accounts by handle. This is separate from the paused audience measurement described above.',
  p10: 'Encrypted recovery copies of the database, stored files and service configuration are made daily. We keep at most one copy for each of the last seven days: each backup run removes copies from before that period, so a copy is normally removed about seven days after it was made. They are stored on the same server that runs the service, so they help recover from mistakes and software or data failures but would not survive the loss of that server together with its storage. Each copy is encrypted to a recovery key that is not kept on that server. If backups fail, older copies are still removed on that schedule, but the most recent successful copy is kept even when it is more than seven days old, so that the service can still be restored; each failure is flagged for review, and a copy kept this way is removed by the next successful backup. A restored copy is checked against current deletion and restriction records before it is used, so information you removed is not brought back into service, but the copy itself remains until it is removed as described here. Information removed from, or newly encrypted in, the live service can therefore remain in recovery copies for about seven days, or longer while backups are failing. This schedule covers only these recovery copies; other backup and migration copies are handled as described under “Backups and provider copies” above. The daily account counts described above are aggregate numbers and are kept while they are needed to operate the service.',
  p12: 'Some stored information is additionally protected with keys that Rora’s servers hold separately from the database. Sign-in session records, account email addresses, birthdays and the text of private messages and conversation previews are stored encrypted. Verification codes and invitation links are stored only as hashed values, which are used to check a code or link when it is presented; a hashed value is not decrypted. A copy of the database alone therefore reveals less. This is not end-to-end encryption: Rora’s systems decrypt the encrypted information when it is needed to provide the service, for example to show you your messages, to send a verification code to your email address, or for authorized staff to review a report. It does not cover everything Rora stores: posts and comments shown to their audience, usernames and profile details, attached files, and information about who communicated with whom and when are protected by access controls rather than by this additional protection. Encryption does not decide who may see information, and it does not replace the access limits, retention limits and audience choices described elsewhere in this notice.',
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
const retentionScriptSha256 = createHash('sha256').update(fs.readFileSync(new URL('../../infra/vps/recovery-backup.py', import.meta.url))).digest('hex');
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

// Word-level redline: [-removed-] {+added+}, longest common subsequence over words.
function wordDiff(before, after) {
  const a = before.split(' '), b = after.split(' ');
  const lcs = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) for (let j = b.length - 1; j >= 0; j -= 1) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  const out = []; let i = 0, j = 0; let del = [], add = [];
  const flush = () => { if (del.length) out.push(`[-${del.join(' ')}-]`); if (add.length) out.push(`{+${add.join(' ')}+}`); del = []; add = []; };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { flush(); out.push(a[i]); i += 1; j += 1; }
    else if (j < b.length && (i === a.length || lcs[i][j + 1] >= lcs[i + 1][j])) { add.push(b[j]); j += 1; }
    else { del.push(a[i]); i += 1; }
  }
  flush();
  return out.join(' ');
}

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

Status: preparation for review only. Nothing here approves, publishes, selects or schedules a document; \`current\`, \`upcoming\`, the release selection and the Terms (T19) are unchanged, and no notice was sent. The candidate awaits owner wording approval and the applicable publication and notice process.

**Activation dependency (#p12).** The #p12 paragraph describes the completed rollout. It may become active only after HANDOFF.md steps 6–10 have succeeded: the sealed-phase SQL applied through the ledger (6), sealed modes set and verified serving (7–8), readable copies retired (9), and post-verify passing with nothing readable left (10). If a notice is to be shown before then, #p12 must instead describe the partial coverage actually in place.

**Implementation binding (#p10).** The #p10 paragraph describes the retention rule of \`infra/vps/recovery-backup.py\` (SHA256 \`${retentionScriptSha256}\`), installed on the data server on 14 Sept 2026. A change to \`keepDaily\` or to that rule needs new wording.

## 0. Against the previous draft (\`${PREVIOUS_ID}\`)

Only #p10 and #p12 changed. Each paragraph is shown whole, then as a word-level redline (\`[-removed-]\`, \`{+added+}\`).

### ${titles.p10} (#p10)

- ${PREVIOUS.p10}

+ ${additions.p10}

${wordDiff(PREVIOUS.p10, additions.p10)}

### ${titles.p12} (#p12)

- ${PREVIOUS.p12}

+ ${additions.p12}

${wordDiff(PREVIOUS.p12, additions.p12)}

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

It does not promise that no recovery copy is ever older than seven days: the most recent successful copy is kept past that while backups fail, and copies leave when a backup run removes them. It does not say that removing recovery copies erases other backup, migration or provider copies; those follow “Backups and provider copies” until their own disposition.
`);

fs.writeFileSync(new URL('policy-selection.json', report), JSON.stringify({
  baseCandidatePrivacy: BASE_ID, proposedPrivacy: id, proposedPrivacySha256: sha256,
  previousDraft: PREVIOUS_ID, changedFromPreviousDraft: Object.keys(PREVIOUS),
  supersededCandidates: Object.keys(SUPERSEDED), removedFromCatalog: removed,
  awaiting: 'owner wording approval and the applicable publication and notice process',
  activationDependencies: {
    p12: 'Describes the completed rollout. It may become active only after HANDOFF.md steps 6–10 succeed: sealed-phase SQL applied through the ledger (6), sealed modes set and verified serving (7–8), readable copies retired (9), post-verify passing with nothing readable left (10). A notice shown before then must describe the partial coverage actually in place.',
    p10: { describes: 'infra/vps/recovery-backup.py retention: the newest point of each of the last keepDaily (7) UTC days, removed on every run; the most recent successful point kept past that while backups fail, flagged for review, and removed by the next successful run', sha256: retentionScriptSha256, installedOnDataServer: '2026-09-14' },
  },
  terms: 'terms:2026-09-08.r5:d8976c930f732319', effectiveDate: null, publicationApproved: false, selected: false,
  currentUnchanged: catalog.current, upcomingUnchanged: catalog.upcoming, releaseSelectionUnchanged: release.intendedSelection,
}, null, 2) + '\n');
process.stdout.write(JSON.stringify({ id, sha256, removed, currentUnchanged: catalog.current, upcomingUnchanged: catalog.upcoming }) + '\n');
