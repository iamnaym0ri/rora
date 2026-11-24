// 2.2.19z, migration 68: the uptime monitor's tables and functions, on a disposable PostgreSQL 17. Synthetic rows only.
//   node tests/uptime2219z.pgproof.mjs        (docker, image postgres:17)
// The fixture gives anon/authenticated/service_role Supabase's default table and function privileges, so the
// migration's REVOKEs are what keeps them out.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';

const read = (name) => fs.readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), 'utf8').replace(/\r/g, '');
const M68 = read('PLATFORM_SWEEP_2026-11-23_68_uptime_monitor.sql');
const VERIFY = read('PLATFORM_SWEEP_2026-11-23_68_uptime_monitor.verify.sql');
const ROLLBACK = read('PLATFORM_SWEEP_2026-11-23_68_uptime_monitor.rollback.sql');

const db = await startDisposablePostgres('uptime-68', { image: 'postgres:17' });
let passed = 0;
const check = async (name, fn) => { await fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); };
const q = async (sql, params) => (await db.query(sql, params)).rows;
const as = async (role, sql, params) => {
  const c = new pg.Client({ connectionString: db.connectionString });
  await c.connect();
  try {
    await c.query('BEGIN'); await c.query(`SET LOCAL ROLE ${role}`);
    const rows = (await c.query(sql, params)).rows; await c.query('COMMIT'); return rows;
  } catch (error) { await c.query('ROLLBACK').catch(() => {}); throw error; } finally { await c.end(); }
};
const withNotices = async (sql) => {
  const c = new pg.Client({ connectionString: db.connectionString });
  const notices = [];
  c.on('notice', (n) => notices.push(n.message));
  await c.connect();
  try { await c.query(sql); return notices; } finally { await c.end(); }
};
const T0 = Date.parse('2026-11-23T20:00:00Z');
const at = (minutes) => new Date(T0 + minutes * 60_000).toISOString();
const rec = async (target, minutes, ok, { status = ok ? 200 : 503, ms = 120, err = ok ? null : 'http_503', test = false } = {}) =>
  (await q('SELECT public.uptime_record_check_v1($1,$2,$3,$4,$5,$6,$7) r', [target, at(minutes), ok, status, ms, err, test]))[0].r;
const due = () => q('SELECT id, kind, target, is_test, open_alert_sent FROM public.uptime_alerts_due_v1() ORDER BY id, kind');

