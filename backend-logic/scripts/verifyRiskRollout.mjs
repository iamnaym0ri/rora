// One release entry point. Default: read-only. No publication, messages or user mutation.
import dotenv from 'dotenv';import fs from 'node:fs';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';import path from 'node:path';import {fileURLToPath} from 'node:url';
import {changes,openRiskDatabase} from './repairRiskContracts.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url)),reportDir=path.join(root,'docs/reports/risk-remediation-2026-09-12');
const options=Object.fromEntries(process.argv.slice(2).map(arg=>{const [key,...value]=arg.replace(/^--/,'').split('=');return[key,value.join('=')||true];}));
const expected=options['expected-commit']||execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();if(!/^[a-f0-9]{40}$/.test(expected))throw Error('full_reviewed_commit_required');
const checks=[];const add=(name,pass,evidence)=>checks.push({name,pass,evidence});
const request=async route=>{const response=await fetch('https://api.rorasocial.com'+route,{signal:AbortSignal.timeout(15000),redirect:'manual'});return{response,body:await response.json().catch(()=>null)};};
async function snapshot(db){return(await db.query("SELECT name,last_started_at,last_succeeded_at,next_due_at,first_failed_at,error_code,runs FROM essential_worker_state ORDER BY name")).rows;}
async function main(){
 if(options['policy-input']){const {runRiskPolicyOperation}=await import('./riskPolicyRelease.mjs');const result=await runRiskPolicyOperation(path.resolve(String(options['policy-input'])));process.stdout.write(JSON.stringify(result)+'\n');return;}
 const db=await openRiskDatabase();try{
  await db.query("SET statement_timeout='15s';SET lock_timeout='5s';SET default_transaction_read_only=on");
  const hub=(await db.query("SELECT sha256 FROM rora_legal_migrations WHERE id='2026-09-12:hub-and-discord-contracts-v1'")).rows[0];add('prior_hub_disconnect_ledger',hub?.sha256==='0fda9c206a75b22ca074b8247bed56cb0f6d4e7dfd559d49ba8208d1a12da660');
  const ledger=(await db.query("SELECT id,sha256,applied_at FROM rora_legal_migrations WHERE id LIKE '2026-09-12:risk-%' ORDER BY id")).rows;
  for(const [key,sql] of Object.entries(changes)){const id=`2026-09-12:risk-${key.toLowerCase()}-v1`,row=ledger.find(x=>x.id===id);add(id,row?.sha256===createHash('sha256').update(sql).digest('hex'),row||{state:'missing'});}
  const privacyTables=['essential_worker_state','privacy_choices','learning_cleanup_state','safety_media_holds'];
  for(const table of privacyTables){const row=(await db.query("SELECT relrowsecurity AS rls,has_table_privilege('anon',$1,'SELECT') anonymous,has_table_privilege('authenticated',$1,'SELECT') authenticated FROM pg_class WHERE oid=$1::regclass",[table])).rows[0];add(table+'_private',row?.rls&&!row.anonymous&&!row.authenticated,row);}
  const legal=(await db.query('SELECT terms_id,privacy_id FROM legal_current_documents WHERE singleton')).rows[0],catalog=JSON.parse(fs.readFileSync(path.join(root,'shared/legal/catalog.json'))),release=JSON.parse(fs.readFileSync(path.join(root,'shared/legal/release.json')));
  add('selected_documents_match_source',legal.terms_id===catalog.current.terms&&legal.privacy_id===catalog.current.privacy,{selected:legal,activationAllowed:release.activationAllowed,effectiveDate:release.effectiveDate});
  const notice=(await db.query('SELECT terms_id,privacy_id,published_at,notified_at,effective_date FROM legal_upcoming_notice WHERE singleton')).rows[0];add('notice_timeline_observed',true,notice);
  const health=await request('/health');add('reviewed_backend_serving',health.response.ok&&health.body?.deployedSha===expected,{expected,observed:health.body?.deployedSha});
  for(const route of ['/verses/preview/rora-risk-nonexistent-check','/verses/resolve/rora-risk-nonexistent-check']){const {response}=await request(route);add('preview_cache_'+route,response.status===404&&/no-store/.test(response.headers.get('cache-control')||'')&&!['HIT','STALE','UPDATING'].includes(response.headers.get('cf-cache-status')),{status:response.status,cacheControl:response.headers.get('cache-control'),edge:response.headers.get('cf-cache-status')});}
  const env=dotenv.parse(fs.readFileSync(path.join(root,'backend-logic/.env')));
  if(env.RORA_RELEASE_TOKEN){
   const response=await fetch('https://api.cloudflare.com/client/v4/zones/d1343ab529fc97ee0f1281eca178a637/rulesets/phases/http_request_cache_settings/entrypoint',{headers:{Authorization:'Bearer '+env.RORA_RELEASE_TOKEN},signal:AbortSignal.timeout(15000)});
   const body=await response.json(),rules=(body.result?.rules||[]).filter(r=>r.enabled);
   add('api_cache_bypass_preserves_media',body.success===true&&rules.length===2&&rules[0].action_parameters?.cache===false&&rules[0].expression==='(http.host eq "api.rorasocial.com")'&&rules[1].action_parameters?.cache===true&&rules[1].expression.includes('/media/v1/o/')&&rules[1].action_parameters?.edge_ttl?.mode==='respect_origin',{status:response.status,ruleCount:rules.length});
  }else add('api_cache_bypass_preserves_media',false,{state:'release_rule_read_credential_unavailable'});
  const before=await snapshot(db);const names=['legal_expired_records','signup_eligibility','reviewed_admin_records','closed_rights_records','audience_snapshots','safety_media_holds','account_deletion','blocked_calls','learning_cleanup'];
  for(const name of names){const row=before.find(x=>x.name==='essential.'+name);add('worker_'+name,!!row?.last_succeeded_at&&Date.now()-Date.parse(row.last_succeeded_at)<180000&&!row.first_failed_at,row||{state:'not_observed'});}
  const cleanup=(await db.query('SELECT count(*) FILTER(WHERE pending)::int pending,count(*) FILTER(WHERE first_failed_at IS NOT NULL)::int failed FROM learning_cleanup_state')).rows[0];add('learning_cleanup_clear',!cleanup.pending&&!cleanup.failed,cleanup);
  const seconds=Number(options['observe-seconds']||0);if(seconds){if(seconds<130||seconds>300)throw Error('observe_seconds_must_be_130_to_300');process.stdout.write(JSON.stringify({state:'observing_scheduled_workers',seconds})+'\n');for(let elapsed=0;elapsed<seconds;elapsed+=15)await new Promise(r=>setTimeout(r,Math.min(15,seconds-elapsed)*1000));const after=await snapshot(db);for(const name of names){const key='essential.'+name,a=before.find(x=>x.name===key),b=after.find(x=>x.name===key);add('two_scheduled_ticks_'+name,!!a&&!!b&&Number(b.runs)-Number(a.runs)>=2&&Date.parse(b.last_succeeded_at)>Date.parse(a.last_succeeded_at)&&!b.first_failed_at,{before:a,after:b});}}
  // Real OAuth/browser receipts require an owner-controlled test identity. They
  // never become "passed" from deployment health or mocked HTTP tests alone.
  if(options['browser-receipt']){const p=path.resolve(String(options['browser-receipt']));if(p.startsWith(root+path.sep))throw Error('private_browser_receipt_required');const info=fs.lstatSync(p);if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o077))throw Error('private_0600_browser_receipt_required');const r=JSON.parse(fs.readFileSync(p));add('owner_test_account_browser',r.deployedSha===expected&&r.environment==='production'&&r.syntheticAccounts===true&&['hub','accountSwitch','discordBasic','discordImport','discordPartial','discordUnlinkReconnect','privatePreview','blockMatrix','teenChoice','uploadRemoval','frontendCommit','workerCommits'].every(k=>r.checks?.[k]===true),{deployedSha:r.deployedSha,checks:r.checks});}else add('owner_test_account_browser',false,{state:'awaiting_authorized_test_account_interaction',template:'browser-receipt.example.json'});
 }finally{await db.end();}
 const result={observedAt:new Date().toISOString(),expectedCommit:expected,mode:'read_only',passed:checks.filter(x=>x.pass).length,failed:checks.filter(x=>!x.pass).length,checks};
 if(options.output){const output=path.resolve(String(options.output));if(!output.startsWith(reportDir+path.sep))throw Error('report_output_required');fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');}
 process.stdout.write(JSON.stringify(result,null,2)+'\n');process.exitCode=result.failed?1:0;
}
main().catch(error=>{process.stderr.write(JSON.stringify({code:error.code||error.message,state:'verification_incomplete'})+'\n');process.exitCode=1;});
