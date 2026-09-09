import fs from 'node:fs';import {createRequire} from 'node:module';const require=createRequire(new URL('../../../../backend-logic/package.json',import.meta.url));const env=require('dotenv').parse(fs.readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env'));const db=new (require('pg').Client)({connectionString:env.DATABASE_URL,connectionTimeoutMillis:10000});await db.connect();
try{await db.query('BEGIN READ ONLY');const rows=(await db.query(`SELECT p.verse_id context_label,p.verse_type,p.verse_subaccount_id IS NULL persona_missing,a.user_id=p.user_id persona_author_matches,
 a.versetype persona_type,a.verse_id IS NULL persona_context_null,
 count(DISTINCT p.id)::int posts, count(DISTINCT o.id)::int objects
 FROM owned_media_objects o JOIN rora_posts p ON p.user_id=o.owner_user_id AND media_value_references_v1(p.media,o)
 LEFT JOIN verse_sub_accounts a ON a.id=p.verse_subaccount_id
 WHERE o.provenance='historical-server-path-and-authored-row:2026-09-07'
 GROUP BY p.verse_id,p.verse_type,p.verse_subaccount_id IS NULL,a.user_id=p.user_id,a.versetype,a.verse_id IS NULL`)).rows;
 const predefined=(await db.query('SELECT slug,template_key,status,count(*)::int rows FROM verses WHERE is_predefined GROUP BY slug,template_key,status')).rows;
 const report={observedAt:new Date().toISOString(),readOnly:true,rows,predefined};fs.writeFileSync(new URL('../legacy-post-context-audit.json',import.meta.url),JSON.stringify(report,null,2)+'\n');process.stdout.write(JSON.stringify(report)+'\n');await db.query('COMMIT');}finally{await db.end();}
