// Retarget of the hash-checked release-2.2.4 apply224.sh method. One unedited
// transaction/file, psql -X -v ON_ERROR_STOP=1 -f, postgres:17, URL in env only.
import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';
import {BASE,SRC,manifest,source,save} from './migration-common.mjs';import {env} from './db.mjs';
const n=Number(process.argv[2]);const sql=source(n);const m=manifest.find(x=>x.number===n);
const gate=JSON.parse(fs.readFileSync(BASE+'/p0/completion-gate.json'));
if(!gate.pass||gate.sha!=='9f9cb21075d0e6c768a476b542d782cb301e5328')throw Error('P0 not passed');
if(n>31&&!JSON.parse(fs.readFileSync(BASE+`/apply/verify-${n-1}.json`)).pass)throw Error('previous migration not verified');
if(fs.existsSync(BASE+`/apply/apply-${n}.json`))throw Error('migration already attempted; no automatic retry');
if(!/^SET LOCAL lock_timeout\s*=\s*'5s';/m.test(sql)||!/^BEGIN;/m.test(sql)||!/^COMMIT;/m.test(sql))throw Error('transaction/lock guard missing');
const f=path.basename(m.sql.path);const at=new Date().toISOString();
save(`apply/apply-${n}.json`,{at,number:n,file:m.sql.path,sha256:m.sql.sha256,state:'started'});
const values=env();const res=spawnSync('docker',['run','--rm','--network','host','-e','DBURL','-v',SRC+'/backend-logic/scripts/sql:/sql:ro','postgres:17','sh','-c','psql "$DBURL" -X -v ON_ERROR_STOP=1 -f /sql/'+f],{env:{...process.env,DBURL:values.DATABASE_URL},encoding:'utf8',maxBuffer:2*1024*1024,timeout:120000});
let log=(res.stdout||'')+(res.stderr||'');for(const v of Object.values(values).filter(x=>x.length>12))log=log.split(v).join('[redacted]');
log=log.replace(/postgres(?:ql)?:\/\/[^\s]+/g,'[redacted connection]');
fs.writeFileSync(BASE+`/apply/apply-${n}.log`,log,{mode:0o600});
const out={at,completedAt:new Date().toISOString(),number:n,file:m.sql.path,sha256:m.sql.sha256,rollbackSha256:m.rollback.sha256,exit:res.status,signal:res.signal,errorCode:res.error?.code||null,committed:res.status===0&&/^COMMIT$/m.test(log)};save(`apply/apply-${n}.json`,out);console.log(JSON.stringify(out));console.log(log.trim());if(!out.committed)process.exitCode=1;
