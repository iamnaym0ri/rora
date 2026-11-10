// Proof for release 2.2.13 owner step L11 (legal-r11-notice.sql), on a disposable postgres:17 with the REAL legal
// migrations, brought to the live state by the REAL release-2 step L (release-2/legal-notice-record.sql, applied on
// live 31 Oct 20:50:23Z) and the REAL round 2.2.6 step L10 (release-2-2-6/legal-r10-notice.sql; live: the public
// catalog serves the r10 pair). Derived from release-2-2-6/legal-r10-notice.pgproof.mjs. Never touches production.
//   node docs/reports/platform-sweep-2026-10/server/release-2-2-13/legal-r11-notice.pgproof.mjs   (from the repo root; docker)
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
const STEP_L = fs.readFileSync(path.join(here, '../release-2/legal-notice-record.sql'), 'utf8');
const STEP_L10 = fs.readFileSync(path.join(here, '../release-2-2-6/legal-r10-notice.sql'), 'utf8');
const FORWARD = fs.readFileSync(path.join(here, 'legal-r11-notice.sql'), 'utf8');
const ROLLBACK = fs.readFileSync(path.join(here, 'legal-r11-notice.rollback.sql'), 'utf8');
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'shared/legal/catalog.json'), 'utf8'));
const R9 = { terms: 'terms:2026-10-31.r9:55c1b023719c72cc', privacy: 'privacy:2026-10-31.r9:9540fa379d3d13ba' };
const R10 = { terms: 'terms:2026-11-07.r10:061447ce159b0e4f', privacy: 'privacy:2026-11-07.r10:d9d31006a4682a3d' };
const R11 = { terms: R10.terms, privacy: 'privacy:2026-11-10.r11:d28d9ff3fd6170fe' };
const PUBLISHED = '2026-10-31T15:47:40.000Z', NOTIFIED = '2026-10-31T15:49:18.000Z';

