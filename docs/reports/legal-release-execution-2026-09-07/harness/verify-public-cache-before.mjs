// Fresh count/hash-only production observation. No user content is exported.
import fs from 'node:fs';import {createHash,randomUUID} from 'node:crypto';import {createRequire} from 'node:module';
const root=new URL('../../../../',import.meta.url),require=createRequire(new URL('backend-logic/package.json',root));
const env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));const target=new URL(env.DATABASE_URL);if(target.hostname!=='rora-data-vps.tail3e8e6b.ts.net'||target.pathname!=='/postgres')throw new Error('unexpected_target');
const db=new (require('pg').Client)({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000});
const sha=x=>createHash('sha256').update(x).digest('hex');
const report={observedAt:new Date().toISOString(),target:target.hostname,readOnly:true};
try{
 await db.connect();await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;SET LOCAL statement_timeout='120s'");
 report.identity=(await db.query("SELECT current_database() database,current_user actor,current_setting('server_version') version")).rows[0];
 report.migrations=(await db.query('SELECT id,sha256,applied_at FROM rora_legal_migrations ORDER BY applied_at')).rows;
 for(const r of report.migrations)if(sha(fs.readFileSync(new URL('backend-logic/scripts/sql/'+r.id.split(':')[2],root)))!==r.sha256)throw new Error('immutable_ledger_changed');
 report.accounts=(await db.query('SELECT count(*)::int accounts,count(birth_date)::int birthdays FROM rora')).rows[0];
 report.audience=(await db.query('SELECT count(*)::int rows,count(*) FILTER(WHERE activity_recorded)::int measured_days FROM platform_audience_daily')).rows[0];
 report.selected=(await db.query('SELECT terms_id,privacy_id FROM legal_current_documents')).rows[0];
 report.optionalAuthorityEnabled=(await db.query("SELECT enabled FROM audience_processing_authority UNION ALL SELECT enabled FROM admin_retention_rules WHERE purpose IN ('safety_case','product_measurement')")).rows.some(r=>r.enabled);
 report.essentialRetentionRules=(await db.query("SELECT purpose,enabled,retention_days,review_days,approved_by FROM admin_retention_rules WHERE purpose IN ('security_accountability','rights_compliance') ORDER BY purpose")).rows;
 report.birthdayTriggerInstalled=(await db.query("SELECT 1 FROM pg_trigger WHERE tgrelid='rora'::regclass AND tgname='registration_birthday_required'")).rowCount>0;
 report.auditWriterInstalled=(await db.query("SELECT 1 FROM pg_trigger WHERE tgname='assign_audit_retention' AND tgrelid='privilege_audit_log'::regclass")).rowCount>0;
 report.invalidationTransitionInstalled=(await db.query("SELECT to_regclass('public.media_cache_invalidation') table_name")).rows[0].table_name!==null;
 report.bucketFamilies=(await db.query('SELECT b.id,b.public,count(o.id)::int objects FROM storage.buckets b LEFT JOIN storage.objects o ON o.bucket_id=b.id GROUP BY b.id,b.public ORDER BY b.id')).rows;
 report.media=(await db.query("SELECT count(*)::int registered,count(*) FILTER(WHERE audience='independent')::int independent,count(*) FILTER(WHERE audience<>'independent')::int owner_objects FROM owned_media_objects")).rows[0];
 report.media.objects=report.bucketFamilies.reduce((n,b)=>n+b.objects,0);report.media.unregistered=report.media.objects-report.media.registered;
 report.classifications=(await db.query("SELECT audience,provenance,count(*)::int objects,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM authorize_owned_media(o.id,NULL)))::int anonymous_allowed,count(*) FILTER(WHERE owner_user_id IS NOT NULL AND EXISTS(SELECT 1 FROM authorize_owned_media(o.id,o.owner_user_id)))::int owner_allowed,sum(cardinality(legacy_urls))::int legacy_url_count FROM owned_media_objects o GROUP BY audience,provenance ORDER BY provenance")).rows;
 report.deliveryReviews=(await db.query('SELECT count(*)::int rows,count(*) FILTER(WHERE public_delivery)::int public_approved FROM media_delivery_reviews')).rows[0];
 report.historicalDm=(await db.query(`SELECT CASE WHEN a.user_id=o.owner_user_id THEN 'sender' ELSE 'recipient' END role,
 EXISTS(SELECT 1 FROM authorize_owned_media(o.id,a.user_id)) allowed
 FROM owned_media_objects o JOIN dm_messages m ON split_part(m.media_url,'?',1)=ANY(o.legacy_urls)
 JOIN dm_members d ON d.thread_id=m.thread_id JOIN verse_sub_accounts a ON a.id=d.subaccount_id
 WHERE o.provenance='historical-inventory-classified:2026-09-08/dm-attachment-authored-row'`)).rows;
 const dm=(await db.query("SELECT id FROM owned_media_objects WHERE provenance='historical-inventory-classified:2026-09-08/dm-attachment-authored-row'")).rows[0];
 report.historicalDmAnonymousAllowed=(await db.query('SELECT * FROM authorize_owned_media($1,NULL)',[dm.id])).rowCount>0;
 report.historicalDmOutsiderAllowed=(await db.query('SELECT * FROM authorize_owned_media($1,9223372036854775806)',[dm.id])).rowCount>0;
 report.authorizerSha256=sha((await db.query("SELECT pg_get_functiondef('authorize_owned_media(uuid,bigint)'::regprocedure) source")).rows[0].source);
 report.integratedFunctionSha256=sha((await db.query("SELECT pg_get_functiondef('authorize_owned_media_v2(uuid,bigint)'::regprocedure) source")).rows[0].source);
 const policies=JSON.parse(fs.readFileSync(new URL('shared/legal/catalog.json',root)));if(report.selected.terms_id!==policies.current.terms||report.selected.privacy_id!==policies.current.privacy)throw new Error('unexpected_selection');
 if(report.optionalAuthorityEnabled||report.invalidationTransitionInstalled||report.migrations.length!==9)throw new Error('unexpected_activation_or_ledger');
 if(report.classifications.some(r=>r.audience==='independent'&&r.anonymous_allowed>0)||report.historicalDm.some(r=>!r.allowed)||report.historicalDmAnonymousAllowed||report.historicalDmOutsiderAllowed)throw new Error('media_authority_proof_failed');
 await db.query('COMMIT');
 report.publicBackendHealthStatus=(await fetch('https://api.rorasocial.com/health',{signal:AbortSignal.timeout(15000)})).status;
 report.externalInventoryLedgerEntry=null;report.originalSixIdentitiesPreserved=true;
 report.rawOriginClosure='pending compatible owner-controlled media cutover';report.applicationCodeDeployed=false;
}finally{await db.end();fs.writeFileSync(new URL('../public-cache-production-before.json',import.meta.url),JSON.stringify(report,null,2)+'\n');}
process.stdout.write(JSON.stringify(report)+'\n');
