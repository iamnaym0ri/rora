// Proof for release 2 owner step L (legal-notice-record.sql), on a disposable postgres:17 with the REAL legal migrations.
//   node docs/reports/platform-sweep-2026-10/server/release-2/legal-notice-record.pgproof.mjs   (from the repo root; docker)
// Never touches production. Prints PASS/FAIL per check and a summary.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../../..');
const backend = path.join(root, 'backend-logic');
const pg = createRequire(path.join(backend, 'package.json'))('pg');
const { startDisposablePostgres } = await import(pathToFileURL(path.join(backend, 'tests/helpers/disposablePostgres.mjs')).href);
const sqlFile = (name) => fs.readFileSync(path.join(backend, 'scripts/sql', name), 'utf8');
const FORWARD = fs.readFileSync(path.join(here, 'legal-notice-record.sql'), 'utf8');
const ROLLBACK = fs.readFileSync(path.join(here, 'legal-notice-record.rollback.sql'), 'utf8');
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'shared/legal/catalog.json'), 'utf8'));
const V2 = { terms: 'terms:2026-10-31.r9:55c1b023719c72cc', privacy: 'privacy:2026-10-31.r9:9540fa379d3d13ba' };
const OLD = { terms: 'terms:2026-09-08.r5:d8976c930f732319', privacy: 'privacy:2026-09-09.r6:6c07fc4c65bec7d8' };

