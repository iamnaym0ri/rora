// Round 2.2.6 owner step L10 (after the API and web deploy of the release that carries r10): repoint the live notice
// record from the noticed r9 pair to its r10 correction (S-07; coordinator route: r10 = r9 plus only the deletion
// correction, keeps r9's notice and its 2 December 2026 effective date, does not restart the notice).
// Generates legal-r10-notice.sql and legal-r10-notice.rollback.sql from the catalog of the release source, the same
// pattern as release-2/legal-notice-record.gen.mjs (step L, applied 31 Oct 20:50:23Z).
//   node legal-r10-notice.gen.mjs <repo root>      -> writes both files next to this script, prints their sha256
// Before writing anything it proves, from the catalog itself, that r10 is r9 with exactly one paragraph per document
// changed plus one appended "changes" section (the same assertion as backend-logic/tests/legalR10Correction.test.mjs).
// The SQL, in one transaction under the rora-legal-schema-release advisory lock:
//   1. inserts the two r10 documents into the append-only legal_documents (drift-checked; ON CONFLICT DO NOTHING);
//   2. refuses unless the record is exactly the live step-L state (r9 pair, /legal/upcoming, 31 days,
//      published 2026-10-31 15:47:40Z, notified 15:49:18Z, effective 2026-12-02);
//   3. points the record at the r10 pair and changes NOTHING else (the events and the derived date stay; it does not
//      call record_legal_notice_v1, which refuses an already-recorded notice);
//   4. refuses (rolls back) unless the closing state is the r10 pair with the same events, interval and date.
// The rollback points the record back at r9 with the same events; the r10 rows stay (immutable table).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] || '.');
const here = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'shared/legal/catalog.json'), 'utf8'));
const release = JSON.parse(fs.readFileSync(path.join(root, 'shared/legal/release.json'), 'utf8'));
const R9 = { terms: 'terms:2026-10-31.r9:55c1b023719c72cc', privacy: 'privacy:2026-10-31.r9:9540fa379d3d13ba' };
const R9_SHA = { terms: '55c1b023719c72cc48b66c4f732b8864122568460f85055a71325142a0ad8ab5', privacy: '9540fa379d3d13ba430544e5d46c7b8a8b9435596ae044f4b81399cf160b7991' };
const R10 = { terms: 'terms:2026-11-07.r10:061447ce159b0e4f', privacy: 'privacy:2026-11-07.r10:d9d31006a4682a3d' };
const CORRECTED = { terms: ['t16', 2], privacy: ['p10', 5] };
const PUBLISHED = '2026-10-31T15:47:40Z', NOTIFIED = '2026-10-31T15:49:18Z', EFFECTIVE = '2026-12-02', INTERVAL = 31;
const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
for (const kind of ['terms', 'privacy']) {
  const old = catalog.documents[R9[kind]], doc = catalog.documents[R10[kind]];
  if (!old || sha(old.contentText) !== R9_SHA[kind] || old.sha256 !== R9_SHA[kind]) throw Error(`r9_${kind}_bytes_changed`);
  if (!doc || doc.kind !== kind || sha(doc.contentText) !== doc.sha256 || doc.effectiveDate !== EFFECTIVE) throw Error(`catalog_${kind}_integrity_failed`);
  if (release.intendedSelection[kind] !== R10[kind] || release.documentHashes[kind] !== doc.sha256) throw Error(`release_${kind}_selection_mismatch`);
  const a = JSON.parse(old.contentText), b = JSON.parse(doc.contentText);
  if (a.title !== b.title || b.sections.length !== a.sections.length + 1 || b.sections.at(-1).id !== 'changes') throw Error(`r10_${kind}_shape`);
  let changed = 0;
  a.sections.forEach((s, i) => {
    const t = b.sections[i];
    if (JSON.stringify(Object.keys(s)) !== JSON.stringify(Object.keys(t)) || s.id !== t.id || s.title !== t.title || s.paragraphs.length !== t.paragraphs.length) throw Error(`r10_${kind}_section_${s.id}`);
    s.paragraphs.forEach((p, j) => { if (p !== t.paragraphs[j]) { if (s.id !== CORRECTED[kind][0] || j !== CORRECTED[kind][1]) throw Error(`r10_${kind}_unexpected_change_${s.id}_${j}`); changed += 1; } });
  });
  if (changed !== 1) throw Error(`r10_${kind}_changed_${changed}`);
}
if (release.effectiveDate !== EFFECTIVE || release.activationAllowed !== false) throw Error('release_date_or_activation_mismatch');
const TAG = '$rora_legal_r10$';
for (const id of Object.values(R10)) if (catalog.documents[id].contentText.includes(TAG)) throw Error('dollar_quote_tag_in_text');
const q = (value) => "'" + String(value).replaceAll("'", "''") + "'";
const docSql = (id) => {
  const d = catalog.documents[id];
  return `DO ${TAG} BEGIN IF EXISTS(SELECT 1 FROM public.legal_documents WHERE id=${q(d.id)} AND (kind<>${q(d.kind)} OR version<>${q(d.version)} OR sha256<>${q(d.sha256)} OR content_text<>${q(d.contentText)})) THEN RAISE EXCEPTION 'immutable_policy_drift'; END IF; END ${TAG};\n`
    + `INSERT INTO public.legal_documents(id,kind,version,sha256,content_text) VALUES(${[d.id, d.kind, d.version, d.sha256, d.contentText].map(q).join(',')}) ON CONFLICT DO NOTHING;\n`;
};
const state = (pair, code) => ` IF NOT FOUND OR rec.terms_id IS DISTINCT FROM ${q(pair.terms)} OR rec.privacy_id IS DISTINCT FROM ${q(pair.privacy)} OR rec.notice_path IS DISTINCT FROM '/legal/upcoming'\n`
  + `  OR rec.notice_interval_days IS DISTINCT FROM ${INTERVAL} OR rec.published_at IS DISTINCT FROM ${q(PUBLISHED)}::timestamptz OR rec.notified_at IS DISTINCT FROM ${q(NOTIFIED)}::timestamptz\n`
  + `  OR rec.effective_date IS DISTINCT FROM DATE ${q(EFFECTIVE)} THEN RAISE EXCEPTION '${code}'; END IF;\n`;