const box = await startDisposablePostgres('legal-r11-notice', { image: 'postgres:17' });
let failures = 0; const results = [];
async function step(name, run) {
  try { await run(); results.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; results.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const must = (cond, msg) => { if (!cond) throw new Error(msg); };
const day = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));
async function fresh(dbName, { stepL = true, stepL10 = true } = {}) {
  const admin = new pg.Client({ connectionString: box.connectionString }); await admin.connect();
  await admin.query(`CREATE DATABASE ${dbName}`); await admin.end();
  const c = new pg.Client({ connectionString: box.connectionString.replace(/\/[^/?]+(\?|$)/, `/${dbName}$1`) }); await c.connect();
  pg.types.setTypeParser(1082, (v) => v);
  await c.query(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; END $$;`);
  await c.query('CREATE TABLE public.rora (id bigint PRIMARY KEY)');
  for (const f of ['2026-09-06_legal_assent_authority.sql', '2026-09-06_legal_catalog_seed.sql', '2026-09-09_legal_upcoming_notice.sql']) await c.query(sqlFile(f));
  if (stepL) await c.query(STEP_L);
  if (stepL && stepL10) await c.query(STEP_L10);
  return c;
}
const record = async (c) => (await c.query('SELECT terms_id,privacy_id,notice_path,notice_interval_days,published_at,notified_at,effective_date FROM public.legal_upcoming_notice WHERE singleton')).rows[0];
const sameEvents = (r) => r.notice_path === '/legal/upcoming' && r.notice_interval_days === 31 && new Date(r.published_at).toISOString() === PUBLISHED
  && new Date(r.notified_at).toISOString() === NOTIFIED && day(r.effective_date) === '2026-12-02';
const runScript = async (c, text) => { try { await c.query(text); return null; } catch (e) { await c.query('ROLLBACK').catch(() => {}); return e.message; } };
const docCount = async (c, ids) => (await c.query('SELECT count(*)::int n FROM public.legal_documents WHERE id = ANY($1)', [Object.values(ids)])).rows[0].n;

try {
  const c = await fresh('main_proof');
  await step('baseline: the real step L then the real L10 leave the live state (r10 pair, 31 days, both events, 2026-12-02); r11 row absent', async () => {
    const r = await record(c);
    must(r.terms_id === R10.terms && r.privacy_id === R10.privacy && sameEvents(r), JSON.stringify(r));
    must(await docCount(c, { p: R11.privacy }) === 0, 'r11 present');
  });
  await step('forward applies: r10 terms + r11 privacy, with the SAME events, interval and effective date (the notice is not restarted)', async () => {
    const err = await runScript(c, FORWARD); must(!err, err);
    const r = await record(c);
    must(r.terms_id === R11.terms && r.privacy_id === R11.privacy && sameEvents(r), JSON.stringify(r));
  });
  await step('the r11 document is stored exactly (sha256 of the stored text = the column = the catalog); the r9 and r10 rows are unchanged', async () => {
    const ids = [R11.privacy, ...Object.values(R10), ...Object.values(R9)];
    const rows = (await c.query('SELECT id,sha256,content_text FROM public.legal_documents WHERE id = ANY($1)', [ids])).rows;
    must(rows.length === 5, `rows ${rows.length}`);
    for (const r of rows) {
      const h = crypto.createHash('sha256').update(r.content_text).digest('hex');
      must(h === r.sha256 && h === catalog.documents[r.id].sha256 && r.content_text === catalog.documents[r.id].contentText, r.id);
    }
  });
  await step('the date cannot be re-derived afterwards: record_legal_notice_v1 still refuses (notice_already_recorded)', async () => {
    const err = await runScript(c, `SELECT * FROM public.record_legal_notice_v1('2026-11-10T00:00:00Z','2026-11-10T00:00:00Z')`);
    must(/notice_already_recorded/.test(err || ''), String(err));
    must(sameEvents(await record(c)), 'changed');
  });
  await step('runtime identity: service_role reads the record (the public catalog route reads it this way); anon and authenticated get 42501', async () => {
    await c.query('BEGIN'); await c.query('SET LOCAL ROLE service_role');
    const r = (await c.query('SELECT terms_id,privacy_id,effective_date FROM public.legal_upcoming_notice WHERE singleton')).rows[0];
    const d = (await c.query('SELECT sha256 FROM public.legal_documents WHERE id=$1', [R11.privacy])).rows[0];
    await c.query('ROLLBACK');
    must(r.terms_id === R11.terms && r.privacy_id === R11.privacy && day(r.effective_date) === '2026-12-02', JSON.stringify(r));
    must(d?.sha256 === catalog.documents[R11.privacy].sha256, 'service_role document read');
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
  await step('rollback points back at the r10 pair with the same events and date; the r11 row stays (append-only)', async () => {
    const err = await runScript(c, ROLLBACK); must(!err, err);
    const r = await record(c);
    must(r.terms_id === R10.terms && r.privacy_id === R10.privacy && sameEvents(r), JSON.stringify(r));
    must(await docCount(c, { p: R11.privacy }) === 1, 'documents');
  });
  await step('rollback re-run refuses (notice_record_not_r11); forward after rollback applies again (row already present)', async () => {
    const err = await runScript(c, ROLLBACK); must(/notice_record_not_r11/.test(err || ''), String(err));
    const again = await runScript(c, FORWARD); must(!again, again);
    const r = await record(c); must(r.privacy_id === R11.privacy && r.terms_id === R11.terms && sameEvents(r), JSON.stringify(r));
  });
  await c.end();
  await step('negative control: at the step-L state (r9 pair, before L10) the forward step refuses and writes nothing', async () => {
    const d = await fresh('before_l10', { stepL10: false });
    const before = await record(d); const err = await runScript(d, FORWARD);
    must(before.privacy_id === R9.privacy, JSON.stringify(before));
    must(/notice_record_drift/.test(err || ''), String(err)); must(JSON.stringify(await record(d)) === JSON.stringify(before), 'changed');
    must(await docCount(d, { p: R11.privacy }) === 0, 'r11 row written');
    await d.end();
  });
  await step('negative control: before step L (r5/r6, no events) the forward step refuses and writes nothing', async () => {
    const d = await fresh('before_step_l', { stepL: false });
    const before = await record(d); const err = await runScript(d, FORWARD);
    must(/notice_record_drift/.test(err || ''), String(err)); must(JSON.stringify(await record(d)) === JSON.stringify(before), 'changed');
    must(await docCount(d, { p: R11.privacy }) === 0, 'r11 row written');
    await d.end();
  });
  await step('an r11 id already present with different text refuses (immutable_policy_drift); the record is untouched', async () => {
    const d = await fresh('drift_proof');
    const t = catalog.documents[R11.privacy];
    await d.query('INSERT INTO public.legal_documents(id,kind,version,sha256,content_text) VALUES($1,$2,$3,$4,$5)', [t.id, t.kind, t.version, t.sha256, '{"tampered":true}']);
    const before = await record(d); const err = await runScript(d, FORWARD);
    must(/immutable_policy_drift/.test(err || ''), String(err)); must(JSON.stringify(await record(d)) === JSON.stringify(before), 'changed');
    await d.end();
  });
} finally {
  await box.stop();
}
console.log(`${results.length - failures}/${results.length} checks passed (disposable postgres:17; real legal migrations + real release-2 step L + real L10 as the live baseline)`);
process.exitCode = failures ? 1 : 0;
