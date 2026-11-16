// Release 2.2.19g owner step L15 (after the API and website deploys of the release that carries r15): repoint the live
// notice record's privacy document from r14 to r15 (server brief B8, owner-approved 16 Nov 2026: AI-assisted Verse setup
// moves to Anthropic; r15 = r14 with the three directed passages of p8 replaced and one changelog line, r15-wording.json;
// keeps the notice's events and its 2 December 2026 effective date and does not restart the notice: no notice of any
// kind, by owner decision). The terms stay r11. The same pattern as step L13
// (docs/reports/release-2217a-2026-11-13/legal/legal-r13-notice.gen.mjs, privacy only) after step L14
// (docs/reports/release-2219-2026-11-14/legal/legal-r14-notice.gen.mjs, live since 14 Nov).
//   node docs/reports/release-2219g-2026-11-16/legal/legal-r15-notice.gen.mjs <repo root>
// Before writing anything it proves, from the catalog itself, that r15 is r14 with exactly the directed passages changed
// plus one appended changelog line (the same assertion as backend-logic/tests/legalR15Correction.test.mjs).
// The SQL, in one transaction under the rora-legal-schema-release advisory lock:
//   1. inserts the r15 privacy document into the append-only legal_documents (drift-checked; ON CONFLICT DO NOTHING);
//   2. refuses unless the record is exactly the live step-L14 state (r11 terms + r14 privacy, /legal/upcoming,
//      31 days, published 2026-10-31 15:47:40Z, notified 15:49:18Z, effective 2026-12-02);
//   3. points privacy_id at r15 and changes NOTHING else;
//   4. refuses (rolls back) unless the closing state is r11 terms + r15 privacy with the same events, interval and date.
// The rollback points privacy_id back at r14 with the same events; the r15 row stays (immutable table).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] || '.');
const here = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'shared/legal/catalog.json'), 'utf8'));
const release = JSON.parse(fs.readFileSync(path.join(root, 'shared/legal/release.json'), 'utf8'));
const wording = JSON.parse(fs.readFileSync(path.join(here, 'r15-wording.json'), 'utf8'));
const TERMS = 'terms:2026-11-14.r11:b2559880b4ee2b0c';
const PREV = { terms: TERMS, privacy: 'privacy:2026-11-14.r14:6ce9a23332a3b49e' };
const PREV_SHA = '6ce9a23332a3b49ed4a8c232c09f5a9f3686b7e654118d9f7dfd7c4a29105974';
const NEXT = { terms: TERMS, privacy: 'privacy:2026-11-16.r15:4bb7f029bb1569cf' };
const PUBLISHED = '2026-10-31T15:47:40Z', NOTIFIED = '2026-10-31T15:49:18Z', EFFECTIVE = '2026-12-02', INTERVAL = 31;
const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
if (wording.base !== PREV.privacy) throw Error('r15_base_mismatch');
const old = catalog.documents[PREV.privacy], doc = catalog.documents[NEXT.privacy];
if (!old || old.sha256 !== PREV_SHA || sha(old.contentText) !== PREV_SHA) throw Error('r14_bytes_changed');
if (!doc || doc.kind !== 'privacy' || sha(doc.contentText) !== doc.sha256 || doc.effectiveDate !== EFFECTIVE || doc.version !== wording.version
  || NEXT.privacy !== `privacy:${doc.version}:${doc.sha256.slice(0, 16)}` || doc.contentText !== JSON.stringify(doc.content)) throw Error('catalog_r15_integrity_failed');
if (!catalog.documents[TERMS] || sha(catalog.documents[TERMS].contentText) !== catalog.documents[TERMS].sha256) throw Error('terms_r11_integrity_failed');
if (release.intendedSelection.terms !== NEXT.terms || release.intendedSelection.privacy !== NEXT.privacy
  || release.documentHashes.privacy !== doc.sha256 || release.documentHashes.terms !== catalog.documents[TERMS].sha256) throw Error('release_selection_mismatch');
if (catalog.upcoming.terms !== NEXT.terms || catalog.upcoming.privacy !== NEXT.privacy) throw Error('catalog_upcoming_mismatch');
const a = JSON.parse(old.contentText), b = JSON.parse(doc.contentText);
if (a.title !== b.title || b.sections.length !== a.sections.length) throw Error('r15_shape');
const approved = new Map(wording.changes.map((c) => [`${c.section}:${c.index}`, c]));
let changed = 0;
a.sections.forEach((s, i) => {
  const t = b.sections[i];
  if (JSON.stringify(Object.keys(s)) !== JSON.stringify(Object.keys(t)) || s.id !== t.id || s.title !== t.title) throw Error(`r15_section_${s.id}`);
  if (s.id === 'changes') {
    if (t.paragraphs.length !== s.paragraphs.length + 1 || s.paragraphs.some((p, j) => p !== t.paragraphs[j]) || t.paragraphs.at(-1) !== wording.changelog) throw Error('r15_changes');
    return;
  }
  if (s.paragraphs.length !== t.paragraphs.length) throw Error(`r15_section_${s.id}_length`);
  s.paragraphs.forEach((p, j) => {
    if (p === t.paragraphs[j]) return;
    const c = approved.get(`${s.id}:${j}`);
    if (!c || p.split(c.sentenceBefore).length !== 2 || p.replace(c.sentenceBefore, c.sentenceAfter) !== t.paragraphs[j]) throw Error(`r15_unexpected_change_${s.id}_${j}`);
    changed += 1;
  });
});
if (changed !== wording.changes.length) throw Error(`r15_changed_${changed}`);
if (release.effectiveDate !== EFFECTIVE || release.activationAllowed !== false) throw Error('release_date_or_activation_mismatch');
const TAG = '$rora_legal_r15$';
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
const forward = `-- Release 2.2.19g owner step L15: repoint the notice record's privacy document to r15 (generated by legal-r15-notice.gen.mjs; do not edit by hand).\n`
  + head + docSql(NEXT.privacy)
  + check(PREV, 'notice_record_drift', true) + repoint(NEXT) + check(NEXT, 'notice_record_unexpected', false)
  + `SELECT terms_id,privacy_id,notice_interval_days,published_at,notified_at,effective_date FROM public.legal_upcoming_notice WHERE singleton;\n`
  + `COMMIT;\n`;
const rollback = `-- Release 2.2.19g owner step L15 rollback: point the notice record back at the r11 terms + r14 privacy pair (generated; do not edit by hand).\n`
  + `-- The events and the 2026-12-02 date stay. The r15 row in legal_documents stays: that table is append-only by trigger.\n`
  + head + check(NEXT, 'notice_record_not_r15', true) + repoint(PREV) + check(PREV, 'notice_record_unexpected', false)
  + `COMMIT;\n`;
for (const [name, text] of [['legal-r15-notice.sql', forward], ['legal-r15-notice.rollback.sql', rollback]]) {
  fs.writeFileSync(path.join(here, name), text);
  console.log(sha(text), name, text.length);
}
