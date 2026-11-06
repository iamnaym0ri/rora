// Authorized operator application: same guarded psql method as releases 2.2.4/2.2.5.
// Only the exact approved, unedited transaction is executed. Never retries automatically.
import fs from 'node:fs';import crypto from 'node:crypto';import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';
import {env} from '../release-2-2-5-application/tools/db.mjs';
const dir=new URL('./',import.meta.url),file='PLATFORM_SWEEP_2026-11-06_42_canonical_actor_erasure.sql';
const src='/home/iamnaym0ri/rora-ps-release225/src/backend-logic/scripts/sql';
const hash='51fe31f5e9650c7a833bdabedd65b5d6d4ce4e50f93822ec2272b2f3be7b2269';
const rollback='8ed93aa84640d1d5c2f724d61ee4f9b1c961d070693f133c8fb7d0fe1bcd4633';
const read=n=>JSON.parse(fs.readFileSync(new URL(n,dir),'utf8'));
const save=o=>fs.writeFileSync(new URL('apply42.json',dir),JSON.stringify(o,null,2)+'\n');
assert.equal(read('source-provider-gate.json').pass,true);
assert.equal(read('source-provider-gate.json').sha,'868614a3c9e0fd38f6a840324501eeb134aa8393');
for(const n of ['catalog-before.json','subject-content-audit.json'])assert.equal(read(n).pass,true);
assert.ok(!fs.existsSync(new URL('apply42.json',dir)),'already attempted; stop for review');
const sql=fs.readFileSync(src+'/'+file,'utf8');assert.equal(crypto.createHash('sha256').update(sql).digest('hex'),hash);
assert.equal(crypto.createHash('sha256').update(fs.readFileSync(src+'/'+file.replace('.sql','.rollback.sql'))).digest('hex'),rollback);
assert.ok(/^BEGIN;$/m.test(sql)&&/^COMMIT;$/m.test(sql)&&/^SET LOCAL lock_timeout='5s';$/m.test(sql));
const at=new Date().toISOString();save({at,state:'started',sha256:hash,rollbackSha256:rollback});
const values=env();
const r=spawnSync('docker',['run','--rm','--network','host','-e','DBURL','-v',src+':/sql:ro','postgres:17','sh','-c','psql "$DBURL" -X -v ON_ERROR_STOP=1 -f /sql/'+file],{env:{...process.env,DBURL:values.DATABASE_URL},encoding:'utf8',timeout:120000,maxBuffer:2*1024*1024});
let log=(r.stdout||'')+(r.stderr||'');for(const v of Object.values(values).filter(x=>x.length>12))log=log.split(v).join('[redacted]');log=log.replace(/postgres(?:ql)?:\/\/[^\s]+/g,'[redacted connection]');
fs.writeFileSync(new URL('apply42.log',dir),log,{mode:0o600});
const result={at,completedAt:new Date().toISOString(),sha256:hash,rollbackSha256:rollback,exit:r.status,signal:r.signal,errorCode:r.error?.code||null,committed:r.status===0&&/^COMMIT$/m.test(log)};save(result);console.log(JSON.stringify(result));
if(!result.committed){console.log(JSON.stringify({step:'STOP',reason:'migration_refused_or_failed',rollback:'Restores the three previous functions and drops the added config trigger, preserving rows and revoked context objects; never resurrects anonymised actors.'}));process.exitCode=1;}
