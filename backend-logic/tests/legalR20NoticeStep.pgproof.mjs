// Release 2.2.19z.5 step L20 on a disposable PostgreSQL 17 (owner, 24 Nov 2026, #2780: "let's go with the
// recommendation"): the generated SQL repoints the notice record from terms r12 + privacy r19 to terms r13 + privacy r20
// and changes nothing else; its verify passes; it refuses a drifted record; the rollback restores r12 + r19. The legal
// tables are the repo's own definitions (legal_documents with its immutability trigger, legal_upcoming_notice), seeded
// with the live step-L19 state (release 2.2.19z.3 receipt: r12 + r19, the 31 Oct events, 2 December).
//   node tests/legalR20NoticeStep.pgproof.mjs        (docker, image postgres:17)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const DIR = 'docs/reports/release-2219z5-2026-11-24/legal';
const FORWARD = read(`${DIR}/legal-r20-notice.sql`), ROLLBACK = read(`${DIR}/legal-r20-notice.rollback.sql`), VERIFY = read(`${DIR}/legal-r20-notice.verify.sql`);
const catalog = JSON.parse(read('shared/legal/catalog.json'));
const T11 = 'terms:2026-11-24.r12:bcec3e71092667af', R18 = 'privacy:2026-11-24.r19:4dc0b774ac8195d3'; // the live L19 pair (names kept from the L19 proof)
const T12 = 'terms:2026-11-24.r13:83469c3a9122a890', R19 = 'privacy:2026-11-24.r20:11fe6c6431bf82a6'; // r13 + r20

const db = await startDisposablePostgres('legal-r20', { image: 'postgres:17' });
let passed = 0;
const check = async (name, fn) => { await fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); };
const record = async () => (await db.query(`SELECT terms_id, privacy_id, notice_path, notice_interval_days, published_at, notified_at,
  effective_date::text AS effective_date FROM public.legal_upcoming_notice WHERE singleton`)).rows[0];
const insertDoc = (id) => { const d = catalog.documents[id]; return db.query('INSERT INTO public.legal_documents(id,kind,version,sha256,content_text) VALUES($1,$2,$3,$4,$5)', [d.id, d.kind, d.version, d.sha256, d.contentText]); };
const stored = async (id) => (await db.query('SELECT kind, version, sha256, content_text FROM public.legal_documents WHERE id=$1', [id])).rows[0];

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
  for (const id of [T11, R18]) await insertDoc(id);
  await db.query(`INSERT INTO public.legal_upcoming_notice(terms_id,privacy_id,notice_path,notice_interval_days,published_at,notified_at,effective_date)
    VALUES($1,$2,'/legal/upcoming',31,'2026-10-31T15:47:40Z','2026-10-31T15:49:18Z','2026-12-02')`, [T11, R18]);
  const live = await record();

  await check('the verify refuses the L19 state before L20', async () => {
    await assert.rejects(db.query(VERIFY), /l20_verify_failed_record/);
  });
  await check('L20 inserts r13 and r20 verbatim and repoints both ids only (events, interval, path and date unchanged)', async () => {
    await db.query(FORWARD);
    const after = await record();
    assert.deepEqual({ ...after, terms_id: null, privacy_id: null }, { ...live, terms_id: null, privacy_id: null });
    assert.deepEqual([after.terms_id, after.privacy_id], [T12, R19]);
    for (const [id, kind, version] of [[T12, 'terms', '2026-11-24.r13'], [R19, 'privacy', '2026-11-24.r20']]) {
      assert.deepEqual(await stored(id), { kind, version, sha256: catalog.documents[id].sha256, content_text: catalog.documents[id].contentText });
    }
  });
  await check('the verify passes after L20 and writes nothing', async () => {
    await db.query(VERIFY);
    assert.deepEqual([(await record()).terms_id, (await record()).privacy_id], [T12, R19]);
  });
  await check('a second L20 is refused (the record is no longer the L19 state) and changes nothing', async () => {
    await assert.rejects(db.query(FORWARD), /notice_record_drift/);
    assert.equal((await record()).privacy_id, R19);
  });
  await check('the rollback points the record back at r12 + r19 with the same events; the r13 and r20 rows stay', async () => {
    await db.query(ROLLBACK);
    assert.deepEqual(await record(), live);
    assert.equal((await db.query('SELECT count(*)::int n FROM public.legal_documents WHERE id = ANY($1)', [[T12, R19]])).rows[0].n, 2);
  });
  await check('L20 runs again after the rollback (its document inserts are idempotent)', async () => {
    await db.query(FORWARD);
    assert.deepEqual([(await record()).terms_id, (await record()).privacy_id], [T12, R19]);
    await db.query(ROLLBACK);
  });
  await check('a drifted record (another date, or a half-moved pair) is refused and rolled back', async () => {
    await db.query(`UPDATE public.legal_upcoming_notice SET effective_date='2026-12-09' WHERE singleton`);
    await assert.rejects(db.query(FORWARD), /notice_record_drift/);
    assert.equal((await record()).privacy_id, R18);
    await db.query(`UPDATE public.legal_upcoming_notice SET effective_date='2026-12-02' WHERE singleton`);
    await db.query(FORWARD); await db.query(ROLLBACK);
    await db.query(`UPDATE public.legal_upcoming_notice SET terms_id=$1 WHERE singleton`, [T12]);
    await assert.rejects(db.query(FORWARD), /notice_record_drift/);
    assert.deepEqual([(await record()).terms_id, (await record()).privacy_id], [T12, R18]);
    await db.query(`UPDATE public.legal_upcoming_notice SET terms_id=$1 WHERE singleton`, [T11]);
    assert.deepEqual(await record(), live);
  });
  await check('legal_documents stays append-only (the trigger is untouched)', async () => {
    await assert.rejects(db.query(`UPDATE public.legal_documents SET version='x' WHERE id=$1`, [R19]), /immutable_legal_record/);
    await assert.rejects(db.query(`DELETE FROM public.legal_documents WHERE id=$1`, [T12]), /immutable_legal_record/);
  });
  process.stdout.write(`\nstep L20 pgproof: ${passed}/${passed} checks passed\n`);
} finally {
  db.stop();
}
