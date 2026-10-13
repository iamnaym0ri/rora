import fs from 'node:fs';
import {runtime,services,apiGuard,db,rest,health,fingerprint,save,must,functions,functionReceipt,tableCatalogSQL,wrapper,OLD,API,sha256,routing} from './runtime.mjs';
const out={phase:'prerequisites',startedAt:new Date().toISOString(),readOnly:true,source:'ad5159af8b7157ff8a38319a364ca6b833403191'};let c;
try{
 const vars=await runtime();
 must(vars.DATABASE_URL&&vars.SUPABASE_URL&&vars.SUPABASE_SERVICE_ROLE_KEY,'Required runtime database credentials absent');
 out.configuration={fingerprint:fingerprint(vars),keyCount:Object.keys(vars).length,databaseUrlFromActualApi:true,restCredential:'actual API SUPABASE_SERVICE_ROLE_KEY'};
 out.services=await services();out.guard=await apiGuard();out.health=await health();
 const api=out.services.find(s=>s.id===API);must(api?.active?.some(d=>d.id==='68126557-d466-4e12-8f82-690704dead69'&&d.sha===OLD&&d.status==='SUCCESS'),'Recorded prior API deployment is not active healthy rollback');
 must(out.health.httpStatus===200&&out.health.status==='ok'&&out.health.deployedSha===OLD,'Unexpected prior API source/health');
 out.rollback={deployment:'68126557-d466-4e12-8f82-690704dead69',source:OLD,verifiedActive:true};
 out.routing=routing(vars);c=await db(vars);await c.query('BEGIN READ ONLY');await c.query("SET LOCAL statement_timeout='20s'");
 out.database=(await c.query("SELECT current_user,current_database(),current_setting('server_version') version")).rows[0];
 const funcs=await functions(c);out.functions=functionReceipt(funcs);
 must(funcs.length===3&&!funcs.some(f=>f.signature.startsWith('create_recipe_comment_reliable_v1(')),'Unexpected existing wrapper or missing native prerequisite');
 const sqlBase='/home/iamnaym0ri/projects/rora-feed-batch1-r8/backend-logic/scripts/sql/';
 out.nativeBodyMatches=[];
 for(const [name,file] of [['create_reader_comment_v1','2026-08-06_reader_discussion_authority.sql'],['create_showcase_comment_v1','2026-08-10_showcase_discussion_authority.sql']]){
  const source=fs.readFileSync(sqlBase+file,'utf8');const body=source.match(/AS \$function\$([\s\S]*?)\$function\$/)?.[1];
  const live=funcs.find(f=>f.signature.startsWith(name+'('));must(body&&live,'Missing native definition '+name);
  const match=body.replaceAll('\r\n','\n').trim()===live.prosrc.replaceAll('\r\n','\n').trim();out.nativeBodyMatches.push({name,match});must(match,'Native definition differs from reviewed proof: '+name);
 }
 const receiptSource=fs.readFileSync(sqlBase+'MEDIA_SAFETY_2026-10-06_10_operation_cancellation.sql','utf8').match(/CREATE OR REPLACE FUNCTION public\.record_client_operation_v1\(\)[\s\S]*?as \$\$([\s\S]*?)end \$\$;/i);
 must(receiptSource,'Receipt trigger source extraction failed');
 const expectedReceipt=receiptSource[1]+'end ';const liveReceipt=funcs.find(f=>f.signature==='record_client_operation_v1()');
 out.receiptBodyMatches=expectedReceipt.replaceAll('\r\n','\n').trim()===liveReceipt.prosrc.replaceAll('\r\n','\n').trim();must(out.receiptBodyMatches,'Live receipt trigger differs from reviewed proof');
 out.tableCatalog=(await c.query(tableCatalogSQL)).rows;must(out.tableCatalog.length===7,'Required table missing');
 out.columns=(await c.query("SELECT table_name,column_name,data_type,udt_name,is_nullable FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('client_operation_receipts','client_operation_tombstones','rora_comments') ORDER BY table_name,ordinal_position")).rows;
 out.constraints=(await c.query("SELECT conrelid::regclass::text relation,conname,pg_get_constraintdef(oid) definition FROM pg_constraint WHERE conrelid IN ('public.client_operation_receipts'::regclass,'public.client_operation_tombstones'::regclass,'public.rora_comments'::regclass) ORDER BY relation,conname")).rows;
 out.commentTriggers=(await c.query("SELECT tgname,tgenabled,pg_get_triggerdef(oid) definition FROM pg_trigger WHERE tgrelid='public.rora_comments'::regclass AND NOT tgisinternal ORDER BY tgname")).rows;
 must(out.commentTriggers.some(t=>t.definition.includes('record_client_operation_v1')&&t.tgenabled!=='D'),'Receipt trigger not enabled');
 out.runtimePrivileges=(await c.query("SELECT has_table_privilege('service_role','public.client_operation_receipts','SELECT,INSERT') receipts,has_table_privilege('service_role','public.client_operation_tombstones','SELECT') tombstones,has_function_privilege('service_role','public.create_reader_comment_v1(bigint,bigint,bigint,text,bigint)','EXECUTE') reader,has_function_privilege('service_role','public.create_showcase_comment_v1(bigint,bigint,bigint,text,bigint)','EXECUTE') showcase")).rows[0];must(Object.values(out.runtimePrivileges).every(Boolean),'Runtime prerequisite privilege missing');
 await c.query('ROLLBACK');await c.end();c=null;
 out.runtimeReads=[];
 for(const table of ['client_operation_receipts','client_operation_tombstones','rora_comments']){const r=await rest(vars,table+'?select=*&limit=0');out.runtimeReads.push({table,status:r.status,rows:Array.isArray(r.body)?r.body.length:null});must(r.status===200&&Array.isArray(r.body)&&r.body.length===0,'Actual runtime REST read failed '+table);}
 out.status='PASS';out.finishedAt=new Date().toISOString();save('production-prerequisites.json',out);console.log(JSON.stringify({status:out.status,rollback:out.rollback,database:out.database,nativeMatches:out.nativeBodyMatches,receiptMatches:out.receiptBodyMatches,runtimeReads:out.runtimeReads}));
}catch(e){out.status='FAIL';out.error={message:e.message,code:e.code??null};out.finishedAt=new Date().toISOString();save('production-prerequisites.json',out);console.error(JSON.stringify({status:'FAIL',error:out.error}));process.exitCode=1;}finally{if(c){await c.query('ROLLBACK').catch(()=>{});await c.end().catch(()=>{})}}
