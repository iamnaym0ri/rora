import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
const root = new URL('../../../../', import.meta.url);
const require = createRequire(new URL('backend-logic/package.json', root));
const env = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const target = new URL(env.DATABASE_URL);
if (target.hostname !== 'rora-data-vps.tail3e8e6b.ts.net' || target.pathname !== '/postgres') throw new Error('unexpected_target');
const db = new (require('pg').Client)({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 10000,
  application_name: 'rora_cache_ledger_readonly' });
const report = { observedAt: new Date().toISOString(), readOnly: true, queryLimit: 100 };
try {
  await db.connect();
  await db.query("BEGIN READ ONLY; SET LOCAL statement_timeout='15s'");
  report.identity = (await db.query('SELECT current_database() database,current_user actor')).rows[0];
  report.migrations = (await db.query('SELECT id,sha256,applied_at FROM rora_legal_migrations ORDER BY id LIMIT 100')).rows;
  if (report.migrations.length === 100) throw new Error('ledger_requires_next_page');
  report.allAppliedHashesMatch = report.migrations.every(row => createHash('sha256')
    .update(fs.readFileSync(new URL('backend-logic/scripts/sql/' + row.id.split(':')[2], root))).digest('hex') === row.sha256);
  report.functions = (await db.query("SELECT to_regprocedure('public.media_public_cache_window_v2(uuid)') review_window,to_regprocedure('public.authorize_owned_media_v3(uuid,bigint)') authorizer_v3,to_regclass('public.media_storage_fences') fences")).rows[0];
  report.selected = (await db.query('SELECT terms_id,privacy_id FROM legal_current_documents LIMIT 1')).rows[0];
  await db.query('COMMIT');
  if (!report.allAppliedHashesMatch) throw new Error('applied_identity_mismatch');
} finally {
  await db.end();
  fs.writeFileSync(new URL('../public-cache-ledger-current.json', import.meta.url), JSON.stringify(report, null, 2)+'\n');
}
process.stdout.write(JSON.stringify({ observedAt: report.observedAt, applied: report.migrations.length,
  allAppliedHashesMatch: report.allAppliedHashesMatch, functions: report.functions })+'\n');
