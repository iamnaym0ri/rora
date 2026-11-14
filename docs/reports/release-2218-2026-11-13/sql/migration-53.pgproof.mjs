// Proof for release 2.2.18 migration 53 (verse_persona_presence), on a disposable postgres:17 with the roles the API
// and the table API use (anon, authenticated, service_role) and a stand-in persona table. Never touches production.
//   node docs/reports/release-2218-2026-11-13/sql/migration-53.pgproof.mjs   (from the repo root; docker)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const backend = path.join(root, 'backend-logic');
const pg = createRequire(path.join(backend, 'package.json'))('pg');
const { startDisposablePostgres } = await import(pathToFileURL(path.join(backend, 'tests/helpers/disposablePostgres.mjs')).href);
const sql = (name) => fs.readFileSync(path.join(backend, 'scripts/sql', name), 'utf8');
const FORWARD = sql('PLATFORM_SWEEP_2026-11-13_53_verse_persona_presence.sql');
const VERIFY = sql('PLATFORM_SWEEP_2026-11-13_53_verse_persona_presence.verify.sql');
const ROLLBACK = sql('PLATFORM_SWEEP_2026-11-13_53_verse_persona_presence.rollback.sql');

const box = await startDisposablePostgres('migration-53', { image: 'postgres:17' });
let failures = 0;
async function step(name, run) {
  try { await run(); process.stdout.write(`PASS ${name}\n`); }
  catch (e) { failures += 1; process.stdout.write(`FAIL ${name}\n     ${e.message}\n`); }
}
const must = (cond, msg) => { if (!cond) throw new Error(msg); };
async function run(text) {
  const client = new pg.Client({ connectionString: box.connectionString });
  const notices = [];
  client.on('notice', (n) => notices.push(n.message));
  await client.connect();
  try { await client.query(text); return notices; } finally { await client.end(); }
}
async function refused(text) {
  try { await run(text); return false; } catch (e) { return /permission denied/.test(e.message); }
}

try {
  await run(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    CREATE TABLE public.verse_sub_accounts (id bigint PRIMARY KEY, user_id bigint NOT NULL);
    GRANT SELECT ON public.verse_sub_accounts TO anon, authenticated, service_role;
    -- Supabase's default privileges grant new tables to anon/authenticated; reproduce that, so the migration's
    -- REVOKE is what keeps them out.
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    INSERT INTO public.verse_sub_accounts VALUES (30, 30), (31, 31);`);

  await step('forward applies', async () => { await run(FORWARD); });
  await step('forward is re-runnable', async () => { await run(FORWARD); });
  await step('verify passes (catalog + service_role write/read + anon/authenticated refused)', async () => {
    const notices = await run(VERIFY);
    must(notices.includes('migration_53_verify_ok'), `notices: ${notices.join(' | ')}`);
  });
  await step('the verify leaves nothing behind', async () => {
    const { rows } = await box.query('SELECT count(*)::int n FROM public.verse_persona_presence');
    must(rows[0].n === 0, `rows left: ${rows[0].n}`);
  });
  await step('anon and authenticated: no read, no write (default privileges revoked)', async () => {
    must(await refused('SET ROLE anon; SELECT * FROM public.verse_persona_presence'), 'anon could read');
    must(await refused('SET ROLE authenticated; SELECT * FROM public.verse_persona_presence'), 'authenticated could read');
    must(await refused("SET ROLE authenticated; INSERT INTO public.verse_persona_presence VALUES (30, 'active', now(), now())"), 'authenticated could write');
    must(await refused("SET ROLE anon; UPDATE public.verse_persona_presence SET state = 'idle'"), 'anon could update');
  });
  await step('the API\'s upserts: active moves last_active_at, idle keeps it', async () => {
    await run(`SET ROLE service_role;
      INSERT INTO public.verse_persona_presence (subaccount_id, state, seen_at, last_active_at) VALUES (30, 'active', '2026-11-14T00:00:00Z', '2026-11-14T00:00:00Z')
        ON CONFLICT (subaccount_id) DO UPDATE SET state = excluded.state, seen_at = excluded.seen_at, last_active_at = excluded.last_active_at;
      INSERT INTO public.verse_persona_presence (subaccount_id, state, seen_at) VALUES (30, 'idle', '2026-11-14T00:05:00Z')
        ON CONFLICT (subaccount_id) DO UPDATE SET state = excluded.state, seen_at = excluded.seen_at;`);
    const { rows } = await box.query('SELECT state, seen_at, last_active_at FROM public.verse_persona_presence WHERE subaccount_id = 30');
    must(rows[0].state === 'idle' && rows[0].seen_at.toISOString() === '2026-11-14T00:05:00.000Z' && rows[0].last_active_at.toISOString() === '2026-11-14T00:00:00.000Z', JSON.stringify(rows[0]));
  });
  await step('a state other than active/idle is refused', async () => {
    let ok = false;
    try { await run("INSERT INTO public.verse_persona_presence (subaccount_id, state) VALUES (31, 'online')"); } catch (e) { ok = /verse_persona_presence_state/.test(e.message); }
    must(ok, 'unknown state accepted');
  });
  await step('a purged persona takes its presence row with it (cascade)', async () => {
    await run('DELETE FROM public.verse_sub_accounts WHERE id = 30');
    const { rows } = await box.query('SELECT count(*)::int n FROM public.verse_persona_presence WHERE subaccount_id = 30');
    must(rows[0].n === 0, 'row survived');
  });
  await step('no existing object changed: verse_sub_accounts grants as before', async () => {
    const { rows } = await box.query(`SELECT grantee, privilege_type FROM information_schema.role_table_grants WHERE table_name = 'verse_sub_accounts' AND grantee IN ('anon','authenticated') ORDER BY 1, 2`);
    must(JSON.stringify(rows) === JSON.stringify([{ grantee: 'anon', privilege_type: 'SELECT' }, { grantee: 'authenticated', privilege_type: 'SELECT' }]), JSON.stringify(rows));
  });
  await step('rollback drops the table; re-apply and verify pass again', async () => {
    await run(ROLLBACK);
    const { rows } = await box.query("SELECT to_regclass('public.verse_persona_presence') t");
    must(rows[0].t === null, 'table still there');
    await run(FORWARD);
    must((await run(VERIFY)).includes('migration_53_verify_ok'), 'verify after re-apply');
  });
} finally {
  box.stop();
}
process.stdout.write(`\n${failures ? 'FAILED' : 'OK'} migration 53 proof\n`);
process.exit(failures ? 1 : 0);
