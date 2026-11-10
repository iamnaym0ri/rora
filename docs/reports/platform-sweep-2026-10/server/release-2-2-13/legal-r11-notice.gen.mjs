// Release 2.2.13 owner step L11 (after the API and web deploy of the release that carries r11): repoint the live notice
// record's privacy document from r10 to its r11 correction (board #2366 C: r11 = r10 plus only the NCMEC-report
// correction and a changelog line; keeps the notice's events and its 2 December 2026 effective date, does not restart
// the notice). The terms stay r10. The same pattern as release-2-2-6/legal-r10-notice.gen.mjs (step L10, live).
//   node legal-r11-notice.gen.mjs <repo root>      -> writes both files next to this script, prints their sha256
// Before writing anything it proves, from the catalog itself, that r11 is r10 with exactly one paragraph changed plus
// one appended changelog line (the same assertion as backend-logic/tests/legalR11Correction.test.mjs).
// The SQL, in one transaction under the rora-legal-schema-release advisory lock:
//   1. inserts the r11 privacy document into the append-only legal_documents (drift-checked; ON CONFLICT DO NOTHING);
//   2. refuses unless the record is exactly the live step-L10 state (r10 pair, /legal/upcoming, 31 days,
//      published 2026-10-31 15:47:40Z, notified 15:49:18Z, effective 2026-12-02);
//   3. points privacy_id at r11 and changes NOTHING else (terms_id, the events and the derived date stay; it does not
//      call record_legal_notice_v1, which refuses an already-recorded notice);
//   4. refuses (rolls back) unless the closing state is r10 terms + r11 privacy with the same events, interval and date.
// The rollback points privacy_id back at r10 with the same events; the r11 row stays (immutable table).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] || '.');
const here = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'shared/legal/catalog.json'), 'utf8'));
const release = JSON.parse(fs.readFileSync(path.join(root, 'shared/legal/release.json'), 'utf8'));
const R10 = { terms: 'terms:2026-11-07.r10:061447ce159b0e4f', privacy: 'privacy:2026-11-07.r10:d9d31006a4682a3d' };
const R10_SHA = { terms: '061447ce159b0e4f5a47c23876edc10a6cf1085d37b66e9baa44ff405d5d2302', privacy: 'd9d31006a4682a3df91cfb4901c726cbd1bb7f00582099f0becc8829cfe4b222' };
const R11 = { terms: R10.terms, privacy: 'privacy:2026-11-10.r11:d28d9ff3fd6170fe' };
const CORRECTED = ['p16', 7];
const PUBLISHED = '2026-10-31T15:47:40Z', NOTIFIED = '2026-10-31T15:49:18Z', EFFECTIVE = '2026-12-02', INTERVAL = 31;
const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
for (const kind of ['terms', 'privacy']) {
  const d = catalog.documents[R10[kind]];
  if (!d || d.sha256 !== R10_SHA[kind] || sha(d.contentText) !== R10_SHA[kind]) throw Error(`r10_${kind}_bytes_changed`);
}
const old = catalog.documents[R10.privacy], doc = catalog.documents[R11.privacy];
if (!doc || doc.kind !== 'privacy' || sha(doc.contentText) !== doc.sha256 || doc.effectiveDate !== EFFECTIVE) throw Error('catalog_r11_integrity_failed');
if (release.intendedSelection.terms !== R11.terms || release.intendedSelection.privacy !== R11.privacy || release.documentHashes.privacy !== doc.sha256) throw Error('release_selection_mismatch');
const a = JSON.parse(old.contentText), b = JSON.parse(doc.contentText);
if (a.title !== b.title || b.sections.length !== a.sections.length) throw Error('r11_shape');
let changed = 0;
a.sections.forEach((s, i) => {
  const t = b.sections[i];
  if (JSON.stringify(Object.keys(s)) !== JSON.stringify(Object.keys(t)) || s.id !== t.id || s.title !== t.title) throw Error(`r11_section_${s.id}`);
  if (s.id === 'changes') {
    if (t.paragraphs.length !== s.paragraphs.length + 1 || s.paragraphs.some((p, j) => p !== t.paragraphs[j])) throw Error('r11_changes');
    return;
  }
  if (s.paragraphs.length !== t.paragraphs.length) throw Error(`r11_section_${s.id}_length`);
  s.paragraphs.forEach((p, j) => { if (p !== t.paragraphs[j]) { if (s.id !== CORRECTED[0] || j !== CORRECTED[1]) throw Error(`r11_unexpected_change_${s.id}_${j}`); changed += 1; } });
});
if (changed !== 1) throw Error(`r11_changed_${changed}`);
if (release.effectiveDate !== EFFECTIVE || release.activationAllowed !== false) throw Error('release_date_or_activation_mismatch');
const TAG = '$rora_legal_r11$';
if (doc.contentText.includes(TAG)) throw Error('dollar_quote_tag_in_text');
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
const forward = `-- Release 2.2.13 owner step L11: repoint the notice record's privacy document to the r11 correction (generated by legal-r11-notice.gen.mjs; do not edit by hand).\n`
  + head + docSql(R11.privacy)
  + check(R10, 'notice_record_drift', true) + repoint(R11) + check(R11, 'notice_record_unexpected', false)
  + `SELECT terms_id,privacy_id,notice_interval_days,published_at,notified_at,effective_date FROM public.legal_upcoming_notice WHERE singleton;\n`
  + `COMMIT;\n`;
const rollback = `-- Release 2.2.13 owner step L11 rollback: point the notice record back at the r10 pair (generated; do not edit by hand).\n`
  + `-- The events and the 2026-12-02 date stay. The r11 row in legal_documents stays: that table is append-only by trigger.\n`
  + head + check(R11, 'notice_record_not_r11', true) + repoint(R10) + check(R10, 'notice_record_unexpected', false)
  + `COMMIT;\n`;
for (const [name, text] of [['legal-r11-notice.sql', forward], ['legal-r11-notice.rollback.sql', rollback]]) {
  fs.writeFileSync(path.join(here, name), text);
  console.log(sha(text), name, text.length);
}
