// Release 2.2.13 server-verify-release (server-mwa4mynu-vtp8b): the readiness snapshot's database facts. Audit role
// only (rora_audit_ro), one REPEATABLE READ READ ONLY transaction, rolled back; sizes and aggregate counts only, no row.
import fs from 'node:fs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const {withReadOnly} = await import('../catalog/ro-client.mjs');
const queries = [];
const res = await withReadOnly(async (q) => {
  const run = async (label, sql) => { queries.push({label, sql}); const r = await q(label, sql); return r.ok ? r.rows : {error: r.code}; };
  return {
    databaseBytes: await run('database size', `SELECT pg_database_size(current_database())::bigint AS bytes`),
    maxConnections: await run('max_connections', `SELECT current_setting('max_connections') AS v`),
    connectionsNow: await run('connections now (count only)', `SELECT count(*)::int n FROM pg_stat_activity`),
    pgVersion: await run('server version', `SELECT current_setting('server_version') AS v`),
    accounts: await run('accounts (rora rows)', `SELECT sweep_audit.row_count('public.rora') AS n`),
    accountsCreated30d: await run('accounts created in the last 30 days', `SELECT sweep_audit.row_count('public.rora','created_at', now() - interval '30 days') AS n`),
    storageObjects: await run('storage objects', `SELECT sweep_audit.row_count('storage.objects') AS n`),
    verses: await run('verses', `SELECT sweep_audit.row_count('public.verse_configs') AS n`),
  };
});
const out = {at: new Date().toISOString(), identity: res.sessionRole, readOnly: res.readOnly, queries, result: res.result};
fs.writeFileSync(new URL('readiness.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
console.log(JSON.stringify({identity: out.identity, readOnly: out.readOnly, result: out.result}));