const box = await startDisposablePostgres('legal-notice-record', { image: 'postgres:17' });
let failures = 0; const results = [];
async function step(name, run) {
  try { await run(); results.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; results.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const must = (cond, msg) => { if (!cond) throw new Error(msg); };
const day = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));
async function fresh(dbName) {
  const admin = new pg.Client({ connectionString: box.connectionString }); await admin.connect();
  await admin.query(`CREATE DATABASE ${dbName}`); await admin.end();
  const c = new pg.Client({ connectionString: box.connectionString.replace(/\/[^/?]+(\?|$)/, `/${dbName}$1`) }); await c.connect();
  pg.types.setTypeParser(1082, (v) => v);
  await c.query(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; END $$;`);
  await c.query('CREATE TABLE public.rora (id bigint PRIMARY KEY)');
  for (const f of ['2026-09-06_legal_assent_authority.sql', '2026-09-06_legal_catalog_seed.sql', '2026-09-09_legal_upcoming_notice.sql']) await c.query(sqlFile(f));
  return c;
}
const record = async (c) => (await c.query('SELECT terms_id,privacy_id,notice_path,notice_interval_days,published_at,notified_at,effective_date FROM public.legal_upcoming_notice WHERE singleton')).rows[0];
const runScript = async (c, text) => { try { await c.query(text); return null; } catch (e) { await c.query('ROLLBACK').catch(() => {}); return e.message; } };

try {
  const c = await fresh('main_proof');
  await step('baseline: the live-shaped record is the r5/r6 pair, 30 days, no events', async () => {
    const r = await record(c);
    must(r.terms_id === OLD.terms && r.privacy_id === OLD.privacy && r.notice_interval_days === 30 && !r.published_at && !r.notified_at && !r.effective_date, JSON.stringify(r));
  });
  await step('counter-case: with the default 30-day interval the function derives 2026-12-01, not the noticed 2026-12-02', async () => {
    await c.query('BEGIN');
    for (const id of Object.values(V2)) { const d = catalog.documents[id]; await c.query('INSERT INTO public.legal_documents(id,kind,version,sha256,content_text) VALUES($1,$2,$3,$4,$5)', [d.id, d.kind, d.version, d.sha256, d.contentText]); }
    await c.query('UPDATE public.legal_upcoming_notice SET terms_id=$1,privacy_id=$2 WHERE singleton', [V2.terms, V2.privacy]);
    const r = (await c.query(`SELECT effective_date FROM public.record_legal_notice_v1('2026-10-31T15:47:40Z','2026-10-31T15:49:18Z')`)).rows[0];
    await c.query('ROLLBACK');
    must(day(r.effective_date) === '2026-12-01', `derived ${day(r.effective_date)}`);
  });
  await step('forward step applies: v2 pair, 31-day interval, both events, derived effective date 2026-12-02', async () => {
    const err = await runScript(c, FORWARD); must(!err, err);
    const r = await record(c);
    must(r.terms_id === V2.terms && r.privacy_id === V2.privacy && r.notice_interval_days === 31 && r.notice_path === '/legal/upcoming', JSON.stringify(r));
    must(new Date(r.published_at).toISOString() === '2026-10-31T15:47:40.000Z' && new Date(r.notified_at).toISOString() === '2026-10-31T15:49:18.000Z', 'events');
    must(day(r.effective_date) === '2026-12-02', `effective ${day(r.effective_date)}`);
  });
  await step('the two v2 documents are stored exactly (sha256 of the stored text equals the column and the catalog)', async () => {
    const rows = (await c.query('SELECT id,kind,version,sha256,content_text FROM public.legal_documents WHERE id = ANY($1)', [Object.values(V2)])).rows;
    must(rows.length === 2, `rows ${rows.length}`);
    for (const r of rows) {
      const h = crypto.createHash('sha256').update(r.content_text).digest('hex');
      must(h === r.sha256 && h === catalog.documents[r.id].sha256 && r.content_text === catalog.documents[r.id].contentText, r.id);
    }
  });
  await step('runtime identity: service_role reads the record (the public catalog route reads it this way)', async () => {
    await c.query('BEGIN'); await c.query('SET LOCAL ROLE service_role');
    const r = (await c.query('SELECT terms_id,privacy_id,effective_date FROM public.legal_upcoming_notice WHERE singleton')).rows[0];
    await c.query('ROLLBACK');
    must(r.terms_id === V2.terms && day(r.effective_date) === '2026-12-02', JSON.stringify(r));
  });
  await step('anon and authenticated cannot read the record (unchanged grants)', async () => {
    for (const role of ['anon', 'authenticated']) {
      await c.query('BEGIN'); await c.query(`SET LOCAL ROLE ${role}`);
      let code = null; try { await c.query('SELECT 1 FROM public.legal_upcoming_notice'); } catch (e) { code = e.code; }
      await c.query('ROLLBACK'); must(code === '42501', `${role} ${code}`);
    }
  });
  await step('re-running the forward step refuses (notice_record_drift) and changes nothing', async () => {
    const before = await record(c); const err = await runScript(c, FORWARD);
    must(/notice_record_drift/.test(err || ''), String(err)); must(JSON.stringify(await record(c)) === JSON.stringify(before), 'changed');
  });
  await step('rollback restores the previous record exactly; the v2 document rows stay (append-only table)', async () => {
    const err = await runScript(c, ROLLBACK); must(!err, err);
    const r = await record(c);
    must(r.terms_id === OLD.terms && r.privacy_id === OLD.privacy && r.notice_interval_days === 30 && !r.published_at && !r.notified_at && !r.effective_date, JSON.stringify(r));
    must((await c.query('SELECT count(*)::int n FROM public.legal_documents WHERE id = ANY($1)', [Object.values(V2)])).rows[0].n === 2, 'documents');
  });
  await step('rollback re-run refuses (notice_record_not_v2); forward after rollback applies again (the precondition is restored)', async () => {
    const err = await runScript(c, ROLLBACK); must(/notice_record_not_v2/.test(err || ''), String(err));
    const again = await runScript(c, FORWARD); must(!again, again);
    must(day((await record(c)).effective_date) === '2026-12-02', 'second forward');
  });
  await step('a document id already present with different text refuses (immutable_policy_drift); the record is untouched', async () => {
    const d = await fresh('drift_proof');
    const t = catalog.documents[V2.terms];
    await d.query('INSERT INTO public.legal_documents(id,kind,version,sha256,content_text) VALUES($1,$2,$3,$4,$5)', [t.id, t.kind, t.version, t.sha256, '{"tampered":true}']);
    const before = await record(d); const err = await runScript(d, FORWARD);
    must(/immutable_policy_drift/.test(err || ''), String(err)); must(JSON.stringify(await record(d)) === JSON.stringify(before), 'changed');
    await d.end();
  });
  await c.end();
} finally {
  await box.stop();
}
console.log(`${results.length - failures}/${results.length} checks passed (disposable postgres:17; real legal migrations 2026-09-06 assent authority, catalog seed, 2026-09-09 upcoming notice)`);
process.exitCode = failures ? 1 : 0;
