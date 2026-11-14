// Release 2.2.19 owner step L14 (after the API and website deploys of the release that carries r14 and r11): repoint
// the live notice record from r10 terms + r13 privacy to r11 terms + r14 privacy (owner-directed 14 Nov 2026, item 19:
// learning for every account; r14-wording.json). It keeps the notice's events and its 2 December 2026 effective date
// and does not restart the notice: no notice of any kind, by owner decision. The same pattern as step L13
// (docs/reports/release-2217a-2026-11-13/legal/legal-r13-notice.gen.mjs, live since 13 Nov), for both documents.
//   node docs/reports/release-2219-2026-11-14/legal/legal-r14-notice.gen.mjs <repo root>
// Before writing anything it proves, from the catalog itself, that r14 is r13 and r11 is r10 terms with exactly the
// directed sentences changed plus one appended changelog line each (the assertion of legalR14Correction.test.mjs).
// The SQL, in one transaction under the rora-legal-schema-release advisory lock:
//   1. inserts the r11 terms and r14 privacy documents into the append-only legal_documents (drift-checked);
//   2. refuses unless the record is exactly the live step-L13 state (r10 terms + r13 privacy, /legal/upcoming,
//      31 days, published 2026-10-31 15:47:40Z, notified 15:49:18Z, effective 2026-12-02);
//   3. points terms_id at r11 and privacy_id at r14 and changes NOTHING else;
//   4. refuses (rolls back) unless the closing state is r11 + r14 with the same events, interval and date.
// The rollback points both back at the L13 pair with the same events; the new rows stay (immutable table).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] || '.');
const here = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'shared/legal/catalog.json'), 'utf8'));
const release = JSON.parse(fs.readFileSync(path.join(root, 'shared/legal/release.json'), 'utf8'));
const wording = JSON.parse(fs.readFileSync(path.join(here, 'r14-wording.json'), 'utf8'));
const PREV = { terms: 'terms:2026-11-07.r10:061447ce159b0e4f', privacy: 'privacy:2026-11-13.r13:8ab24fac9a24518a' };
const NEXT = { terms: 'terms:2026-11-14.r11:b2559880b4ee2b0c', privacy: 'privacy:2026-11-14.r14:6ce9a23332a3b49e' };
const PUBLISHED = '2026-10-31T15:47:40Z', NOTIFIED = '2026-10-31T15:49:18Z', EFFECTIVE = '2026-12-02', INTERVAL = 31;
const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');

for (const kind of ['terms', 'privacy']) {
  const w = wording[kind];
  if (w.base !== PREV[kind]) throw Error(`${kind}_base_mismatch`);
  const old = catalog.documents[PREV[kind]], doc = catalog.documents[NEXT[kind]];
  if (!old || sha(old.contentText) !== old.sha256) throw Error(`${kind}_base_bytes_changed`);
  if (!doc || doc.kind !== kind || sha(doc.contentText) !== doc.sha256 || doc.effectiveDate !== EFFECTIVE
    || NEXT[kind] !== `${kind}:${doc.version}:${doc.sha256.slice(0, 16)}` || doc.contentText !== JSON.stringify(doc.content)) throw Error(`catalog_${kind}_integrity_failed`);
  const a = JSON.parse(old.contentText), b = JSON.parse(doc.contentText);
  if (a.title !== b.title || b.sections.length !== a.sections.length) throw Error(`${kind}_shape`);
  const approved = new Map(w.changes.map((c) => [`${c.section}:${c.index}`, c]));
  let changed = 0;
  a.sections.forEach((s, i) => {
    const t = b.sections[i];
    if (JSON.stringify(Object.keys(s)) !== JSON.stringify(Object.keys(t)) || s.id !== t.id || s.title !== t.title) throw Error(`${kind}_section_${s.id}`);
    if (s.id === 'changes') {
      if (t.paragraphs.length !== s.paragraphs.length + 1 || s.paragraphs.some((p, j) => p !== t.paragraphs[j]) || t.paragraphs.at(-1) !== w.changelog) throw Error(`${kind}_changes`);
      return;
    }
    if (s.paragraphs.length !== t.paragraphs.length) throw Error(`${kind}_section_${s.id}_length`);
    s.paragraphs.forEach((p, j) => {
      if (p === t.paragraphs[j]) return;
      const c = approved.get(`${s.id}:${j}`);
      if (!c || p.split(c.sentenceBefore).length !== 2 || p.replace(c.sentenceBefore, c.sentenceAfter) !== t.paragraphs[j]) throw Error(`${kind}_unexpected_change_${s.id}_${j}`);
      changed += 1;
    });
  });
  if (changed !== w.changes.length) throw Error(`${kind}_changed_${changed}`);
}
if (release.intendedSelection.terms !== NEXT.terms || release.intendedSelection.privacy !== NEXT.privacy
  || release.documentHashes.terms !== catalog.documents[NEXT.terms].sha256 || release.documentHashes.privacy !== catalog.documents[NEXT.privacy].sha256) throw Error('release_selection_mismatch');
if (release.effectiveDate !== EFFECTIVE || release.activationAllowed !== false) throw Error('release_date_or_activation_mismatch');
const TAG = '$rora_legal_r14$';
for (const id of Object.values(NEXT)) if (catalog.documents[id].contentText.includes(TAG)) throw Error('dollar_quote_tag_in_text');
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
const forward = `-- Release 2.2.19 owner step L14: repoint the notice record to r11 terms + r14 privacy (generated by legal-r14-notice.gen.mjs; do not edit by hand).\n`
  + head + docSql(NEXT.terms) + docSql(NEXT.privacy)
  + check(PREV, 'notice_record_drift', true) + repoint(NEXT) + check(NEXT, 'notice_record_unexpected', false)
  + `SELECT terms_id,privacy_id,notice_interval_days,published_at,notified_at,effective_date FROM public.legal_upcoming_notice WHERE singleton;\n`
  + `COMMIT;\n`;
const rollback = `-- Release 2.2.19 owner step L14 rollback: point the notice record back at the r10 terms + r13 privacy pair (generated; do not edit by hand).\n`
  + `-- The events and the 2026-12-02 date stay. The r11 and r14 rows in legal_documents stay: that table is append-only by trigger.\n`
  + head + check(NEXT, 'notice_record_not_r14', true) + repoint(PREV) + check(PREV, 'notice_record_unexpected', false)
  + `COMMIT;\n`;
for (const [name, text] of [['legal-r14-notice.sql', forward], ['legal-r14-notice.rollback.sql', rollback]]) {
  fs.writeFileSync(path.join(here, name), text);
  console.log(sha(text).slice(0, 16), name, text.length);
}
