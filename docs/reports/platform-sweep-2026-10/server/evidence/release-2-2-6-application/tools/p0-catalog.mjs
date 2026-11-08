// Release 2.2.6 P0 prerequisite catalog reads for migrations 43-45, L10 and the deletion expectation.
// Every transaction is REPEATABLE READ READ ONLY and rolled back (db.mjs). Names, definitions and counts only;
// no row content beyond the public legal notice record's ids and dates.
// Public-schema catalog: rora_audit_ro. Storage schema and row counts: the operator connection (READ ONLY), because
// rora_audit_ro has no storage-schema usage and no table SELECT (probe recorded in p0/catalog.json).
// Session 2 (R f8b758bf): adds migration 43's verify prerequisites, read as rora_audit_ro through the pg_* catalogs by OID
// exactly as evidence/round-226/m43-storage-catalog.mjs does: both delete-protection triggers, storage.protect_delete(),
// the verify's own SET-enabled role-closure walk, server version, allow_delete_query defaults and the identity's grants.
import {ro,save} from './db.mjs';
const checks=[];const check=(label,pass,details)=>checks.push({label,pass:!!pass,...(details!==undefined?{details}:{})});
const NEW_FUNCS=['claim_ncmec_report_v1','advance_ncmec_report_v1','list_stale_ncmec_reports_v1','withhold_media_object_v1','begin_cloudflare_notice_v1','advance_cloudflare_notice_v1','known_content_attempt_recorded_v1'];
const TABLES=['child_safety_cases','media_object_withholds','media_object_withhold_events','child_safety_known_content_evidence','child_safety_known_content_pending','cloudflare_notice_intakes','legal_upcoming_notice','legal_documents','account_deletion_verifications'];
const audit=await ro('audit',async q=>({
 relations:await q(`SELECT c.relname name,c.relkind kind,pg_get_userbyid(c.relowner) owner,c.relrowsecurity rls,c.relforcerowsecurity force_rls,c.relacl::text acl FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) ORDER BY 1`,[TABLES]),
 columns:await q(`SELECT c.relname table_name,a.attname name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull not_null FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) AND a.attnum>0 AND NOT a.attisdropped ORDER BY 1,a.attnum`,[TABLES]),
 constraints:await q(`SELECT c.relname table_name,k.conname name,k.contype type,pg_get_constraintdef(k.oid) definition,k.convalidated validated FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) ORDER BY 1,2`,[TABLES]),
 indexes:await q(`SELECT tablename table_name,indexname name,indexdef definition FROM pg_indexes WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,[TABLES]),
 policies:await q(`SELECT tablename table_name,policyname name,roles::text roles,cmd FROM pg_policies WHERE schemaname='public' AND tablename=ANY($1) ORDER BY 1,2`,[TABLES]),
 triggers:await q(`SELECT c.relname table_name,t.tgname name,t.tgenabled enabled,pg_get_triggerdef(t.oid) definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.relnamespace='public'::regnamespace AND c.relname=ANY($1) AND NOT t.tgisinternal ORDER BY 1,2`,[TABLES]),
 newFunctions:await q(`SELECT p.oid::regprocedure::text signature FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=ANY($1) ORDER BY 1`,[NEW_FUNCS]),
 enqueue:await q(`SELECT p.oid::regprocedure::text signature,pg_get_userbyid(p.proowner) owner,p.prosecdef definer,md5(pg_get_functiondef(p.oid)) md5 FROM pg_proc p WHERE p.oid=to_regprocedure('public.enqueue_media_invalidation_v1()')`),
 writersOfCases:await q(`SELECT p.oid::regprocedure::text signature,p.prosecdef definer FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.prosrc ~* '(insert\\s+into|update)\\s+(public\\.)?child_safety_cases\\b' ORDER BY 1`),
 gen_random_uuid:await q(`SELECT count(*)::int n FROM pg_proc WHERE proname='gen_random_uuid'`),
 storagePolicies:await q(`SELECT policyname name,roles::text roles,cmd,position('bucket_id' IN coalesce(qual,'')||' '||coalesce(with_check,''))>0 AS mentions_bucket_id,position('photodna-runtime' IN coalesce(qual,'')||' '||coalesce(with_check,''))>0 AS names_photodna,roles && ARRAY['anon','authenticated','public']::name[] AS api_role FROM pg_policies WHERE schemaname='storage' AND tablename='objects' ORDER BY 1`),
 server:await q(`SELECT current_setting('server_version') v`),
 m43Triggers:await q(`SELECT c.relname tbl,t.tgname,t.tgenabled::text enabled,(t.tgtype & 1)=0 AS statement_level,(t.tgtype & 2)<>0 AS before,(t.tgtype & 8)<>0 AS on_delete,p.proname fn,md5(pg_get_triggerdef(t.oid)) def_md5 FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_proc p ON p.oid=t.tgfoid WHERE t.tgrelid IN (SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='storage' AND c.relname IN ('buckets','objects')) AND NOT t.tgisinternal ORDER BY 1,2`),
 m43ProtectDelete:await q(`SELECT p.proname,l.lanname,p.prosecdef,pg_get_userbyid(p.proowner) owner,md5(p.prosrc) src_md5 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_language l ON l.oid=p.prolang WHERE n.nspname='storage' AND p.proname='protect_delete'`),
 m43Closure:await q(`WITH RECURSIVE reach(oid) AS (SELECT m.roleid FROM pg_auth_members m JOIN pg_roles s ON s.oid=m.member WHERE s.rolname IN ('authenticator','supabase_storage_admin') AND m.set_option UNION SELECT m.roleid FROM pg_auth_members m JOIN reach x ON m.member=x.oid JOIN pg_roles p ON p.oid=x.oid WHERE m.set_option AND p.rolname<>'service_role') SELECT t rolname,g.rolbypassrls,pg_has_role('postgres',g.oid,'SET') postgres_can_set,has_schema_privilege(g.oid,'storage'::regnamespace,'USAGE') storage_usage FROM (SELECT unnest(ARRAY['anon','authenticated']) t UNION SELECT g.rolname::text FROM reach x JOIN pg_roles g ON g.oid=x.oid WHERE g.rolname<>'service_role') s JOIN pg_roles g ON g.rolname=s.t ORDER BY 1`),
 m43Seeds:await q(`SELECT rolname,rolcanlogin,rolsuper,rolbypassrls FROM pg_roles WHERE rolname IN ('authenticator','supabase_storage_admin') ORDER BY 1`),
 m43ServerVersion:await q(`SELECT current_setting('server_version_num')::int v`),
 m43AllowDeleteDefaults:await q(`SELECT count(*)::int entries FROM pg_db_role_setting s WHERE EXISTS (SELECT 1 FROM unnest(s.setconfig) x WHERE x LIKE 'storage.allow_delete_query=%')`),
 m43IdentityPrivs:await q(`SELECT c.relname tbl,has_table_privilege('postgres',c.oid,'SELECT') sel,has_table_privilege('postgres',c.oid,'INSERT') ins,has_table_privilege('postgres',c.oid,'DELETE') del FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='storage' AND c.relname IN ('buckets','objects') ORDER BY 1`),
 m43Multipart:await q(`SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='storage' AND c.relname='s3_multipart_uploads'`),
}));
const op=await ro('operator',async q=>({
 storageRelations:await q(`SELECT c.relname name,pg_get_userbyid(c.relowner) owner,c.relrowsecurity rls,c.relforcerowsecurity force_rls FROM pg_class c WHERE c.relnamespace='storage'::regnamespace AND c.relname IN ('buckets','objects') ORDER BY 1`),
 bucketColumns:await q(`SELECT a.attname name,format_type(a.atttypid,a.atttypmod) type,a.attnotnull not_null FROM pg_attribute a WHERE a.attrelid='storage.buckets'::regclass AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum`),
 storageTriggers:await q(`SELECT c.relname table_name,t.tgname name,t.tgenabled enabled,pg_get_triggerdef(t.oid) definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid WHERE c.relnamespace='storage'::regnamespace AND c.relname IN ('buckets','objects') AND NOT t.tgisinternal ORDER BY 1,2`),
 storageTriggerFunctions:await q(`SELECT DISTINCT p.oid::regprocedure::text signature,p.prosrc ~* 'raise\\s+exception' AS can_raise,p.prosrc ~* 'net\\.|http_request|pg_notify' AS external FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid WHERE t.tgrelid IN ('storage.buckets'::regclass,'storage.objects'::regclass) AND NOT t.tgisinternal ORDER BY 1`),
 apiStoragePrivileges:await q(`SELECT r role,has_table_privilege(r,'storage.objects','SELECT') sel,has_table_privilege(r,'storage.objects','INSERT') ins,has_table_privilege(r,'storage.objects','UPDATE') upd,has_table_privilege(r,'storage.objects','DELETE') del FROM unnest(ARRAY['anon','authenticated','service_role']) r`),
 bucket:await q(`SELECT count(*)::int n FROM storage.buckets WHERE id='photodna-runtime' OR name='photodna-runtime'`),
 bucketObjects:await q(`SELECT count(*)::int n FROM storage.objects WHERE bucket_id='photodna-runtime'`),
 bucketCount:await q(`SELECT count(*)::int n FROM storage.buckets`),
 cases:await q(`SELECT count(*)::int n FROM public.child_safety_cases`),
 caseExternalStatus:await q(`SELECT external_report_status s,count(*)::int n FROM public.child_safety_cases GROUP BY 1 ORDER BY 1`),
 withholds:await q(`SELECT count(*)::int n,count(*) FILTER (WHERE released_at IS NULL)::int active FROM public.media_object_withholds`),
 withholdEvents:await q(`SELECT count(*)::int n FROM public.media_object_withhold_events`),
 notice:await q(`SELECT terms_id,privacy_id,notice_path,notice_interval_days,published_at,notified_at,effective_date FROM public.legal_upcoming_notice WHERE singleton`),
 r10docs:await q(`SELECT count(*)::int n FROM public.legal_documents WHERE version='2026-11-07.r10'`),
 r9docs:await q(`SELECT id FROM public.legal_documents WHERE id IN ('terms:2026-10-31.r9:55c1b023719c72cc','privacy:2026-10-31.r9:9540fa379d3d13ba') ORDER BY 1`),
 verifications:await q(`SELECT state,count(*)::int n,count(*) FILTER (WHERE completed_at IS NOT NULL)::int completed FROM public.account_deletion_verifications GROUP BY state ORDER BY state`),
 locks:await q(`SELECT c.relname,l.mode,count(*)::int n FROM pg_locks l JOIN pg_class c ON c.oid=l.relation WHERE l.pid<>pg_backend_pid() AND c.oid IN (SELECT oid FROM pg_class WHERE (relnamespace='public'::regnamespace AND relname=ANY($1)) OR (relnamespace='storage'::regnamespace AND relname IN ('buckets','objects'))) GROUP BY 1,2 ORDER BY 1,2`,[TABLES]),
 operatorRole:await q(`SELECT current_user u,(SELECT rolsuper FROM pg_roles WHERE rolname=current_user) superuser,(SELECT rolbypassrls FROM pg_roles WHERE rolname=current_user) bypassrls,pg_has_role(current_user,'anon','MEMBER') anon,pg_has_role(current_user,'authenticated','MEMBER') authenticated,pg_has_role(current_user,'service_role','MEMBER') service_role`),
}));
const col=(t,n)=>audit.columns.find(c=>c.table_name===t&&c.name===n);
const rel=n=>audit.relations.find(r=>r.name===n);
// 43
check('43: storage.buckets and storage.objects exist',op.storageRelations.length===2);
check('43: no photodna-runtime bucket yet',op.bucket[0].n===0&&op.bucketObjects[0].n===0);
check('43: storage.buckets has id,name,public,file_size_limit,allowed_mime_types',['id','name','public','file_size_limit','allowed_mime_types'].every(n=>op.bucketColumns.some(c=>c.name===n)));
const apiPol=audit.storagePolicies.filter(p=>p.api_role);
check('43: guard would pass (every API-role storage.objects policy mentions bucket_id; none names photodna-runtime)',apiPol.every(p=>p.mentions_bucket_id&&!p.names_photodna),{apiRolePolicies:apiPol.length,total:audit.storagePolicies.length});
check('43: operator can SET ROLE anon/authenticated/service_role and is not superuser',op.operatorRole[0].anon&&op.operatorRole[0].authenticated&&op.operatorRole[0].service_role&&op.operatorRole[0].superuser===false);
check('43: storage trigger functions (recorded)',true,{triggers:op.storageTriggers.map(t=>t.table_name+'.'+t.name+':'+t.enabled),functions:op.storageTriggerFunctions});
{const T=n=>audit.m43Triggers.find(t=>t.tgname===n);
 const ok=(t,tbl,md5)=>t&&t.tbl===tbl&&t.enabled==='O'&&t.statement_level&&t.before&&t.on_delete&&t.fn==='protect_delete'&&t.def_md5===md5;
 check('43 verify: protect_buckets_delete present, enabled, statement-level BEFORE DELETE -> protect_delete (def md5 = 22:48Z capture)',ok(T('protect_buckets_delete'),'buckets','50288cfc0da92cd8f2f573c018c16382'),T('protect_buckets_delete'));
 check('43 verify: protect_objects_delete present, enabled, statement-level BEFORE DELETE -> protect_delete (def md5 = 22:48Z capture)',ok(T('protect_objects_delete'),'objects','45c5692d486583888bac16ef789d847f'),T('protect_objects_delete'));
 check('43 verify: storage trigger set unchanged since 22:48Z (4 triggers)',JSON.stringify(audit.m43Triggers.map(t=>t.tbl+'.'+t.tgname+':'+t.def_md5))===JSON.stringify(['buckets.enforce_bucket_name_length_trigger:7774f4b5e39e4ad07a16a589aef6277c','buckets.protect_buckets_delete:50288cfc0da92cd8f2f573c018c16382','objects.protect_objects_delete:45c5692d486583888bac16ef789d847f','objects.update_objects_updated_at:7457963f6a733c584baf08e4e7a451d0']));
 const pd=audit.m43ProtectDelete[0];
 check('43 verify: storage.protect_delete() plpgsql, not definer, src md5 = 22:48Z capture',audit.m43ProtectDelete.length===1&&pd.lanname==='plpgsql'&&pd.prosecdef===false&&pd.src_md5==='998d324ea2b1abc49351e8c2367b5796',pd);
 const cl=audit.m43Closure;
 check('43 verify: SET-role closure targets = exactly anon, authenticated, authenticator',JSON.stringify(cl.map(r=>r.rolname))===JSON.stringify(['anon','authenticated','authenticator']),cl);
 check('43 verify: no target BYPASSRLS; postgres can SET each',cl.length===3&&cl.every(r=>r.rolbypassrls===false&&r.postgres_can_set===true));
 check('43 verify: both seed roles exist, neither superuser nor BYPASSRLS',audit.m43Seeds.length===2&&audit.m43Seeds.every(r=>!r.rolsuper&&!r.rolbypassrls));
 check('43 verify: server >= PostgreSQL 16',audit.m43ServerVersion[0].v>=160000,audit.m43ServerVersion[0].v);
 check('43 verify: no database/role default sets storage.allow_delete_query',audit.m43AllowDeleteDefaults[0].entries===0);
 check('43 verify: identity postgres holds SELECT/INSERT/DELETE on storage.objects and buckets',audit.m43IdentityPrivs.length===2&&audit.m43IdentityPrivs.every(r=>r.sel&&r.ins&&r.del));
 check('43 rollback: storage.s3_multipart_uploads present (its emptiness check runs)',audit.m43Multipart.length===1);}
// 44
check('44: child_safety_cases exists',!!rel('child_safety_cases'));
check('44: no ncmec_% column',!audit.columns.some(c=>c.table_name==='child_safety_cases'&&c.name.startsWith('ncmec_')));
check('44: referenced columns exist',['case_reference','origin','state','external_report_status','external_report_reference','external_reported_at','updated_at'].every(n=>col('child_safety_cases',n)));
check('44: case_reference unique/PK (FOR UPDATE by case_reference)',audit.constraints.some(k=>k.table_name==='child_safety_cases'&&['p','u'].includes(k.type)&&/\(case_reference\)/.test(k.definition)));
const caseChecks=audit.constraints.filter(k=>k.table_name==='child_safety_cases'&&k.type==='c').map(k=>k.definition).join(' ');
check('44: state values used by the functions are allowed by live CHECKs',['awaiting_external_report','resolved','closed_no_escalation','not_reported','reported','specialist_match'].every(v=>caseChecks.includes(`'${v}'`)),{checks:audit.constraints.filter(k=>k.table_name==='child_safety_cases'&&k.type==='c').map(k=>k.name)});
check('44: no trigger on child_safety_cases',!audit.triggers.some(t=>t.table_name==='child_safety_cases'));
check('44: RLS on, no policy',rel('child_safety_cases')?.rls===true&&!audit.policies.some(p=>p.table_name==='child_safety_cases'));
check('44: row count recorded (proposal: 2)',op.cases[0].n===2,{rows:op.cases[0].n,externalStatus:op.caseExternalStatus});
check('44: gen_random_uuid available',audit.gen_random_uuid[0].n>0);
// 45
check('45: media_object_withholds, _events exist',!!rel('media_object_withholds')&&!!rel('media_object_withhold_events'));
check('45: enqueue_media_invalidation_v1() exists',audit.enqueue.length===1);
check('45: child_safety_known_content_evidence and _pending exist',!!rel('child_safety_known_content_evidence')&&!!rel('child_safety_known_content_pending'));
check('45: evidence_id on both known-content tables, case_reference on evidence',col('child_safety_known_content_evidence','evidence_id')&&col('child_safety_known_content_pending','evidence_id')&&col('child_safety_known_content_evidence','case_reference'));
check('45: cloudflare_notice_intakes absent',!rel('cloudflare_notice_intakes'));
check('45: withholds PK (bucket, object_key) for ON CONFLICT',audit.constraints.some(k=>k.table_name==='media_object_withholds'&&k.type==='p'&&/\(bucket, object_key\)/.test(k.definition)));
check('45: withhold columns used exist',['bucket','object_key','content_sha256','withheld_at','released_at','released_by','release_note'].every(n=>col('media_object_withholds',n))&&['bucket','object_key','event','content_sha256','actor','at'].every(n=>col('media_object_withhold_events',n)));
check('45: event CHECK allows withheld',audit.constraints.some(k=>k.table_name==='media_object_withhold_events'&&k.name==='media_object_withhold_events_event_check'&&k.definition.includes("'withheld'")));
// All seven new functions absent (so 44/45 create, never replace, and their rollbacks drop only what they add)
check('44/45: none of the 7 new functions exists yet',audit.newFunctions.length===0,audit.newFunctions);
// L10
const n=op.notice[0];
check('L10: notice record is the r9 step-L state',n&&n.terms_id==='terms:2026-10-31.r9:55c1b023719c72cc'&&n.privacy_id==='privacy:2026-10-31.r9:9540fa379d3d13ba'&&n.notice_path==='/legal/upcoming'&&n.notice_interval_days===31&&new Date(n.published_at).toISOString()==='2026-10-31T15:47:40.000Z'&&new Date(n.notified_at).toISOString()==='2026-10-31T15:49:18.000Z',n);
check('L10: no r10 document yet; both r9 documents present',op.r10docs[0].n===0&&op.r9docs.length===2);
// Deletion expectation
const completed=op.verifications.reduce((s,x)=>s+x.completed,0);
check('deletion: verification items recorded (proposal: 2 completed, unverified)',true,{byState:op.verifications,completedPendingVerification:op.verifications.filter(v=>v.state==='pending').reduce((s,x)=>s+x.completed,0)});
check('no other session holds locks on target relations',op.locks.length===0,op.locks);
const out={at:new Date().toISOString(),identities:{audit:audit.identity,operator:op.identity},accessProbe:'rora_audit_ro: no storage-schema usage, no SELECT on target tables; operator: postgres (not superuser, BYPASSRLS), READ ONLY',checks,audit,operator:op,pass:checks.every(c=>c.pass)};
save('p0/catalog.json',out);
console.log(JSON.stringify({pass:out.pass,checks:checks.length,failed:checks.filter(c=>!c.pass),completedVerifications:completed},null,1));
for(const c of checks.filter(c=>c.details!==undefined&&c.pass))console.log('INFO',c.label,JSON.stringify(c.details));
if(!out.pass)process.exitCode=1;
