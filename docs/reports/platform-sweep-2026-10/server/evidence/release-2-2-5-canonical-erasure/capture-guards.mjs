// Catalog code and ACL only, READ ONLY/ROLLBACK; no production row data.
import fs from 'node:fs';
import {ro} from '../release-2-2-5-application/tools/db.mjs';
const signatures=['purge_account_database_v2(bigint,uuid,jsonb,text)','finalize_deleted_owner_verses(bigint)','variant_config_reject_mutation()','variant_config_guard_builder_config()'];
const x=await ro('operator',async q=>({functions:await q("SELECT p.oid::regprocedure::text signature,md5(pg_get_functiondef(p.oid)) md5,pg_get_functiondef(p.oid) definition,pg_get_userbyid(p.proowner) owner,p.prosecdef,p.proconfig,p.proacl::text acl FROM pg_proc p WHERE p.oid=ANY($1::regprocedure[]) ORDER BY p.proname",[signatures]),triggers:await q("SELECT c.relname table_name,t.tgname name,pg_get_triggerdef(t.oid) definition,t.tgenabled enabled FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE NOT t.tgisinternal AND c.relnamespace='public'::regnamespace AND c.relname IN ('verses','verse_configs','verse_config_revisions','verse_events') ORDER BY 1,2")}));
fs.writeFileSync(new URL('./guard-catalog.json',import.meta.url),JSON.stringify({at:new Date().toISOString(),...x},null,2)+'\n');
const defs=x.functions.filter(x=>x.signature!=='purge_account_database_v2(bigint,uuid,jsonb,text)').map(x=>x.definition+';').join('\n');
fs.writeFileSync('/home/iamnaym0ri/rora-ps-release22/wt/backend-logic/tests/fixtures/canonicalErasureLive-2026-11-06.sql','-- Exact live guard/finalizer code captured READ ONLY on 6 Nov 2026; no data.\n'+defs+'\n');
console.log(JSON.stringify({functions:x.functions.map(({definition,...rest})=>rest),triggers:x.triggers}));
