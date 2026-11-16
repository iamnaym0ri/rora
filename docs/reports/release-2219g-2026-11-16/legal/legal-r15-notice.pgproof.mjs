// Proof for release 2.2.19g owner step L15 (legal-r15-notice.sql), on a disposable postgres:17 with the REAL legal
// migrations, brought to the live state by the REAL release-2 step L, round 2.2.6 step L10, release 2.2.13 step L11,
// release 2.2.16 step L12, release 2.2.17a step L13 and release 2.2.19 step L14 (legal-r14-notice.sql; live: the record
// names r11 terms + r14 privacy). Derived from release-2219-2026-11-14/legal/legal-r14-notice.pgproof.mjs. Never
// touches production.
//   node docs/reports/release-2219g-2026-11-16/legal/legal-r15-notice.pgproof.mjs   (from the repo root; docker)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const backend = path.join(root, 'backend-logic');
const pg = createRequire(path.join(backend, 'package.json'))('pg');
const { startDisposablePostgres } = await import(pathToFileURL(path.join(backend, 'tests/helpers/disposablePostgres.mjs')).href);
const sqlFile = (name) => fs.readFileSync(path.join(backend, 'scripts/sql', name), 'utf8');
const sweep = path.join(root, 'docs/reports/platform-sweep-2026-10/server');
const STEP_L = fs.readFileSync(path.join(sweep, 'release-2/legal-notice-record.sql'), 'utf8');
const STEP_L10 = fs.readFileSync(path.join(sweep, 'release-2-2-6/legal-r10-notice.sql'), 'utf8');
const STEP_L11 = fs.readFileSync(path.join(sweep, 'release-2-2-13/legal-r11-notice.sql'), 'utf8');
const STEP_L12 = fs.readFileSync(path.join(root, 'docs/reports/release-2216-2026-11-12/legal/legal-r12-notice.sql'), 'utf8');
const STEP_L13 = fs.readFileSync(path.join(root, 'docs/reports/release-2217a-2026-11-13/legal/legal-r13-notice.sql'), 'utf8');
const STEP_L14 = fs.readFileSync(path.join(root, 'docs/reports/release-2219-2026-11-14/legal/legal-r14-notice.sql'), 'utf8');
const FORWARD = fs.readFileSync(path.join(here, 'legal-r15-notice.sql'), 'utf8');
const ROLLBACK = fs.readFileSync(path.join(here, 'legal-r15-notice.rollback.sql'), 'utf8');
const catalog = JSON.parse(fs.readFileSync(path.join(root, 'shared/legal/catalog.json'), 'utf8'));
const R10 = { terms: 'terms:2026-11-07.r10:061447ce159b0e4f', privacy: 'privacy:2026-11-07.r10:d9d31006a4682a3d' };
const R11 = { terms: R10.terms, privacy: 'privacy:2026-11-10.r11:d28d9ff3fd6170fe' };
const R12 = { terms: R10.terms, privacy: 'privacy:2026-11-12.r12:f93cf4653bf70133' };
const R13 = { terms: R10.terms, privacy: 'privacy:2026-11-13.r13:8ab24fac9a24518a' };
const R14 = { terms: 'terms:2026-11-14.r11:b2559880b4ee2b0c', privacy: 'privacy:2026-11-14.r14:6ce9a23332a3b49e' };
const R15 = { terms: R14.terms, privacy: 'privacy:2026-11-16.r15:4bb7f029bb1569cf' };
const ONLY_R15 = { privacy: R15.privacy };
const PUBLISHED = '2026-10-31T15:47:40.000Z', NOTIFIED = '2026-10-31T15:49:18.000Z';

