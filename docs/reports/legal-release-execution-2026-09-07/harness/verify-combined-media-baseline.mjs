// Read-only combined baseline; object/account identifiers stay outside Git.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {inventoryHistoricalMedia} from '../../../../backend-logic/scripts/inventoryHistoricalMedia.mjs';
const root=new URL('../../../../',import.meta.url), require=createRequire(new URL('backend-logic/package.json',root));
const env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));
const target=new URL(env.DATABASE_URL);if(target.hostname!=='rora-data-vps.tail3e8e6b.ts.net'||target.pathname!=='/postgres')throw new Error('unexpected_target');
process.env.SUPABASE_URL=env.SUPABASE_URL;process.env.RORA_PUBLIC_MEDIA_ORIGIN='https://api.rorasocial.com';
const db=new (require('pg').Client)({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000,application_name:'rora_combined_media_readonly'});
const sha=b=>createHash('sha256').update(b).digest('hex');
const privateRoot='/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/media-integration-20260908/';
const report={observedAt:new Date().toISOString(),readOnly:true,target:target.hostname};
try{
 await db.connect();await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;SET LOCAL statement_timeout='120s'");
 report.identity=(await db.query("SELECT current_database() database,current_user actor,current_setting('server_version') version")).rows[0];
 report.ledger=(await db.query('SELECT id,sha256,applied_at FROM rora_legal_migrations ORDER BY applied_at')).rows;
 for(const row of report.ledger)if(sha(fs.readFileSync(new URL('backend-logic/scripts/sql/'+row.id.split(':')[2],root)))!==row.sha256)throw new Error('immutable_ledger_changed');
 report.inventoryArtifact={path:'backend-logic/scripts/sql/2026-09-08_owned_media_historical_inventory.sql',sha256:sha(fs.readFileSync(new URL('backend-logic/scripts/sql/2026-09-08_owned_media_historical_inventory.sql',root))),ledgerEntry:report.ledger.find(r=>r.id.includes('owned_media_historical_inventory'))||null};
 report.buckets=(await db.query('SELECT b.id,b.public,count(o.id)::int objects FROM storage.buckets b LEFT JOIN storage.objects o ON o.bucket_id=b.id GROUP BY b.id,b.public ORDER BY b.id')).rows;
 report.classifications=(await db.query('SELECT audience,provenance,count(*)::int objects,min(created_at) first_created,max(created_at) last_created,sum(cardinality(legacy_urls))::int legacy_url_count FROM owned_media_objects GROUP BY audience,provenance ORDER BY provenance')).rows;
 const objects=(await db.query('SELECT * FROM owned_media_objects ORDER BY bucket,object_key')).rows;
 const inventory=await inventoryHistoricalMedia(db),prior=JSON.parse(fs.readFileSync('/home/iamnaym0ri/.codex/rora-legal-release-2026-09-07/closure-20260908/media-inventory.json'));
 const key=o=>(o.bucket+'\0'+(o.object_key||o.objectKey));const current=new Map(objects.map(o=>[key(o),o]));
 const changed=prior.records.map(o=>({bucket:o.bucket,objectKey:o.objectKey,priorReferenced:o.sources.length>0,priorDomains:o.domains,current:current.get(key(o))||null}));
 report.joinedClasses={};for(const row of changed){const c=[row.priorReferenced?'referenced':'unreferenced',row.current?.provenance||'unregistered'].join(' -> ');report.joinedClasses[c]=(report.joinedClasses[c]||0)+1;}
 report.independentSourceEvidence={objects:0,withLicensedSourceRows:0,withAnyCurrentReference:0};
 const inv=new Map(inventory.records.map(o=>[key(o),o]));
 for(const o of objects.filter(o=>o.audience==='independent')){report.independentSourceEvidence.objects++;const i=inv.get(key(o));if(i?.sources.some(s=>s.domain==='licensed_seed'))report.independentSourceEvidence.withLicensedSourceRows++;if(i?.sources.length)report.independentSourceEvidence.withAnyCurrentReference++;}
 report.currentAuthorization=(await db.query("SELECT audience,provenance,count(*)::int objects,count(*) FILTER(WHERE EXISTS(SELECT 1 FROM authorize_owned_media(o.id,NULL)))::int anonymous_allowed,count(*) FILTER(WHERE owner_user_id IS NOT NULL AND EXISTS(SELECT 1 FROM authorize_owned_media(o.id,o.owner_user_id)))::int owner_allowed FROM owned_media_objects o GROUP BY audience,provenance ORDER BY provenance")).rows;
 report.currentReferenceFunction=(await db.query("SELECT pg_get_functiondef('authorize_owned_media(uuid,bigint)'::regprocedure) source")).rows[0].source;
 const functionSource=report.currentReferenceFunction;report.currentReferenceFunction={sha256:sha(functionSource),usesExactCompatibilityHelper:functionSource.includes('media_value_references_v1'),usesUuidSubstring:functionSource.includes("o.id::text||'%'")};
 report.licenseMetadataColumns=(await db.query("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema='public' AND table_name IN ('verse_aesthetics_seed','verse_seed_assets','verses') AND column_name~'(licen|source|attrib|permi)' ORDER BY table_name,column_name")).rows;
 report.selected=(await db.query('SELECT terms_id,privacy_id FROM legal_current_documents')).rows[0];
 const privateData={inventory,objects,joined:changed,authorizationFunction:functionSource};
 const bytes=JSON.stringify(privateData)+'\n';fs.writeFileSync(privateRoot+'baseline.json',bytes,{mode:0o600,flag:'wx'});report.privateInventorySha256=sha(bytes);
 await db.query('COMMIT');
 report.existingPreparationIdentitiesVerified=report.ledger.length;
 report.inventoryActionDisposition=report.inventoryArtifact.ledgerEntry?'ledger recorded; see identity':'Reported external SQL; current classified rows corroborate its effect, but no entry in the legal migration ledger. Do not replay or claim a seventh ledger migration.';
}finally{await db.end();fs.writeFileSync(new URL('../production-media-baseline.json',import.meta.url),JSON.stringify(report,null,2)+'\n');}
process.stdout.write(JSON.stringify(report,null,2)+'\n');
