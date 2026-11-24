// Release 2.2.19z.5 owner step L20 (after the API and website deploys of the release that carries r20 and r13): repoint the
// live notice record from terms r12 + privacy r19 to terms r13 + privacy r20 (owner, 24 Nov 2026, coordinator #2780:
// "let's go with the recommendation": an automatic check verifies each completed erasure, r20-wording.json and
// r13-wording.json). It keeps the notice's events and its 2 December 2026 effective date and does not restart the
// notice: no notice, no email, no new acceptance, as r10-r19. The same pattern as step L19
// (docs/reports/release-2219z3-2026-11-24/legal/legal-r19-notice.gen.mjs), for both documents.
//   node docs/reports/release-2219z5-2026-11-24/legal/legal-r20-notice.gen.mjs <repo root>
// Before writing anything it proves, from the catalog itself, that r20 is r19 and r13 is r12 with exactly the approved
// sentence changed plus one appended changelog line each (the same assertion as backend-logic/tests/legalR20Correction.test.mjs).
// The SQL, in one transaction under the rora-legal-schema-release advisory lock:
//   1. inserts the r13 terms and r20 privacy documents into the append-only legal_documents (drift-checked; ON CONFLICT DO NOTHING);
//   2. refuses unless the record is exactly the live step-L19 state (r12 terms + r19 privacy, /legal/upcoming,
//      31 days, published 2026-10-31 15:47:40Z, notified 15:49:18Z, effective 2026-12-02);
//   3. points terms_id at r13 and privacy_id at r20 and changes NOTHING else;
//   4. refuses (rolls back) unless the closing state is r13 terms + r20 privacy with the same events, interval and date.
// The rollback points the record back at r12 + r19 with the same events; the new rows stay (immutable table).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(process.argv[2] || '.');
const here = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'shared/legal/catalog.json'), 'utf8'));
const release = JSON.parse(fs.readFileSync(path.join(root, 'shared/legal/release.json'), 'utf8'));
const wordings = {
  privacy: JSON.parse(fs.readFileSync(path.join(here, 'r20-wording.json'), 'utf8')),
  terms: JSON.parse(fs.readFileSync(path.join(here, 'r13-wording.json'), 'utf8')),
};
const PREV = { terms: 'terms:2026-11-24.r12:bcec3e71092667af', privacy: 'privacy:2026-11-24.r19:4dc0b774ac8195d3' };
const PREV_SHA = { terms: 'bcec3e71092667af2f1653d95b96f7f2c4f35ca3724f733ffd3242606a549375', privacy: '4dc0b774ac8195d3133c5aa42699a00be449c62895c88f74c9b6eaab84c0bdc6' };
const NEXT = { terms: 'terms:2026-11-24.r13:83469c3a9122a890', privacy: 'privacy:2026-11-24.r20:11fe6c6431bf82a6' };
const PUBLISHED = '2026-10-31T15:47:40Z', NOTIFIED = '2026-10-31T15:49:18Z', EFFECTIVE = '2026-12-02', INTERVAL = 31;
const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');

