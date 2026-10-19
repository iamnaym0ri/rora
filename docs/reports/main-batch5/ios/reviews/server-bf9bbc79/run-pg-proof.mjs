// macOS review fallback: original seven SQL checks, only the disposable-cluster
// bootstrap replaced. PostgreSQL version is printed; this is not production.
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import net from 'node:net';
const source = path.resolve(process.argv[2]);
assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: source, encoding: 'utf8' }).trim(), 'bf9bbc795d5a92be0d9eaa59d7c57f0f16b64b16');
const backend = path.join(source, 'backend-logic');
const { default: EmbeddedPostgres } = await import(pathToFileURL(path.join(backend, 'node_modules/embedded-postgres/dist/index.js')));
const temp = mkdtempSync(path.join(tmpdir(), 'b5-review-pg-'));
const socket = net.createServer();
await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
const port = socket.address().port;
await new Promise(resolve => socket.close(resolve));
const cluster = new EmbeddedPostgres({ databaseDir: path.join(temp, 'db'), port, user: 'postgres', password: 'disposable-fixture',
  persistent: false, createPostgresUser: false, postgresFlags: ['-h', '127.0.0.1'], onLog: () => {}, onError: () => {} });
const generated = path.join(backend, '.imac-review-pg');
let started = false;
let generatedCreated = false;
try {
  await cluster.initialise(); await cluster.start(); started = true;
  const query = async (sql, values) => {
    const client = cluster.getPgClient(); await client.connect();
    try { return await client.query(sql, values); } finally { await client.end(); }
  };
  process.stdout.write(`${(await query('SELECT version() v')).rows[0].v}\n`);
  globalThis.__b5DisposableDb = { query, stop() {} };
  mkdirSync(generated);
  generatedCreated = true;
  const proof = readFileSync(path.join(backend, 'tests/mainBatch5ReportReasons.pgproof.mjs'), 'utf8')
    .replace("import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';", 'const startDisposablePostgres = async () => globalThis.__b5DisposableDb;');
  writeFileSync(path.join(generated, 'proof.mjs'), proof);
  await import(pathToFileURL(path.join(generated, 'proof.mjs')));
  // Inspect the actual transaction lock, stopping before COMMIT only to
  // observe it. Roll back this extra rehearsal unconditionally.
  const client = cluster.getPgClient(); await client.connect();
  try {
    const sql = readFileSync(path.join(backend, 'scripts/sql/MAIN_B5_2026-10-17_report_reason_categories.sql'), 'utf8');
    await client.query(sql.replace(/COMMIT;\s*$/, ''));
    const held = await client.query("SELECT mode FROM pg_locks WHERE pid = pg_backend_pid() AND relation = 'public.content_reports'::regclass AND granted ORDER BY mode");
    assert(held.rows.some(r => r.mode === 'AccessExclusiveLock'));
    process.stdout.write(`LOCK OBSERVATION before COMMIT: ${held.rows.map(r => r.mode).join(', ')}\n`);
  } finally { await client.query('ROLLBACK'); await client.end(); }
} finally {
  delete globalThis.__b5DisposableDb;
  if (started) await cluster.stop();
  if (generatedCreated) rmSync(generated, { recursive: true, force: true });
  rmSync(temp, { recursive: true, force: true });
}