try {
  await db.query(`CREATE ROLE service_role BYPASSRLS; CREATE ROLE anon; CREATE ROLE authenticated;
    GRANT USAGE ON SCHEMA public TO service_role, anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;`);

  await check('forward apply; a second apply is refused by its precondition', async () => {
    await db.query(M68);
    await assert.rejects(db.query(M68), /m68_precondition/);
  });

  await check('verify runs clean as service_role (RLS, grants, refusals; D-066 read of both tables and the overview)', async () => {
    const notices = await withNotices(VERIFY);
    assert.ok(notices.includes('migration_68_verify_ok'), notices.join('|'));
    assert.equal((await q("SELECT count(*)::int n FROM public.uptime_checks"))[0].n, 0, 'the verify left nothing behind');
  });

  await check('anon and authenticated cannot read, service_role cannot write or call the writers', async () => {
    await assert.rejects(as('anon', 'SELECT * FROM public.uptime_checks'), /permission denied/);
    await assert.rejects(as('authenticated', 'SELECT * FROM public.uptime_incidents'), /permission denied/);
    await assert.rejects(as('anon', 'SELECT public.uptime_overview_v1()'), /permission denied/);
    await assert.rejects(as('service_role', "INSERT INTO public.uptime_incidents (target, started_at, opened_at, first_error, last_error, failed_checks) VALUES ('api', now(), now(), 'x', 'x', 2)"), /permission denied/);
    await assert.rejects(as('service_role', "SELECT public.uptime_record_check_v1('api', now(), true, 200, 1, null, false)"), /permission denied/);
    await assert.rejects(as('service_role', 'SELECT public.uptime_prune_v1()'), /permission denied/);
    await assert.rejects(as('service_role', 'SELECT * FROM public.uptime_alerts_due_v1()'), /permission denied/);
    assert.equal((await as('service_role', 'SELECT count(*)::int n FROM public.uptime_checks'))[0].n, 0);
  });

  await check('a pass records and opens nothing; one failure opens nothing; the second in a row opens; a pass closes', async () => {
    assert.deepEqual(await rec('api', 0, true), { recorded: true, transition: null, incidentId: null });
    assert.equal((await rec('api', 1, false)).transition, null, 'one failure is not an incident');
    const opened = await rec('api', 2, false, { status: null, err: 'timeout' });
    assert.equal(opened.transition, 'opened');
    const inc = (await q('SELECT * FROM public.uptime_incidents WHERE id=$1', [opened.incidentId]))[0];
    assert.equal(inc.started_at.toISOString(), at(1), 'started at the first failure');
    assert.equal(inc.opened_at.toISOString(), at(2), 'opened at the second');
    assert.equal(inc.first_error, 'http_503'); assert.equal(inc.last_error, 'timeout'); assert.equal(inc.failed_checks, 2);
    const third = await rec('api', 3, false, { err: 'http_502', status: 502 });
    assert.deepEqual(third, { recorded: true, transition: null, incidentId: opened.incidentId });
    const closed = await rec('api', 4, true);
    assert.deepEqual(closed, { recorded: true, transition: 'closed', incidentId: opened.incidentId });
    const after = (await q('SELECT * FROM public.uptime_incidents WHERE id=$1', [opened.incidentId]))[0];
    assert.equal(after.closed_at.toISOString(), at(4)); assert.equal(after.failed_checks, 3); assert.equal(after.last_error, 'http_502');
    assert.equal((await rec('api', 5, true)).transition, null, 'a pass with nothing open moves nothing');
  });

  await check('a repeated run (same target and time) records nothing twice', async () => {
    assert.deepEqual(await rec('api', 5, false), { recorded: false, transition: null, incidentId: null });
    assert.equal((await q("SELECT count(*)::int n FROM public.uptime_checks WHERE target='api' AND checked_at=$1", [at(5)]))[0].n, 1);
  });

  await check('two failures more than 5 minutes apart are not "in a row"; fail-pass-fail opens nothing', async () => {
    assert.equal((await rec('site', 0, false)).transition, null);
    assert.equal((await rec('site', 10, false)).transition, null, 'a gap in the checker\'s own runs breaks the row');
    assert.equal((await rec('site', 11, true)).transition, null);
    assert.equal((await rec('site', 12, false)).transition, null);
    assert.equal((await rec('site', 13, true)).transition, null);
    assert.equal((await q("SELECT count(*)::int n FROM public.uptime_incidents WHERE target='site'"))[0].n, 0);
  });

  await check('at most one open incident per target, held by the database', async () => {
    await rec('app', 0, false); const o = await rec('app', 1, false);
    assert.equal(o.transition, 'opened');
    await assert.rejects(q("INSERT INTO public.uptime_incidents (target, started_at, opened_at, first_error, last_error, failed_checks) VALUES ('app', now(), now(), 'x', 'x', 2)"), /uptime_incidents_one_open/);
  });

  await check('row shape: an ok check carries no error code, a failed one always does; bad keys and codes are refused', async () => {
    await assert.rejects(q("INSERT INTO public.uptime_checks (target, checked_at, ok, error_code) VALUES ('api', now(), true, 'x')"), /uptime_checks_shape/);
    await assert.rejects(q("INSERT INTO public.uptime_checks (target, checked_at, ok) VALUES ('api', now(), false)"), /uptime_checks_shape/);
    await assert.rejects(q("INSERT INTO public.uptime_checks (target, checked_at, ok) VALUES ('API!', now(), true)"), /uptime_checks_target/);
    await assert.rejects(q("INSERT INTO public.uptime_checks (target, checked_at, ok, error_code) VALUES ('api', now(), false, 'Has Spaces')"), /uptime_checks_error_code/);
    // The function drops an error code handed in with a pass rather than failing the run.
    assert.equal((await rec('api', 30, true, { err: 'ignored' })).recorded, true);
    assert.equal((await q("SELECT error_code FROM public.uptime_checks WHERE target='api' AND checked_at=$1", [at(30)]))[0].error_code, null);
  });

  await check('owed emails: open owes "down", closed owes "back up" (even if "down" never got through); TEST owes "down" only', async () => {
    // Incidents opened in a fixed past are older than 2 days: only fresh ones are owed. Move the fixtures to now.
    await q("UPDATE public.uptime_incidents SET started_at = now() - interval '3 minutes', opened_at = now() - interval '2 minutes', closed_at = CASE WHEN closed_at IS NULL THEN NULL ELSE now() END");
    let rows = await due();
    assert.deepEqual(rows.map((r) => [r.kind, r.target, r.open_alert_sent]), [['close', 'api', false], ['open', 'app', false]]);
    const app = rows.find((r) => r.target === 'app');
    assert.equal((await q("SELECT public.uptime_mark_alert_v1($1,'open',true) r", [app.id]))[0].r, true);
    const api = rows.find((r) => r.target === 'api');
    assert.equal((await q("SELECT public.uptime_mark_alert_v1($1,'close',false) r", [api.id]))[0].r, true, 'a failed attempt is counted');
    rows = await due();
    assert.deepEqual(rows.map((r) => [r.kind, r.target]), [['close', 'api']], 'app\'s down email is no longer owed; api\'s close is retried');
    await q("SELECT public.uptime_mark_alert_v1($1,'close',true)", [api.id]);
    assert.deepEqual(await due(), []);
    await assert.rejects(q("SELECT public.uptime_mark_alert_v1(1,'other',true)"), /uptime_alert_kind_invalid/);

    // TEST target: the down email is owed and marked TEST; its close owes nothing.
    const nowMin = (Date.now() - T0) / 60_000;
    await rec('test-dryrun', nowMin - 2, false, { test: true, err: 'connect_failed', status: null });
    const t = await rec('test-dryrun', nowMin - 1, false, { test: true, err: 'connect_failed', status: null });
    assert.equal(t.transition, 'opened');
    rows = await due();
    assert.deepEqual(rows.map((r) => [r.kind, r.target, r.is_test]), [['open', 'test-dryrun', true]]);
    await q("SELECT public.uptime_mark_alert_v1($1,'open',true)", [t.incidentId]);
    assert.equal((await rec('test-dryrun', nowMin, true, { test: true })).transition, 'closed');
    assert.deepEqual(await due(), [], 'a closed TEST incident owes no email');

    // 30 failed attempts and the email is no longer retried.
    await q("UPDATE public.uptime_incidents SET alert_attempts = 30, open_alert_sent_at = NULL WHERE id = $1", [app.id]);
    assert.deepEqual(await due(), []);
  });

  await check('overview, read as service_role: targets, uptime windows with coverage, hourly and daily buckets, incidents', async () => {
    await q('TRUNCATE public.uptime_checks, public.uptime_incidents');
    const now = Date.now();
    const iso = (msAgo) => new Date(now - msAgo).toISOString();
    for (let i = 60; i >= 1; i -= 1) {
      await q('SELECT public.uptime_record_check_v1($1,$2,$3,$4,$5,$6,false)', ['api', iso(i * 60_000), i !== 10 && i !== 11, i === 10 || i === 11 ? 503 : 200, 100 + i, i === 10 || i === 11 ? 'http_503' : null]);
    }
    await q("SELECT public.uptime_record_check_v1('site', $1, true, 200, 80, null, false)", [iso(3 * 86_400_000)]);
    await q("SELECT public.uptime_record_check_v1('test-dryrun', $1, true, 200, 5, null, true)", [iso(60_000)]);
    const o = (await as('service_role', 'SELECT public.uptime_overview_v1() o'))[0].o;
    assert.deepEqual(o.targets.map((t) => [t.target, t.isTest]), [['api', false], ['site', false], ['test-dryrun', true]]);
    const api = o.targets[0];
    assert.equal(api.last.ok, true); assert.equal(api.last.latencyMs, 101);
    assert.deepEqual(api.uptime.h24, { checks: 60, okChecks: 58, minutes: 1440 });
    assert.equal(api.openIncident, null);
    assert.ok(api.latency24h.p50 >= 101 && api.latency24h.p95 <= 160);
    assert.equal(o.targets[1].uptime.h24, undefined, 'site has no check in 24 h'); assert.deepEqual(o.targets[1].uptime.d7, { checks: 1, okChecks: 1, minutes: 10080 });
    assert.ok(o.hourly.filter((h) => h.target === 'api').reduce((s, h) => s + h.checks, 0) === 60);
    assert.ok(o.daily.some((d) => d.target === 'site'));
    assert.equal(o.incidents.length, 1); assert.equal(o.incidents[0].target, 'api'); assert.ok(o.incidents[0].closedAt);
  });

  await check('prune deletes checks older than 90 days and keeps newer ones and every incident', async () => {
    await q("INSERT INTO public.uptime_checks (target, checked_at, ok) SELECT 'api', now() - interval '91 days' - make_interval(mins => g), true FROM generate_series(1, 25) g");
    await q("INSERT INTO public.uptime_checks (target, checked_at, ok) VALUES ('api', now() - interval '89 days', true)");
    const before = (await q('SELECT count(*)::int n FROM public.uptime_incidents'))[0].n;
    assert.equal((await q('SELECT public.uptime_prune_v1() n'))[0].n, 25);
    assert.equal((await q("SELECT count(*)::int n FROM public.uptime_checks WHERE checked_at < now() - interval '90 days'"))[0].n, 0);
    assert.equal((await q("SELECT count(*)::int n FROM public.uptime_checks WHERE checked_at < now() - interval '88 days'"))[0].n, 1);
    assert.equal((await q('SELECT count(*)::int n FROM public.uptime_incidents'))[0].n, before);
  });

  await check('rollback removes everything, and the forward applies again', async () => {
    const notices = await withNotices(ROLLBACK);
    assert.ok(notices.includes('m68_rollback_ok'));
    assert.equal((await q("SELECT to_regclass('public.uptime_checks') r"))[0].r, null);
    await db.query(M68);
    assert.ok((await withNotices(VERIFY)).includes('migration_68_verify_ok'));
  });
  process.stdout.write(`uptime 2.2.19z pgproof: ${passed} passed\n`);
} finally {
  db.stop();
}
