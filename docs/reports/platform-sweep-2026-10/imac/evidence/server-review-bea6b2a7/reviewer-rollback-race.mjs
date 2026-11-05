// Reviewer-only, disposable loopback PostgreSQL. Runs the exact candidate rollback
// while a service_role write is in flight. Corrected mode expects refusal from the exact new file; legacy mode is retained.
// No real credentials, production connection, account, or token value is used.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { createRequire } from 'node:module';
const source = path.resolve(process.argv[2]);
const require = createRequire(path.join(source, 'package.json'));
const pg = require('pg');
const bin = path.join(source, 'node_modules/@embedded-postgres/darwin-x64/native/bin');
const data = fs.mkdtempSync(path.resolve(source, '../../pg-rollback-race-'));
const listener = net.createServer();
await new Promise(r => listener.listen(0, '127.0.0.1', r));
const port = listener.address().port;
await new Promise(r => listener.close(r));
const migration = fs.readFileSync(path.join(source, 'scripts/sql/PLATFORM_SWEEP_2026-10-31_21_oauth_identities_apple_column.sql'), 'utf8');
const rollback = fs.readFileSync(path.join(source, 'scripts/sql/PLATFORM_SWEEP_2026-10-31_21_oauth_identities_apple_column.rollback.sql'), 'utf8');
const clients = [];
let started = false;
try {
  process.stdout.write(execFileSync(path.join(bin, 'postgres'), ['--version'], { encoding: 'utf8' }));
  execFileSync(path.join(bin, 'initdb'), ['-D', data, '-U', 'postgres', '-A', 'trust', '--no-locale', '-E', 'UTF8'], { stdio: 'pipe' });
  execFileSync(path.join(bin, 'pg_ctl'), ['-D', data, '-l', path.join(data, 'server.log'), '-o', `-h 127.0.0.1 -p ${port} -c unix_socket_directories=''`, '-w', 'start'], { stdio: 'pipe' });
  started = true;
  for (let i = 0; i < 3; i++) {
    const client = new pg.Client({ connectionString: `postgres://postgres@127.0.0.1:${port}/postgres` });
    await client.connect(); clients.push(client);
  }
  const [observer, writer, reverter] = clients;
  await observer.query(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE TABLE public.oauth_identities (id bigint PRIMARY KEY, provider text);
    ALTER TABLE public.oauth_identities ENABLE ROW LEVEL SECURITY;
    GRANT USAGE ON SCHEMA public TO service_role;
    GRANT ALL ON public.oauth_identities TO service_role;
    GRANT SELECT, MAINTAIN ON public.oauth_identities TO anon;
    GRANT SELECT, DELETE, MAINTAIN ON public.oauth_identities TO authenticated;
    INSERT INTO public.oauth_identities VALUES (1, 'apple');`);
  const pid = (await reverter.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
  for (const lockFirst of (process.argv[3] === 'fixed' ? [true] : [false, true])) {
    await observer.query(migration);
    await writer.query(`BEGIN; SET LOCAL ROLE service_role;
      UPDATE public.oauth_identities SET provider_refresh_token_enc='synthetic-fixture' WHERE id=1;`);
    // Original rollback is sent as ONE query, with no scheduling hooks or edits.
    const sql = process.argv[3] === 'fixed' ? rollback : lockFirst ? rollback.replace("SET LOCAL lock_timeout = '5s';",
      "SET LOCAL lock_timeout = '5s';\nLOCK TABLE public.oauth_identities IN ACCESS EXCLUSIVE MODE;") : rollback;
    const pending = reverter.query(sql).then(() => ({ ok: true }), e => ({ ok: false, code: e.code, refusal: /tokens are stored/.test(e.message) }));
    let blocked = false;
    for (let i = 0; i < 150; i++) {
      blocked = (await observer.query(`SELECT EXISTS (SELECT 1 FROM pg_locks
        WHERE pid=$1 AND relation='public.oauth_identities'::regclass
        AND mode='AccessExclusiveLock' AND NOT granted) AS blocked`, [pid])).rows[0].blocked;
      if (blocked) break;
      await new Promise(r => setTimeout(r, 10));
    }
    assert.equal(blocked, true, 'rollback must wait behind the runtime write');
    await writer.query('COMMIT');
    const result = await pending;
    await reverter.query('ROLLBACK');
    const columnExists = (await observer.query(`SELECT EXISTS (SELECT 1 FROM pg_attribute
      WHERE attrelid='public.oauth_identities'::regclass AND attname='provider_refresh_token_enc'
      AND NOT attisdropped) AS present`)).rows[0].present;
    if (!lockFirst) {
      assert.equal(result.ok, true);
      assert.equal(columnExists, false);
      process.stdout.write('REPRODUCED candidate: guard passed with a runtime write uncommitted; DROP waited; runtime write committed; rollback succeeded and removed the populated column.\n');
    } else {
      assert.deepEqual(result, { ok: false, code: 'P0001', refusal: true });
      assert.equal(columnExists, true);
      const retained = (await observer.query('SELECT count(*)::int AS n FROM public.oauth_identities WHERE provider_refresh_token_enc IS NOT NULL')).rows[0].n;
      assert.equal(retained, 1);
      process.stdout.write('PASS exact corrected rollback: waits for runtime write; then refuses P0001; column and one synthetic stored value retained.\n');
    }
  }
} finally {
  for (const c of clients) await c.query('ROLLBACK').catch(() => {});
  for (const c of clients) await c.end().catch(() => {});
  if (started) execFileSync(path.join(bin, 'pg_ctl'), ['-D', data, '-m', 'immediate', '-w', 'stop'], { stdio: 'pipe' });
  fs.rmSync(data, { recursive: true, force: true });
  process.stdout.write('Disposable cluster stopped and removed.\n');
}
