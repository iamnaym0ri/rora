// Release 2.2.13 operator read helpers (retarget of release-2-2-9-application/tools/db.mjs 78096988…: evidence path and
// application_name only). Every query transaction is READ ONLY and rolled back. Credentials are read at use and
// never printed or copied.
import fs from 'node:fs';
import { createRequire } from 'node:module';
export const require = createRequire('/home/iamnaym0ri/rora-ps-release22/wt/backend-logic/package.json');
export const pg = require('pg');
const dotenv = require('dotenv');
export const BASE = '/home/iamnaym0ri/rora-ps-release22/wt/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-13-application';
export const CREDENTIAL_FILE = '/home/iamnaym0ri/projects/rora/backend-logic/.env'; // Owner-supplied path; read only.
export const env = () => dotenv.parse(fs.readFileSync(CREDENTIAL_FILE));
export async function ro(role, fn) {
 const connectionString = role==='audit' ? dotenv.parse(fs.readFileSync('/home/iamnaym0ri/.config/rora-sweep/audit-db.env')).AUDIT_DATABASE_URL : env().DATABASE_URL;
 const c = new pg.Client({connectionString,application_name:'rora-release2213-read',statement_timeout:30000});
 await c.connect();
 try {
  await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  if(['service_role','rora_media_worker'].includes(role)) await c.query('SET LOCAL ROLE '+role);
  const who=(await c.query('SELECT current_user AS role, current_setting(\'transaction_read_only\') AS readonly')).rows[0];
  if(who.readonly!=='on'||(role==='audit'&&who.role!=='rora_audit_ro')||(['service_role','rora_media_worker'].includes(role)&&who.role!==role)) throw Error('read identity mismatch');
  return {identity:who,...await fn(async(sql,params=[]) => (await c.query(sql,params)).rows,c)};
 } finally {await c.query('ROLLBACK').catch(()=>{});await c.end().catch(()=>{});}
}
export const save=(file,data)=>{fs.mkdirSync(BASE+'/'+file.split('/').slice(0,-1).join('/'),{recursive:true});fs.writeFileSync(BASE+'/'+file,JSON.stringify(data,null,2)+'\n',{mode:0o600});};
