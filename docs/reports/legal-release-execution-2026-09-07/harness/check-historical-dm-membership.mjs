import fs from 'node:fs';import {createRequire} from 'node:module';const require=createRequire(new URL('../../../../backend-logic/package.json',import.meta.url));const env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));const db=new (require('pg').Client)({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000});await db.connect();
try{await db.query('BEGIN READ ONLY');const rows=(await db.query(`SELECT
 CASE WHEN a.user_id=o.owner_user_id THEN 'sender' ELSE 'recipient' END role,
 a.deactivated_at IS NOT NULL persona_deactivated,v.status verse_status,
 count(vm.*)::int user_membership_count,
 bool_or(vm.status='active') active_user_membership,
 bool_or(vm.subaccount_id=a.id AND vm.status='active') active_exact_persona_membership
 FROM owned_media_objects o JOIN dm_messages msg ON split_part(msg.media_url,'?',1)=ANY(o.legacy_urls)
 OR (o.provenance LIKE '%dm-attachment-authored-row' AND split_part(msg.media_url,'?',1)='https://tsghhaohnxlbdsrawsbc.supabase.co/storage/v1/object/public/'||o.bucket||'/'||o.object_key)
 JOIN dm_members d ON d.thread_id=msg.thread_id JOIN verse_sub_accounts a ON a.id=d.subaccount_id JOIN verses v ON v.verse_id=a.verse_id
 LEFT JOIN verse_memberships vm ON vm.user_id=a.user_id AND vm.verse_id=a.verse_id
 WHERE o.provenance='historical-inventory-classified:2026-09-08/dm-attachment-authored-row'
 GROUP BY o.id,a.id,v.status`)).rows;const report={observedAt:new Date().toISOString(),readOnly:true,participants:rows};fs.writeFileSync(new URL('../historical-dm-membership.json',import.meta.url),JSON.stringify(report,null,2)+'\n');process.stdout.write(JSON.stringify(report)+'\n');await db.query('COMMIT');}finally{await db.end();}
