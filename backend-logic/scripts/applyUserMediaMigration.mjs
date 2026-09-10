import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import dotenv from 'dotenv';
import { applyMigration } from './applyLegalMigration.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url));
async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map(value => { const i = value.indexOf('='); return [value.slice(2, i), value.slice(i + 1)]; }));
  if (!['production','rehearsal'].includes(args.target) || !path.isAbsolute(args['env-file'] || '') || !path.isAbsolute(args.receipt || '')) throw new Error('explicit_target_env_receipt_required');
  const env = dotenv.parse(fs.readFileSync(args['env-file'])), url = new URL(env.DATABASE_URL);
  if (args.target === 'production' && (url.hostname !== 'rora-data-vps.tail3e8e6b.ts.net' || url.pathname !== '/postgres')) throw new Error('unexpected_production_target');
  if (args.target === 'rehearsal' && (url.pathname !== '/rora_user_media_proof_20260910' || !['127.0.0.1','172.20.0.3'].includes(url.hostname))) throw new Error('unexpected_rehearsal_target');
  const plan = JSON.parse(fs.readFileSync(path.join(root, 'docs/reports/user-media-copyright-2026-09-10/migrations.json')));
  const db = new pg.Client({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 10000, application_name: 'rora_user_media_migration' });
  const receipt = { observedAt: new Date().toISOString(), target: args.target, results: [] };
  try {
    await db.connect();
    // Existing runner checks the immutable identity/hash under its advisory lock.
    for (const entry of plan) receipt.results.push(await applyMigration(db, { id: entry.id, expectedHash: entry.sha256, source: fs.readFileSync(path.join(root, entry.file), 'utf8') }));
    receipt.state = 'committed';
  } catch (error) { receipt.state = 'failed'; receipt.code = error.code || error.message; throw error; }
  finally { await db.end(); fs.writeFileSync(args.receipt, JSON.stringify(receipt, null, 2) + '\n', { mode: 0o600 }); }
}
main().catch(error => { process.stderr.write(JSON.stringify({ code: error.code || error.message }) + '\n'); process.exitCode = 1; });
