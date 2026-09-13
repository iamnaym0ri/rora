// Actual full-schema dump + restore, entirely synthetic, unpublished containers.
import assert from 'node:assert/strict';import fs from 'node:fs/promises';import path from 'node:path';import os from 'node:os';import {execFileSync} from 'node:child_process';import pg from 'pg';
import {snapshotHash} from '../shared/restorePrivacy.js';import {importQuarantinedStorage} from '../../infra/vps/import-storage.mjs';
const inspect=name=>JSON.parse(execFileSync('docker',['inspect',name],{encoding:'utf8'}))[0];
const ip=name=>Object.values(inspect(name).NetworkSettings.Networks)[0].IPAddress;
const source=new pg.Client({host:ip('rora-legal-rehearsal-20260907'),user:'postgres',password:'synthetic-local-rehearsal',database:'legal_full_schema'});
const root=new URL('../../',import.meta.url);const dir=await fs.mkdtemp(path.join(os.tmpdir(),'rora-quarantine-proof-'));
const database='rora_restore_legal_proof_'+Date.now();
const actor='eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee';let note;const checks=[];let target;
try{await source.connect();
 await source.query("INSERT INTO rora(id,username,email,name,password,birth_date) SELECT i,'restore-fixture-'||i,'restore-'||i||'@example.test','Synthetic restore','synthetic','2000-01-01' FROM generate_series(88997,88999) i");
 await source.query("INSERT INTO privileged_accounts(id,username,password_hash,totp_secret,tier) VALUES($1,'restore-fixture-operator','synthetic','synthetic','root')",[actor]);
 note=(await source.query("INSERT INTO user_case_notes(user_id,author_account_id,author_username,author_tier,body) VALUES(88997,$1,'restore-fixture-operator','root','OUTDATED PRIVATE DETAIL') RETURNING id",[actor])).rows[0].id;
 await source.query("INSERT INTO session(sid,sess,expire) VALUES('restore-fixture-session','{\"user\":{\"id\":88997},\"cookie\":\"synthetic\"}',now()+interval '1 day')");
 await source.query("INSERT INTO legal_closed_rights_records(case_id,received_at,closed_at,outcome,basis_reference,preservation_review_reference,response_reference,minimized_reference,review_due_at,expires_at) VALUES('ddddeeee-eeee-4eee-eeee-eeeeeeeeeeee',now()-interval '2 days',now()-interval '1 day','fulfilled','synthetic:old','synthetic:preservation','synthetic:reply','synthetic:minimized',now()+interval '29 days',now()+interval '89 days')");
 // Dump source schema and synthetic rows. NEVER production data.
 const dump=execFileSync('docker',['exec','rora-legal-rehearsal-20260907','pg_dump','-U','supabase_admin','-d','legal_full_schema','-Fc'],{maxBuffer:32*1024*1024});
 await fs.writeFile(path.join(dir,'synthetic.dump'),dump,{mode:0o600});
 const now=new Date(),later=new Date(+now+86400000).toISOString();
 await source.query("UPDATE user_case_notes SET body='Corrected reviewed information' WHERE id=$1",[note]);
 const latest=(await source.query('SELECT to_jsonb(n) record FROM user_case_notes n WHERE id=$1',[note])).rows[0].record;
 const hash=(await source.query("SELECT admin_record_hash_v1('note',$1) hash",[String(note)])).rows[0].hash;
 const c={record_kind:'note',record_key:String(note),subject_ids:[88997],state:'cleared',purpose:'rights_compliance',assessment_reference:'synthetic:correction',content_hash:hash,erasure_clearances:{},reviewed_at:now.toISOString(),review_due_at:later,expires_at:later,hold_reference:null,hold_until:null,hold_review_at:null};
 const snapshot={schema:3,currentControls:[],verseStates:[],closedRightsRecords:[],capturedAt:now.toISOString(),authorityReference:'synthetic:fresh-source-after-backup',
  accounts:(await source.query('SELECT id,account_is_hidden(id) hidden FROM rora WHERE id<>88998')).rows.map(a=>({...a,hidden:a.hidden||Number(a.id)===88999})),
  removedMedia:[{bucket:'restore-proof',object_key:'removed.png',request_id:991,removed_at:now.toISOString(),review_after:later}],
  liveObjects:[{bucket:'restore-proof',object_key:'kept.png'}],adminControls:[c],reviewedRecords:[{kind:'note',key:String(note),record:latest}]};
 await source.query("DELETE FROM legal_closed_rights_records WHERE case_id='ddddeeee-eeee-4eee-eeee-eeeeeeeeeeee'");
 const raw=JSON.stringify(snapshot);await fs.writeFile(path.join(dir,'authority.json'),raw,{mode:0o600});
 const receipt=path.join(dir,'receipt.json');
 const command=['backend-logic/scripts/restoreQuarantine.mjs','--container=rora-legal-restore-20260907','--database='+database,'--dump='+path.join(dir,'synthetic.dump'),
  '--roles=/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/production-roles.sql','--authority='+path.join(dir,'authority.json'),'--authority-sha='+snapshotHash(raw),'--receipt='+receipt];
 execFileSync(process.execPath,command,{cwd:root,env:{...process.env,NODE_ENV:'production',RORA_RESTORE_PASSWORD:'synthetic-restore-rehearsal'},stdio:['ignore','pipe','pipe'],timeout:60000});
 const proof=JSON.parse(await fs.readFile(receipt,'utf8'));assert.equal(proof.state,'quarantine_only');
 target=new pg.Client({host:ip('rora-legal-restore-20260907'),user:'postgres',password:'synthetic-restore-rehearsal',database});await target.connect();
 assert.equal((await target.query("SELECT body FROM user_case_notes WHERE id=$1",[note])).rows[0].body,'Corrected reviewed information');
 assert.equal((await target.query('SELECT account_is_hidden(88998) hidden')).rows[0].hidden,true);assert.equal((await target.query('SELECT account_is_hidden(88999) hidden')).rows[0].hidden,true);
 assert.equal((await target.query('SELECT count(*)::int n FROM session')).rows[0].n,0);assert.equal((await target.query('SELECT count(*)::int n FROM storage.buckets WHERE public')).rows[0].n,0);
 checks.push('real full-schema restore reapplies absent/restricted accounts, corrected text, private buckets and token invalidation');
 assert.throws(()=>execFileSync(process.execPath,command,{cwd:root,env:{...process.env,NODE_ENV:'production',RORA_RESTORE_PASSWORD:'synthetic-restore-rehearsal'},stdio:['ignore','pipe','pipe']}));checks.push('existing target cannot be overwritten');
 const storage=path.join(dir,'storage');await fs.mkdir(path.join(storage,'objects','restore-proof'),{recursive:true});const bytes=Buffer.from('synthetic kept bytes');
 await fs.writeFile(path.join(storage,'objects','restore-proof','kept.png'),bytes);await fs.writeFile(path.join(storage,'storage-manifest.json'),JSON.stringify({buckets:[{id:'restore-proof',public:true,objects:[{key:'kept.png',sha256:snapshotHash(bytes)},{key:'removed.png',sha256:'irrelevant'},{key:'unknown.png',sha256:'irrelevant'}]}]}));
 assert.equal((await target.query('SELECT count(*)::int n FROM legal_closed_rights_records')).rows[0].n,0);checks.push('fresh minimal rights index prevents an early-removed closed record returning from backup');
 const calls=[];const request=async(endpoint,method='GET',body)=>{calls.push({endpoint,method,body});if(endpoint==='/bucket'&&method==='GET')return[];if(endpoint==='/bucket/restore-proof')return{public:false};return{};};
 const result=await importQuarantinedStorage({directory:storage,snapshot,request});assert.equal(result.uploaded,1);assert.equal(result.excludedRemoved,1);assert.equal(result.excludedAbsent,1);assert.ok(calls.filter(c=>c.method==='POST'&&c.endpoint==='/bucket').every(c=>c.body.public===false));
 assert.equal(calls.filter(c=>c.endpoint.startsWith('/object/')).length,1);checks.push('synthetic Storage adapter excludes removed/unknown bytes and forces private recovery');
 await assert.rejects(importQuarantinedStorage({directory:storage,snapshot:{...snapshot,capturedAt:new Date(+now-7200000).toISOString()},request}),/fresh_restore_authority_required/);checks.push('expired authority cannot authorize a restore');
} catch(error){if(error.stdout)process.stderr.write(error.stdout);if(error.stderr)process.stderr.write(error.stderr);throw error;}
finally{
 if(target)await target.end();
 await source.query("DELETE FROM legal_closed_rights_records WHERE case_id='ddddeeee-eeee-4eee-eeee-eeeeeeeeeeee'");
 if(note)await source.query('DELETE FROM user_case_notes WHERE id=$1',[note]);await source.query("DELETE FROM session WHERE sid='restore-fixture-session'");await source.query('DELETE FROM privileged_accounts WHERE id=$1',[actor]);await source.query('DELETE FROM rora WHERE id BETWEEN 88997 AND 88999');await source.end();
 // The restored disposable DB remains private for inspection; source fixtures
 // and temporary artifact/key material are removed. No production restore.
 await fs.rm(dir,{recursive:true,force:true});
 await fs.writeFile(new URL('../../docs/reports/legal-release-execution-2026-09-07/restore-quarantine-proof.json',import.meta.url),JSON.stringify({environment:'two unpublished internal containers, actual full schema with synthetic records; Storage adapter synthetic',checks},null,2)+'\n');
}
process.stdout.write(`${checks.length} quarantine restoration checks passed\n`);