const check = (pair, code, lock) => `DO ${TAG} DECLARE rec public.legal_upcoming_notice; BEGIN\n`
  + ` SELECT * INTO rec FROM public.legal_upcoming_notice WHERE singleton${lock ? ' FOR UPDATE' : ''};\n` + state(pair, code) + ` END ${TAG};\n`;
const repoint = (pair) => `UPDATE public.legal_upcoming_notice SET terms_id=${q(pair.terms)},privacy_id=${q(pair.privacy)},updated_at=clock_timestamp() WHERE singleton;\n`;
const head = `BEGIN;\nSET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='15s';\nSELECT pg_advisory_xact_lock(hashtextextended('rora-legal-schema-release',0));\n`;
const forward = `-- Round 2.2.6 owner step L10: repoint the notice record to the r10 correction (generated by legal-r10-notice.gen.mjs; do not edit by hand).\n`
  + head + docSql(R10.terms) + docSql(R10.privacy)
  + check(R9, 'notice_record_drift', true) + repoint(R10) + check(R10, 'notice_record_unexpected', false)
  + `SELECT terms_id,privacy_id,notice_interval_days,published_at,notified_at,effective_date FROM public.legal_upcoming_notice WHERE singleton;\n`
  + `COMMIT;\n`;
const rollback = `-- Round 2.2.6 owner step L10 rollback: point the notice record back at the noticed r9 pair (generated; do not edit by hand).\n`
  + `-- The events and the 2026-12-02 date stay. The two r10 rows in legal_documents stay: that table is append-only by trigger.\n`
  + head + check(R10, 'notice_record_not_r10', true) + repoint(R9) + check(R9, 'notice_record_unexpected', false)
  + `COMMIT;\n`;
for (const [name, text] of [['legal-r10-notice.sql', forward], ['legal-r10-notice.rollback.sql', rollback]]) {
  fs.writeFileSync(path.join(here, name), text);
  console.log(sha(text), name, text.length);
}