const box = await startDisposablePostgres('legal-r15-notice', { image: 'postgres:17' });
let failures = 0; const results = [];
async function step(name, run) {
  try { await run(); results.push({ name, ok: true }); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; results.push({ name, ok: false, message: e.message }); process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const must = (cond, msg) => { if (!cond) throw new Error(msg); };
const day = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));
async function fresh(dbName, { stepL = true, stepL10 = true, stepL11 = true, stepL12 = true, stepL13 = true, stepL14 = true } = {}) {
  const admin = new pg.Client({ connectionString: box.connectionString }); await admin.connect();
  await admin.query(`CREATE DATABASE ${dbName}`); await admin.end();
  const c = new pg.Client({ connectionString: box.connectionString.replace(/\/[^/?]+(\?|$)/, `/${dbName}$1`) }); await c.connect();
  pg.types.setTypeParser(1082, (v) => v);
  await c.query(`DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; END $$;`);
  await c.query('CREATE TABLE public.rora (id bigint PRIMARY KEY)');
  for (const f of ['2026-09-06_legal_assent_authority.sql', '2026-09-06_legal_catalog_seed.sql', '2026-09-09_legal_upcoming_notice.sql']) await c.query(sqlFile(f));
  if (stepL) await c.query(STEP_L);
  if (stepL && stepL10) await c.query(STEP_L10);
  if (stepL && stepL10 && stepL11) await c.query(STEP_L11);
  if (stepL && stepL10 && stepL11 && stepL12) await c.query(STEP_L12);
  if (stepL && stepL10 && stepL11 && stepL12 && stepL13) await c.query(STEP_L13);
  if (stepL && stepL10 && stepL11 && stepL12 && stepL13 && stepL14) await c.query(STEP_L14);
  return c;
}
const record = async (c) => (await c.query('SELECT terms_id,privacy_id,notice_path,notice_interval_days,published_at,notified_at,effective_date FROM public.legal_upcoming_notice WHERE singleton')).rows[0];
const sameEvents = (r) => r.notice_path === '/legal/upcoming' && r.notice_interval_days === 31 && new Date(r.published_at).toISOString() === PUBLISHED
  && new Date(r.notified_at).toISOString() === NOTIFIED && day(r.effective_date) === '2026-12-02';
const runScript = async (c, text) => { try { await c.query(text); return null; } catch (e) { await c.query('ROLLBACK').catch(() => {}); return e.message; } };
const docCount = async (c, ids) => (await c.query('SELECT count(*)::int n FROM public.legal_documents WHERE id = ANY($1)', [Object.values(ids)])).rows[0].n;

