// Coordinated deployment only. Never run merely because preparation is applied.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import pg from 'pg';
import dotenv from 'dotenv';
import { assertLegalReleaseReady } from '../../shared/legal/releaseGuard.mjs';
import { applyMigration } from './applyLegalMigration.mjs';
const root=new URL('../../',import.meta.url);
const opts=Object.fromEntries(process.argv.slice(2).map(arg=>{const i=arg.indexOf('=');return[arg.slice(2,i),arg.slice(i+1)];}));
async function main(){
 const release=assertLegalReleaseReady({verifySources:true});
 if(opts.target!=='production'||opts['transition-window']!=='controlled'||!path.isAbsolute(opts['env-file']||'')||!path.isAbsolute(opts.receipt||''))throw new Error('controlled_production_transition_and_absolute_paths_required');
 if(fs.existsSync(opts.receipt))throw new Error('receipt_already_exists');
 const env=dotenv.parse(fs.readFileSync(opts['env-file']));const url=new URL(env.DATABASE_URL);
 if(url.hostname!=='rora-data-vps.tail3e8e6b.ts.net'||url.pathname!=='/postgres')throw new Error('unexpected_production_target');
 const plan=JSON.parse(fs.readFileSync(new URL('docs/reports/legal-release-execution-2026-09-07/migration-phases.json',root)));
 const artifactRoot=new URL('docs/reports/legal-completion-2026-09-06/refinement/release/',root);
 const manifest=JSON.parse(fs.readFileSync(new URL('manifest.json',artifactRoot)));
 if(!manifest.activationAllowed||JSON.stringify(manifest.intendedSelection)!==JSON.stringify(release.intendedSelection)||manifest.effectiveDate!==release.effectiveDate)throw new Error('release_artifact_mismatch');
 const source=fs.readFileSync(new URL('activate.sql',artifactRoot),'utf8'),hash=createHash('sha256').update(source).digest('hex');
 if(hash!==manifest.files['activate.sql'])throw new Error('activation_artifact_changed');
 const db=new pg.Client({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000,application_name:'rora_legal_catalog_activation'});
 const receipt={startedAt:new Date().toISOString(),target:url.hostname,selection:release.intendedSelection,activationSqlSha256:hash};
 try{
  await db.connect();const identity=(await db.query("SELECT current_database() db,current_user actor,current_setting('server_version') version")).rows[0];
  if(identity.db!=='postgres'||identity.actor!=='postgres'||!identity.version.startsWith('17.6'))throw new Error('database_identity_changed_rehearsal_required');
  const ledger=new Map((await db.query('SELECT id,sha256 FROM rora_legal_migrations')).rows.map(r=>[r.id,r.sha256]));
  for(const [file,expected] of Object.entries(plan.transitionHashes))if(ledger.get(`2026-09-07:transition:${file}`)!==expected)throw new Error('transition_incomplete_or_changed');
  receipt.result=await applyMigration(db,{id:`2026-09-07:policy:${hash}`,source,expectedHash:hash});
  receipt.selected=(await db.query('SELECT terms_id,privacy_id FROM legal_current_documents WHERE singleton')).rows[0];
  receipt.completedAt=new Date().toISOString();
 }catch(error){receipt.error=error.code||error.message;throw error;}
 finally{await db.end();fs.writeFileSync(opts.receipt,JSON.stringify(receipt,null,2)+'\n',{mode:0o600,flag:'wx'});}
 process.stdout.write(JSON.stringify(receipt)+'\n');
}
main().catch(error=>{process.stderr.write(JSON.stringify({error:error.code||error.message})+'\n');process.exitCode=1;});
