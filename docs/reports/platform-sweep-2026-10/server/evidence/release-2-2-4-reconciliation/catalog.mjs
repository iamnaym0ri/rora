// Read-only schema/permission inventory. No application rows or credential output.
import fs from 'node:fs';
import {withReadOnly} from '../catalog/ro-client.mjs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE='1';
const queries={
 tables: `SELECT c.oid::regclass::text relation, has_table_privilege(current_user,c.oid,'SELECT') can_select,
   jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod)) ORDER BY a.attnum) columns
   FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
   WHERE n.nspname='public' AND c.relkind IN ('r','v','m') AND
   (c.relname IN ('media_upload_stages','media_admissions','composer_stage_consumers','verse_resources','media_removal_steps','media_object_withholds','moderation_media_jobs','essential_worker_state','media_recheck_control') OR c.relname LIKE '%prescreen%' OR c.relname LIKE '%media%access%')
   GROUP BY c.oid ORDER BY 1`,
 consumers: `SELECT conname,convalidated,pg_get_constraintdef(oid) definition FROM pg_constraint WHERE conrelid='public.composer_stage_consumers'::regclass ORDER BY conname`,
 triggers: `SELECT c.relname,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid) definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE t.tgname LIKE '%composer%stage%' ORDER BY 1,2`,
 cleanup: `SELECT p.proname,pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('reserve_media_upload_v1','claim_expired_media_uploads_v1','complete_expired_media_upload_v1','consume_composer_stages_v1') ORDER BY p.proname`
};
const out=await withReadOnly(async q=>{const result={};for(const [k,s] of Object.entries(queries))result[k]=await q(k,s);return result;});
out.queries=queries;
fs.writeFileSync(new URL('catalog.json',import.meta.url),JSON.stringify(out,null,2)+'\n');
process.stdout.write(JSON.stringify(out,null,2)+'\n');
