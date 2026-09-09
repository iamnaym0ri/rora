// Explicit database operation. Does not deploy code, activate policy, or run cleanup.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import pg from 'pg';
import dotenv from 'dotenv';
import { assertLegalArtifactIntegrity } from '../../shared/legal/releaseGuard.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const sha=s=>createHash('sha256').update(s).digest('hex');
export const transitionFiles=['account_lifecycle','content_boundaries','media_authority','purge_authority','learning_controls','assent_authority','catalog_seed','retention'].map(x=>`2026-09-06_legal_${x}.sql`).concat('2026-09-07_legal_eligibility.sql');
export const controlsFiles=['2026-09-07_legal_audience_controls.sql','2026-09-07_legal_admin_records.sql','2026-09-07_legal_restore_authority.sql','2026-09-07_legal_compatibility_repairs.sql','2026-09-08_legal_essential_retention.sql','2026-09-08_legal_media_integration.sql','2026-09-08_legal_media_legacy_context.sql','2026-09-08_legal_media_historical_alias.sql','2026-09-08_media_cache_preparation.sql'];
// The media cutover stays after the older authorizer postlude. The upcoming
// notice is additive and independent of both, so it runs last.
export const transitionPostlude=['2026-09-07_legal_admin_transition.sql','2026-09-08_legal_media_invalidation.sql','2026-09-08_legal_media_transition_postlude.sql','2026-09-08_media_cache_cutover.sql','2026-09-09_legal_upcoming_notice.sql'];
export async function applyMigration(db,{id,source,expectedHash}) {
  const hash=sha(source);
  if(hash!==expectedHash)throw new Error('migration_hash_mismatch');
  // One durable identity, one transaction, no partial migration/ledger success.
  const body=source.replace(/^BEGIN;\s*$/m,'').replace(/^COMMIT;\s*$/m,'');
  await db.query('BEGIN');
  try {
    await db.query("SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='60s'; SELECT pg_advisory_xact_lock(hashtextextended('rora-legal-schema-release',0))");
    await db.query(`CREATE TABLE IF NOT EXISTS public.rora_legal_migrations (
      id text PRIMARY KEY,sha256 text NOT NULL,applied_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      applied_by text NOT NULL DEFAULT current_user,server_version text NOT NULL DEFAULT current_setting('server_version'));
      ALTER TABLE public.rora_legal_migrations ENABLE ROW LEVEL SECURITY;
      REVOKE ALL ON public.rora_legal_migrations FROM PUBLIC,anon,authenticated,service_role;`);
    const existing=(await db.query('SELECT sha256 FROM public.rora_legal_migrations WHERE id=$1 FOR UPDATE',[id])).rows[0];
    if(existing){if(existing.sha256!==hash)throw new Error('applied_migration_changed');await db.query('COMMIT');return {id,sha256:hash,state:'already_applied'};}
    await db.query(body);
    await db.query('INSERT INTO public.rora_legal_migrations(id,sha256) VALUES($1,$2)',[id,hash]);
    await db.query("NOTIFY pgrst, 'reload schema'");
    await db.query('COMMIT');
    return {id,sha256:hash,state:'committed'};
  }catch(e){await db.query('ROLLBACK');throw e;}
}
async function main(){
 const opts=Object.fromEntries(process.argv.slice(2).map(a=>a.replace(/^--/,'').split('=')));
 if(opts.target!=='production'||!['prepare','controls','transition'].includes(opts.phase))throw new Error('Use --target=production --phase=prepare|controls|transition --env-file=/absolute/path --receipt=/absolute/path');
 if(!path.isAbsolute(opts['env-file']||'')||!path.isAbsolute(opts.receipt||''))throw new Error('explicit_absolute_paths_required');
 if(opts.phase==='transition'){
  // Schema/removal protection precedes live acceptance and policy publication.
  // Collection remains blocked by the runtime guard; activation has its own gate.
  assertLegalArtifactIntegrity();
  if(opts['transition-window']!=='controlled')throw new Error('controlled_transition_window_required');
 }
 const env=dotenv.parse(fs.readFileSync(opts['env-file']));const url=new URL(env.DATABASE_URL);
 if(url.hostname!=='rora-data-vps.tail3e8e6b.ts.net'||url.pathname!=='/postgres')throw new Error('unexpected_production_target');
 const db=new pg.Client({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000,application_name:'rora_legal_release_migration'});
 const receipt={startedAt:new Date().toISOString(),target:{hostname:url.hostname,database:'postgres'},phase:opts.phase,results:[]};
 try{await db.connect();const identity=(await db.query("SELECT current_database() db,current_user actor,current_setting('server_version') version")).rows[0];
  if(identity.db!=='postgres'||identity.actor!=='postgres'||!identity.version.startsWith('17.6'))throw new Error('database_identity_changed_rehearsal_required');
  receipt.identity=identity;
  const files=opts.phase==='prepare'?['2026-09-07_legal_release_prepare.sql']:opts.phase==='controls'?controlsFiles:[...transitionFiles,...transitionPostlude];
  const plan=JSON.parse(fs.readFileSync(path.join(root,'docs/reports/legal-release-execution-2026-09-07/migration-phases.json')));
  for(const file of files){const source=fs.readFileSync(path.join(root,'backend-logic/scripts/sql',file),'utf8');
    const expectedHash=opts.phase==='prepare'?plan.sha256:opts.phase==='controls'?plan.controlsHashes?.[file]:plan.transitionHashes?.[file];
    receipt.results.push(await applyMigration(db,{id:`2026-09-07:${opts.phase}:${file}`,source,expectedHash}));
  }
  receipt.completedAt=new Date().toISOString();
 }catch(e){receipt.error={code:e.code||e.message};throw e;}finally{await db.end();fs.writeFileSync(opts.receipt,JSON.stringify(receipt,null,2)+'\n',{mode:0o600});}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{process.stderr.write(JSON.stringify({error:e.code||e.message})+'\n');process.exitCode=1;});