for (const kind of ['terms', 'privacy']) {
  const wording = wordings[kind];
  if (wording.base !== PREV[kind]) throw Error(`${kind}_base_mismatch`);
  const old = catalog.documents[PREV[kind]], doc = catalog.documents[NEXT[kind]];
  if (!old || old.sha256 !== PREV_SHA[kind] || sha(old.contentText) !== PREV_SHA[kind]) throw Error(`${kind}_base_bytes_changed`);
  if (!doc || doc.kind !== kind || sha(doc.contentText) !== doc.sha256 || doc.effectiveDate !== EFFECTIVE || doc.version !== wording.version
    || NEXT[kind] !== `${kind}:${doc.version}:${doc.sha256.slice(0, 16)}` || doc.contentText !== JSON.stringify(doc.content)) throw Error(`catalog_${kind}_integrity_failed`);
  if (release.intendedSelection[kind] !== NEXT[kind] || release.documentHashes[kind] !== doc.sha256) throw Error('release_selection_mismatch');
  if (catalog.upcoming[kind] !== NEXT[kind]) throw Error('catalog_upcoming_mismatch');
  const a = JSON.parse(old.contentText), b = JSON.parse(doc.contentText);
  if (a.title !== b.title || b.sections.length !== a.sections.length) throw Error(`${kind}_shape`);
  const approved = new Map(wording.changes.map((c) => [`${c.section}:${c.index}`, c]));
  let changed = 0;
  a.sections.forEach((s, i) => {
    const t = b.sections[i];
    if (JSON.stringify(Object.keys(s)) !== JSON.stringify(Object.keys(t)) || s.id !== t.id || s.title !== t.title) throw Error(`${kind}_section_${s.id}`);
    if (s.id === 'changes') {
      if (t.paragraphs.length !== s.paragraphs.length + 1 || s.paragraphs.some((p, j) => p !== t.paragraphs[j]) || t.paragraphs.at(-1) !== wording.changelog) throw Error(`${kind}_changes`);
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
  if (changed !== wording.changes.length) throw Error(`${kind}_changed_${changed}`);
}
if (release.effectiveDate !== EFFECTIVE || release.activationAllowed !== false) throw Error('release_date_or_activation_mismatch');
const TAG = '$rora_legal_r20$';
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
const forward = `-- Release 2.2.19z.5 owner step L20: repoint the notice record to terms r13 + privacy r20 (generated by legal-r20-notice.gen.mjs; do not edit by hand).\n`
  + head + docSql(NEXT.terms) + docSql(NEXT.privacy)
  + check(PREV, 'notice_record_drift', true) + repoint(NEXT) + check(NEXT, 'notice_record_unexpected', false)
  + `SELECT terms_id,privacy_id,notice_interval_days,published_at,notified_at,effective_date FROM public.legal_upcoming_notice WHERE singleton;\n`
  + `COMMIT;\n`;
const rollback = `-- Release 2.2.19z.5 owner step L20 rollback: point the notice record back at the r12 terms + r19 privacy pair (generated; do not edit by hand).\n`
  + `-- The events and the 2026-12-02 date stay. The r13 and r20 rows in legal_documents stay: that table is append-only by trigger.\n`
  + head + check(NEXT, 'notice_record_not_r20', true) + repoint(PREV) + check(PREV, 'notice_record_unexpected', false)
  + `COMMIT;\n`;
const verifyDoc = (kind) => {
  const d = catalog.documents[NEXT[kind]];
  return ` SELECT kind, version, sha256, encode(sha256(convert_to(content_text, 'UTF8')), 'hex') AS actual INTO d FROM public.legal_documents WHERE id = ${q(d.id)};\n`
    + ` IF NOT FOUND OR d.kind <> ${q(kind)} OR d.version <> ${q(d.version)} OR d.sha256 <> ${q(d.sha256)} OR d.actual <> d.sha256 THEN RAISE EXCEPTION 'l20_verify_failed_${kind}'; END IF;\n`;
};
const verify = `-- Release 2.2.19z.5 step L20 verify (run after legal-r20-notice.sql; read-only, rolled back): the served notice record is\n`
  + `-- r13 terms + r20 privacy with the same events, interval, path and date, and both documents are stored verbatim (generated).\n`
  + `BEGIN;\nDO $rora_legal_r20_verify$ DECLARE rec public.legal_upcoming_notice; d record; BEGIN\n`
  + ` SELECT * INTO rec FROM public.legal_upcoming_notice WHERE singleton;\n` + state(NEXT, 'l20_verify_failed_record')
  + verifyDoc('terms') + verifyDoc('privacy') + ` RAISE NOTICE 'l20_verify_ok';\nEND $rora_legal_r20_verify$;\nROLLBACK;\n`;
for (const [name, text] of [['legal-r20-notice.sql', forward], ['legal-r20-notice.rollback.sql', rollback], ['legal-r20-notice.verify.sql', verify]]) {
  fs.writeFileSync(path.join(here, name), text);
  console.log(sha(text), name, text.length);
}
