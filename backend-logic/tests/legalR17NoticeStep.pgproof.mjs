// REFINEMENT List 01 S6, release 2.2.19q step L17 on a disposable PostgreSQL 17: the generated SQL repoints the notice
// record from r16 to r17 and changes nothing else; it refuses a drifted record; the rollback restores r16. The legal tables
// are the repo's own definitions (legal_documents with its immutability trigger, legal_upcoming_notice), seeded with the
// live step-L16 state (release 2.2.19k receipt: r11 + r16, the 31 Oct events, 2 December).
//   node tests/legalR17NoticeStep.pgproof.mjs        (docker, image postgres:17)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const FORWARD = read('docs/reports/release-2219q-2026-11-21/legal/legal-r17-notice.sql');
const ROLLBACK = read('docs/reports/release-2219q-2026-11-21/legal/legal-r17-notice.rollback.sql');
const catalog = JSON.parse(read('shared/legal/catalog.json'));
const T11 = 'terms:2026-11-14.r11:b2559880b4ee2b0c', R16 = 'privacy:2026-11-19.r16:852be77135ca3afa', R17 = 'privacy:2026-11-21.r17:1f7635730ad0538c';

const db = await startDisposablePostgres('legal-r17', { image: 'postgres:17' });
let passed = 0;
const check = async (name, fn) => { await fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); };
const record = async () => (await db.query(`SELECT terms_id, privacy_id, notice_path, notice_interval_days, published_at, notified_at,
  effective_date::text AS effective_date FROM public.legal_upcoming_notice WHERE singleton`)).rows[0];
const insertDoc = (id) => { const d = catalog.documents[id]; return db.query('INSERT INTO public.legal_documents(id,kind,version,sha256,content_text) VALUES($1,$2,$3,$4,$5)', [d.id, d.kind, d.version, d.sha256, d.contentText]); };

try {
  await db.query(`CREATE TABLE public.legal_documents (id text PRIMARY KEY, kind text NOT NULL CHECK(kind IN ('terms','privacy')), version text NOT NULL,
      sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'), content_text text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(kind,version,sha256));
    CREATE FUNCTION public.reject_legal_record_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'immutable_legal_record'; END $$;
    CREATE TRIGGER immutable_legal_document BEFORE UPDATE OR DELETE ON public.legal_documents FOR EACH ROW EXECUTE FUNCTION public.reject_legal_record_change();
    CREATE TABLE public.legal_upcoming_notice (singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
      terms_id text NOT NULL REFERENCES public.legal_documents(id), privacy_id text NOT NULL REFERENCES public.legal_documents(id),
      notice_path text NOT NULL, notice_interval_days integer NOT NULL DEFAULT 30 CHECK(notice_interval_days>0),
      published_at timestamptz, notified_at timestamptz, effective_date date, updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      CONSTRAINT effective_date_requires_recorded_events CHECK(effective_date IS NULL OR (published_at IS NOT NULL AND notified_at IS NOT NULL)));`);
  for (const id of [T11, R16]) await insertDoc(id);
  await db.query(`INSERT INTO public.legal_upcoming_notice(terms_id,privacy_id,notice_path,notice_interval_days,published_at,notified_at,effective_date)
    VALUES($1,$2,'/legal/upcoming',31,'2026-10-31T15:47:40Z','2026-10-31T15:49:18Z','2026-12-02')`, [T11, R16]);
  const live = await record();

  await check('L17 inserts r17 verbatim and repoints privacy only (events, interval, path and date unchanged)', async () => {
    await db.query(FORWARD);
    const after = await record();
    assert.deepEqual({ ...after, privacy_id: null }, { ...live, privacy_id: null });
    assert.equal(after.privacy_id, R17);
    const doc = (await db.query('SELECT kind, version, sha256, content_text FROM public.legal_documents WHERE id=$1', [R17])).rows[0];
    assert.deepEqual(doc, { kind: 'privacy', version: '2026-11-21.r17', sha256: catalog.documents[R17].sha256, content_text: catalog.documents[R17].contentText });
  });
  await check('a second L17 is refused (the record is no longer the L16 state) and changes nothing', async () => {
    await assert.rejects(db.query(FORWARD), /notice_record_drift/);
    assert.equal((await record()).privacy_id, R17);
  });
  await check('the rollback points the record back at r16 with the same events; the r17 row stays', async () => {
    await db.query(ROLLBACK);
    assert.deepEqual(await record(), live);
    assert.equal((await db.query('SELECT count(*)::int n FROM public.legal_documents WHERE id=$1', [R17])).rows[0].n, 1);
  });
  await check('L17 runs again after the rollback (its document insert is idempotent)', async () => {
    await db.query(FORWARD);
    assert.equal((await record()).privacy_id, R17);
    await db.query(ROLLBACK);
  });
  await check('a drifted record (another date) is refused and rolled back', async () => {
    await db.query(`UPDATE public.legal_upcoming_notice SET effective_date='2026-12-09' WHERE singleton`);
    await assert.rejects(db.query(FORWARD), /notice_record_drift/);
    assert.equal((await record()).privacy_id, R16);
    await db.query(`UPDATE public.legal_upcoming_notice SET effective_date='2026-12-02' WHERE singleton`);
  });
  await check('legal_documents stays append-only (the trigger is untouched)', async () => {
    await assert.rejects(db.query(`UPDATE public.legal_documents SET version='x' WHERE id=$1`, [R17]), /immutable_legal_record/);
  });
  process.stdout.write(`\nstep L17 pgproof: ${passed}/${passed} checks passed\n`);
} finally {
  db.stop();
}
