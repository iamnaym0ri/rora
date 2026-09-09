// Apply only a demonstrated draft-function repair to the disposable rehearsal.
// Uses the real transaction runner and preserves its earlier isolated receipt.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { applyMigration } from '../../../../backend-logic/scripts/applyLegalMigration.mjs';
const root=new URL('../../../../',import.meta.url),require=createRequire(new URL('backend-logic/package.json',root));
const host=execFileSync('docker',['inspect','rora-legal-rehearsal-20260907','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'],{encoding:'utf8'}).trim();
const db=new (require('pg').Client)({host,user:'postgres',password:'synthetic-local-rehearsal',database:'legal_full_schema'});
const draft=fs.readFileSync(new URL('backend-logic/scripts/sql/2026-09-08_media_cache_cutover.sql',root),'utf8');
const indexRepair=process.argv.includes('--reference-index');
const functions=indexRepair?['guard_media_reference_values_v1','sync_media_reference_v1','media_reference_guard_v1']:['begin_media_storage_removal_v1'];
let source='BEGIN;\n';
for(const name of functions){
 const start=draft.indexOf('CREATE FUNCTION public.'+name+'('),end=draft.indexOf('END $$;',start)+'END $$;'.length;
 if(start<0||end<start)throw new Error('repair_function_missing');
 source+=draft.slice(start,end).replace('CREATE FUNCTION','CREATE OR REPLACE FUNCTION')+'\n';
}
if(indexRepair)source+=`DO $$ DECLARE t record; BEGIN FOR t IN SELECT tgrelid::regclass tab FROM pg_trigger WHERE tgname='media_reference_fence' LOOP
 EXECUTE format('DROP TRIGGER media_reference_fence ON %s',t.tab);
 EXECUTE format('CREATE TRIGGER media_reference_fence BEFORE INSERT OR UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION media_reference_guard_v1()',t.tab);
 EXECUTE format('CREATE TRIGGER media_reference_index AFTER INSERT OR UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION media_reference_write_v1()',t.tab);
END LOOP;END $$;
REVOKE ALL ON FUNCTION guard_media_reference_values_v1(text,jsonb,jsonb),media_reference_guard_v1() FROM PUBLIC,anon,authenticated;\n`;
source+='COMMIT;\n';
const hash=createHash('sha256').update(source).digest('hex');
try{
 await db.connect();
 const receipt=await applyMigration(db,{id:'isolated:repair:'+(indexRepair?'reference-index-':'main-thread-id-')+hash.slice(0,16),source,expectedHash:hash});
 fs.writeFileSync(new URL(indexRepair?'../public-cache-index-repair.json':'../public-cache-function-repair.json',import.meta.url),JSON.stringify({observedAt:new Date().toISOString(),scope:indexRepair?'Isolated reference-index after-write repair':'Isolated bigint Main thread identity correction',receipt,finalCutoverSha256:createHash('sha256').update(draft).digest('hex')},null,2)+'\n');
 process.stdout.write('PASS isolated function repair\n');
}finally{await db.end();}