try {
  const c = await fresh('main_proof');
  await step('baseline: the real steps L, L10, L11, L12, L13 and L14 leave the live state (r11 terms + r14 privacy, 31 days, both events, 2026-12-02); r15 row absent', async () => {
    const r = await record(c);
    must(r.terms_id === R14.terms && r.privacy_id === R14.privacy && sameEvents(r), JSON.stringify(r));
    must(await docCount(c, ONLY_R15) === 0, 'r15 present');
  });
  await step('forward applies: r11 terms + r15 privacy, with the SAME events, interval and effective date (the notice is not restarted)', async () => {
    const err = await runScript(c, FORWARD); must(!err, err);
    const r = await record(c);
    must(r.terms_id === R15.terms && r.privacy_id === R15.privacy && sameEvents(r), JSON.stringify(r));
  });
  await step('the r15 document is stored exactly (sha256 of the stored text = the column = the catalog); the r14, r11 terms, r13, r12, r11 and r10 rows are unchanged', async () => {
    const ids = [R15.privacy, ...Object.values(R14), R13.privacy, R12.privacy, R11.privacy, ...Object.values(R10)];
    const rows = (await c.query('SELECT id,sha256,content_text FROM public.legal_documents WHERE id = ANY($1)', [ids])).rows;
    must(rows.length === 8, `rows ${rows.length}`);
    for (const r of rows) {
      const h = crypto.createHash('sha256').update(r.content_text).digest('hex');
      must(h === r.sha256 && h === catalog.documents[r.id].sha256 && r.content_text === catalog.documents[r.id].contentText, r.id);
    }
  });
  await step('the date cannot be re-derived afterwards: record_legal_notice_v1 still refuses (notice_already_recorded)', async () => {
    const err = await runScript(c, `SELECT * FROM public.record_legal_notice_v1('2026-11-16T00:00:00Z','2026-11-16T00:00:00Z')`);
    must(/notice_already_recorded/.test(err || ''), String(err));
    must(sameEvents(await record(c)), 'changed');
  });
  await step('runtime identity: service_role reads the record (the public catalog route reads it this way); anon and authenticated get 42501', async () => {
    await c.query('BEGIN'); await c.query('SET LOCAL ROLE service_role');
    const r = (await c.query('SELECT terms_id,privacy_id,effective_date FROM public.legal_upcoming_notice WHERE singleton')).rows[0];
    const d = (await c.query('SELECT sha256 FROM public.legal_documents WHERE id=$1', [R15.privacy])).rows[0];
    await c.query('ROLLBACK');
    must(r.terms_id === R15.terms && r.privacy_id === R15.privacy && day(r.effective_date) === '2026-12-02', JSON.stringify(r));
    must(d?.sha256 === catalog.documents[R15.privacy].sha256, 'service_role document read');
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
  await step('rollback points back at the r11 terms + r14 privacy pair with the same events and date; the r15 row stays (append-only)', async () => {
    const err = await runScript(c, ROLLBACK); must(!err, err);
    const r = await record(c);
    must(r.terms_id === R14.terms && r.privacy_id === R14.privacy && sameEvents(r), JSON.stringify(r));
    must(await docCount(c, ONLY_R15) === 1, 'documents');
  });
  await step('rollback re-run refuses (notice_record_not_r15); forward after rollback applies again (row already present)', async () => {
    const err = await runScript(c, ROLLBACK); must(/notice_record_not_r15/.test(err || ''), String(err));
    const again = await runScript(c, FORWARD); must(!again, again);
    const r = await record(c); must(r.privacy_id === R15.privacy && r.terms_id === R15.terms && sameEvents(r), JSON.stringify(r));
  });
  await c.end();
  await step('negative control: at the step-L13 state (r10 terms + r13 privacy, before L14) the forward step refuses and writes nothing', async () => {
    const d = await fresh('before_l14', { stepL14: false });
    const before = await record(d); const err = await runScript(d, FORWARD);
    must(before.privacy_id === R13.privacy && before.terms_id === R13.terms, JSON.stringify(before));
    must(/notice_record_drift/.test(err || ''), String(err)); must(JSON.stringify(await record(d)) === JSON.stringify(before), 'changed');
    must(await docCount(d, ONLY_R15) === 0, 'r15 row written');
    await d.end();
  });
  await step('negative control: before step L (r5/r6, no events) the forward step refuses and writes nothing', async () => {
    const d = await fresh('before_step_l', { stepL: false });
    const before = await record(d); const err = await runScript(d, FORWARD);
    must(/notice_record_drift/.test(err || ''), String(err)); must(JSON.stringify(await record(d)) === JSON.stringify(before), 'changed');
    must(await docCount(d, ONLY_R15) === 0, 'r15 row written');
    await d.end();
  });
  await step('an r15 id already present with different text refuses (immutable_policy_drift); the record is untouched', async () => {
    const d = await fresh('drift_proof');
    const t = catalog.documents[R15.privacy];
    await d.query('INSERT INTO public.legal_documents(id,kind,version,sha256,content_text) VALUES($1,$2,$3,$4,$5)', [t.id, t.kind, t.version, t.sha256, '{"tampered":true}']);
    const before = await record(d); const err = await runScript(d, FORWARD);
    must(/immutable_policy_drift/.test(err || ''), String(err)); must(JSON.stringify(await record(d)) === JSON.stringify(before), 'changed');
    await d.end();
  });
} finally {
  await box.stop();
}
console.log(`${results.length - failures}/${results.length} checks passed (disposable postgres:17; real legal migrations + real steps L, L10, L11, L12, L13 and L14 as the live baseline)`);
process.exitCode = failures ? 1 : 0;
