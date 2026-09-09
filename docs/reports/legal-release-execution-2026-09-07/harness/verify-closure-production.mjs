// Read-only, count/hash-only final observation; no credentials or object URLs.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import { createRequire } from 'node:module';
import { corroborateHistoricalOwner } from '../../../../backend-logic/mediaArch/historicalMediaOwnership.js';
import { inventoryHistoricalMedia } from '../../../../backend-logic/scripts/inventoryHistoricalMedia.mjs';
const root = new URL('../../../../', import.meta.url);
const require = createRequire(new URL('backend-logic/package.json', root));
const env = require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const target = new URL(env.DATABASE_URL);
if (target.hostname !== 'rora-data-vps.tail3e8e6b.ts.net' || target.pathname !== '/postgres') throw new Error('unexpected_target');
process.env.SUPABASE_URL = env.SUPABASE_URL;
const db = new (require('pg').Client)({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000});
const report = { observedAt:new Date().toISOString(), target:target.hostname, readOnly:true };
try {
 await db.connect();
 await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL statement_timeout='20s'");
 report.identity = (await db.query("SELECT current_database() database,current_user actor,current_setting('server_version') version")).rows[0];
 report.migrations = (await db.query('SELECT id,sha256,applied_at FROM rora_legal_migrations ORDER BY applied_at')).rows;
 report.accounts = (await db.query('SELECT count(*)::int accounts,count(birth_date)::int birthdays FROM rora')).rows[0];
 report.audience = (await db.query('SELECT count(*)::int rows,count(*) FILTER(WHERE activity_recorded)::int measured_days FROM platform_audience_daily')).rows[0];
 report.selected = (await db.query('SELECT terms_id,privacy_id FROM legal_current_documents')).rows[0];
 report.birthdayTriggerInstalled = (await db.query("SELECT 1 FROM pg_trigger WHERE tgrelid='rora'::regclass AND tgname='registration_birthday_required'")).rowCount>0;
 report.optionalAuthorityEnabled = (await db.query("SELECT enabled FROM audience_processing_authority UNION ALL SELECT enabled FROM admin_retention_rules WHERE purpose IN ('safety_case','product_measurement')")).rows.some(r=>r.enabled);
 report.essentialRetentionRules=(await db.query("SELECT purpose,enabled,retention_days,review_days,approved_by FROM admin_retention_rules WHERE purpose IN ('security_accountability','rights_compliance') ORDER BY purpose")).rows;
 report.auditWriterInstalled=(await db.query("SELECT 1 FROM pg_trigger WHERE tgname='assign_audit_retention' AND tgrelid='privilege_audit_log'::regclass")).rowCount>0;
 report.minimalClosedRightsRecords=(await db.query('SELECT count(*)::int n FROM legal_closed_rights_records')).rows[0].n;
 const mapped=(await db.query('SELECT bucket,object_key,owner_user_id FROM owned_media_objects')).rows;
 const keys=new Set(mapped.map(r=>r.bucket+'\0'+r.object_key));
 const inventory=await inventoryHistoricalMedia(db);
 const personas=new Map((await db.query('SELECT id,user_id FROM verse_sub_accounts')).rows.map(x=>[String(x.id),String(x.user_id)]));
 const byKey=new Map(inventory.records.map(x=>[x.bucket+'\0'+x.objectKey,x]));
 report.mappingProvenanceMismatches=mapped.filter(x=>!byKey.has(x.bucket+'\0'+x.object_key)||corroborateHistoricalOwner(byKey.get(x.bucket+'\0'+x.object_key),personas)!==String(x.owner_user_id)).length;
 const privateInventory='/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/closure-20260908/media-inventory.json';
 fs.writeFileSync(privateInventory,JSON.stringify(inventory)+'\n',{flag:'wx',mode:0o600});
 const unmapped=inventory.records.filter(r=>!keys.has(r.bucket+'\0'+r.objectKey));
 report.media={objects:inventory.records.length,registered:mapped.length,unregistered:unmapped.length,
  unreferenced:unmapped.filter(r=>!r.sources.length).length,
  separateResourceOrChannelAuthority:unmapped.filter(r=>r.domains.some(d=>['resource','channel_attachment'].includes(d))).length,
  remainingReferencedDomains:{},missing:inventory.missing,unresolved:inventory.unresolved};
 for(const r of unmapped.filter(r=>r.sources.length&&!r.domains.some(d=>['resource','channel_attachment'].includes(d))))
  for(const domain of r.domains)report.media.remainingReferencedDomains[domain]=(report.media.remainingReferencedDomains[domain]||0)+1;
 const unresolved=unmapped.filter(x=>x.sources.length&&!x.domains.some(d=>['resource','channel_attachment'].includes(d)));
 report.unresolvedGenericContainment={count:unresolved.length,replacementAuthorityDenied:0,sourceRightsResolved:0,deploymentRequired:true};
 for(const x of unresolved){const r=(await db.query('SELECT authorize_public_resource_media($1,$2) allowed',[x.bucket,x.objectKey])).rows[0];if(r.allowed!==true)report.unresolvedGenericContainment.replacementAuthorityDenied++;}
 report.regionEvidenceColumns=(await db.query("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('rora','user_profiles','sessions') AND column_name ~* '(country|region|geo|locale)'")).rows;
 report.providerRouting=(await db.query("SELECT workload,call_role,provider_id,model_policy_key,enabled FROM intelligence_routing_rules WHERE revision_id IN (SELECT id FROM intelligence_routing_revisions WHERE status='active') ORDER BY workload,call_role")).rows;
 report.bucketFamilies=(await db.query("SELECT b.id,b.public,count(o.id)::int objects FROM storage.buckets b LEFT JOIN storage.objects o ON o.bucket_id=b.id GROUP BY b.id,b.public ORDER BY b.id")).rows;
 for(const row of report.migrations){const file=row.id.split(':')[2];const digest=createHash('sha256').update(fs.readFileSync(new URL('backend-logic/scripts/sql/'+file,root))).digest('hex');if(digest!==row.sha256)throw new Error('immutable_migration_hash_changed');}
 report.ledgerHashesVerified=report.migrations.length;
 await db.query('COMMIT');
 const response=await fetch('https://api.rorasocial.com/health',{signal:AbortSignal.timeout(15000)});
 report.publicBackendHealthStatus=response.status;
 if(report.migrations.length!==6||report.birthdayTriggerInstalled||report.optionalAuthorityEnabled||report.media.registered!==133||response.status!==200)throw new Error('unexpected_final_state');
}finally{
 await db.end();
 fs.writeFileSync(new URL('../production-closure-state.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
}
process.stdout.write(JSON.stringify(report)+'\n');
