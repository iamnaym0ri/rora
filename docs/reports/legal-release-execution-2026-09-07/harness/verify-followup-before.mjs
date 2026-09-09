// Read-only, count/hash-only final observation; no credentials or object URLs.
import fs from 'node:fs';
import { createRequire } from 'node:module';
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
 report.optionalAuthorityEnabled = (await db.query('SELECT enabled FROM audience_processing_authority UNION ALL SELECT enabled FROM admin_retention_rules')).rows.some(r=>r.enabled);
 const mapped=(await db.query('SELECT bucket,object_key FROM owned_media_objects')).rows;
 const keys=new Set(mapped.map(r=>r.bucket+'\0'+r.object_key));
 const inventory=await inventoryHistoricalMedia(db);
 const unmapped=inventory.records.filter(r=>!keys.has(r.bucket+'\0'+r.objectKey));
 report.media={objects:inventory.records.length,registered:mapped.length,unregistered:unmapped.length,
  unreferenced:unmapped.filter(r=>!r.sources.length).length,
  separateResourceOrChannelAuthority:unmapped.filter(r=>r.domains.some(d=>['resource','channel_attachment'].includes(d))).length,
  remainingReferencedDomains:{},missing:inventory.missing,unresolved:inventory.unresolved};
 for(const r of unmapped.filter(r=>r.sources.length&&!r.domains.some(d=>['resource','channel_attachment'].includes(d))))
  for(const domain of r.domains)report.media.remainingReferencedDomains[domain]=(report.media.remainingReferencedDomains[domain]||0)+1;
 await db.query('COMMIT');
 const response=await fetch('https://api.rorasocial.com/health',{signal:AbortSignal.timeout(15000)});
 report.publicBackendHealthStatus=response.status;
 if(report.migrations.length!==5||report.birthdayTriggerInstalled||report.optionalAuthorityEnabled||report.media.registered!==133||response.status!==200)throw new Error('unexpected_final_state');
}finally{
 await db.end();
 fs.writeFileSync(new URL('../production-followup-before.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
}
process.stdout.write(JSON.stringify(report)+'\n');
