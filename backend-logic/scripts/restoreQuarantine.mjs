import {applyMigration} from './applyLegalMigration.mjs';
// Restore only into a labelled, unpublished, internally networked container.
// No destructive overwrite, ignored pg_restore errors or production shortcut.
import fs from 'node:fs/promises';import path from 'node:path';import pg from 'pg';import {execFileSync} from 'node:child_process';
import {applyRestorePrivacyOverlay,validateRestoreSnapshot,snapshotHash} from '../shared/restorePrivacy.js';import {privateCaseDirectory} from '../shared/privacyResponse.js';import {logger} from '../shared/logger.js';
const opts=Object.fromEntries(process.argv.slice(2).map(a=>{const i=a.indexOf('=');return[a.slice(2,i),a.slice(i+1)];}));
async function main(){
 if(!/^rora_restore_[a-z0-9_]+$/.test(opts.database||'')||!opts.container||!process.env.RORA_RESTORE_PASSWORD)throw new Error('explicit_quarantine_target_required');
 for(const key of ['dump','roles','authority','receipt'])if(!path.isAbsolute(opts[key]||''))throw new Error('explicit_absolute_artifacts_required');
 const container=JSON.parse(execFileSync('docker',['inspect',opts.container],{encoding:'utf8'}))[0];
 if(container.Config.Labels?.['rora.restore']!=='quarantine'||Object.keys(container.HostConfig.PortBindings||{}).length)throw new Error('published_or_unlabelled_restore_target');
 const nets=Object.keys(container.NetworkSettings.Networks);if(!nets.length)throw new Error('internal_network_required');
 for(const net of nets){const data=JSON.parse(execFileSync('docker',['network','inspect',net],{encoding:'utf8'}))[0];if(!data.Internal)throw new Error('restore_network_has_external_egress');}
 const host=container.NetworkSettings.Networks[nets[0]].IPAddress;
 const bytes=await fs.readFile(opts.authority);if(snapshotHash(bytes)!==opts['authority-sha'])throw new Error('restore_authority_hash_mismatch');
 const snapshot=validateRestoreSnapshot(JSON.parse(bytes));
 const roles=await fs.readFile(opts.roles,'utf8');if(/\bPASSWORD\s+'/i.test(roles))throw new Error('do_not_restore_global_role_passwords');
 const safeRoles=roles.replace(/^CREATE ROLE (\w+);/gm,(_,name)=>`DO $$ BEGIN IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='${name}') THEN CREATE ROLE ${name}; END IF; END $$;`);
 const dockerPsql=(database,sql)=>execFileSync('docker',['exec','-i',opts.container,'psql','-X','-U','supabase_admin','-d',database,'-v','ON_ERROR_STOP=1','-q'],{input:sql,stdio:['pipe','pipe','pipe'],maxBuffer:16*1024*1024});
 const connection={host,user:'postgres',password:process.env.RORA_RESTORE_PASSWORD,connectionTimeoutMillis:10000};
 const admin=new pg.Client({...connection,database:'postgres'});await admin.connect();
 try{const identity=(await admin.query("SELECT current_setting('server_version') version")).rows[0];if(!identity.version.startsWith('17.6'))throw new Error('restore_version_requires_rehearsal');
  if((await admin.query('SELECT 1 FROM pg_database WHERE datname=$1',[opts.database])).rowCount)throw new Error('restore_requires_new_empty_database');
  dockerPsql('postgres',safeRoles);
  await admin.query('CREATE DATABASE '+opts.database+' WITH TEMPLATE template0 OWNER postgres');
 }finally{await admin.end();}
 const receipt={startedAt:new Date().toISOString(),container:opts.container,database:opts.database,authoritySha:snapshotHash(bytes),state:'quarantine_incomplete'};
 try{
  const dump=await fs.readFile(opts.dump);
  execFileSync('docker',['exec','-i',opts.container,'pg_restore','-U','supabase_admin','-d',opts.database,'--exit-on-error','--single-transaction'],{input:dump,stdio:['pipe','pipe','pipe'],maxBuffer:16*1024*1024});
  const db=new pg.Client({...connection,database:opts.database});await db.connect();
  try{
   const files=['2026-09-07_legal_release_prepare.sql','2026-09-07_legal_audience_controls.sql','2026-09-07_legal_admin_records.sql','2026-09-07_legal_restore_authority.sql','2026-09-07_legal_compatibility_repairs.sql','2026-09-08_legal_essential_retention.sql'];
   // These are definitions only, not activation or background execution.
   const plan=JSON.parse(await fs.readFile(new URL('../../docs/reports/legal-release-execution-2026-09-07/migration-phases.json',import.meta.url),'utf8'));
   for(const file of files){
    const prepare=file==='2026-09-07_legal_release_prepare.sql';
    await applyMigration(db,{id:`2026-09-07:${prepare?'prepare':'controls'}:${file}`,source:await fs.readFile(new URL('./sql/'+file,import.meta.url),'utf8'),expectedHash:prepare?plan.sha256:plan.controlsHashes[file]});
   }
   // Restore only the shared read restriction; actual lifecycle transition and
   // purge require the separately rehearsed deployment plan, not this importer.
   await db.query(`CREATE OR REPLACE FUNCTION public.account_is_hidden(p_user_id bigint) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
    SELECT EXISTS(SELECT 1 FROM rora WHERE id=p_user_id AND eligibility_review_required)
     OR EXISTS(SELECT 1 FROM account_deletion_requests WHERE cleanup_user_id=p_user_id AND status IN ('pending','purging'))
     OR EXISTS(SELECT 1 FROM account_erasure_ledger WHERE user_id=p_user_id)
     OR EXISTS(SELECT 1 FROM account_restore_restrictions WHERE user_id=p_user_id); $$;`);
   receipt.overlay=await applyRestorePrivacyOverlay(db,snapshot);receipt.state='quarantine_only';receipt.completedAt=new Date().toISOString();
  }finally{await db.end();}
 }catch(error){receipt.error={code:error.code||error.name};throw error;}
 finally{const dir=await privateCaseDirectory(path.dirname(opts.receipt));await fs.writeFile(path.join(dir,path.basename(opts.receipt)),JSON.stringify(receipt,null,2)+'\n',{mode:0o600,flag:'wx'});}
 logger.info({state:receipt.state,database:opts.database,context:'restoreQuarantine'},'Quarantine restoration complete; no publication or production connection permitted');
}
main().catch(error=>{logger.error({err:error,failureCode:/^[a-zA-Z0-9_]+$/.test(error.code||error.message)?(error.code||error.message):'restore_error',context:'restoreQuarantine'},'Restore failed; target remains quarantined');process.exitCode=1;});
