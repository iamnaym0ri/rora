import fs from 'node:fs';import {execFileSync} from 'node:child_process';import {createRequire} from 'node:module';
import {applyMigration} from '../../../../backend-logic/scripts/applyLegalMigration.mjs';
const require=createRequire(new URL('../../../../backend-logic/package.json',import.meta.url)),pg=require('pg');
const host=execFileSync('docker',['inspect','rora-legal-rehearsal-20260907','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const db=new pg.Client({host,user:'postgres',password:'synthetic-local-rehearsal',database:'legal_full_schema'});
const plan=JSON.parse(fs.readFileSync(new URL('../migration-phases.json',import.meta.url))),results=[];
try{await db.connect();
 const prep='2026-09-07_legal_release_prepare.sql';
 for(const [file,hash] of [[prep,plan.sha256],...Object.entries(plan.controlsHashes),...Object.entries(plan.transitionHashes)]){
  const phase=file===prep?'prepare':Object.hasOwn(plan.controlsHashes,file)?'controls':'transition';
  results.push(await applyMigration(db,{id:`2026-09-07:${phase}:${file}`,source:fs.readFileSync(new URL('../../../../backend-logic/scripts/sql/'+file,import.meta.url),'utf8'),expectedHash:hash}));
 }
}finally{await db.end();fs.writeFileSync(new URL('../followup-ledger-rehearsal.json',import.meta.url),JSON.stringify({environment:'isolated captured full schema with no real user rows',results},null,2)+'\n');}
process.stdout.write(JSON.stringify({rehearsed:results.length})+'\n');
