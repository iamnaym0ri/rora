// One-shot read-only cancellation/absence correlation for one owner-named operation.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { databaseTimestampParser } from '../../../../backend-logic/scripts/mainAcceptanceCorrelationReadonly.mjs';
const require = createRequire(new URL('../../../../backend-logic/package.json', import.meta.url));
const { Client } = require('pg');
const [operation, userArg, output] = process.argv.slice(2);
const user = Number(userArg);
if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(operation ?? '')
  || ![30,54].includes(user) || !output?.startsWith('/tmp/rora-c7-a-')) throw new Error('scope_invalid');
const client = new Client({connectionString:process.env.DATABASE_URL,
  application_name:'rora_c7_r2_cancellation_one_shot_readonly',connectionTimeoutMillis:10000,
  query_timeout:15000,types:{getTypeParser:databaseTimestampParser}});
let stage='connect';
try {
  await client.connect();
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL timezone='UTC'; SET LOCAL statement_timeout='12s'; SET LOCAL lock_timeout='2s'");
  const q=async(name,sql,args=[])=>{stage=name;return(await client.query(sql,args)).rows;};
  const clock=(await q('clock',"SELECT clock_timestamp() AS checked_at_utc,current_setting('transaction_read_only') AS read_only"))[0];
  const counts=(await q('counts',`SELECT
    (SELECT count(*) FROM main_messages WHERE sender_id=$1 AND client_operation_id=$2::uuid) AS message_count,
    (SELECT count(*) FROM client_operation_receipts WHERE user_id=$1 AND kind='main_message' AND operation_id=$2::uuid) AS receipt_count,
    (SELECT count(*) FROM client_operation_tombstones WHERE user_id=$1 AND kind='main_message' AND operation_id=$2::uuid) AS tombstone_count`,[user,operation]))[0];
  const tombstones=await q('tombstones',`SELECT user_id,kind,left(operation_id::text,8) AS operation_prefix,cancelled_at
    FROM client_operation_tombstones WHERE user_id=$1 AND kind='main_message' AND operation_id=$2::uuid`,[user,operation]);
  const messages=await q('messages',`SELECT id,thread_id,sender_id,created_at,visible_at,left(client_operation_id::text,8) AS operation_prefix
    FROM main_messages WHERE sender_id=$1 AND client_operation_id=$2::uuid ORDER BY id LIMIT 21`,[user,operation]);
  const receipts=await q('receipts',`SELECT user_id,kind,left(operation_id::text,8) AS operation_prefix,result_id,created_at
    FROM client_operation_receipts WHERE user_id=$1 AND kind='main_message' AND operation_id=$2::uuid`,[user,operation]);
  await client.query('ROLLBACK');
  const result={schema:'rora-c7-r2-cancellation-correlation/1',...clock,user_id:user,operation_prefix:operation.slice(0,8),
    full_operation_id_matched:true,counts,tombstones,messages,receipts,production_mutations:false,
    evidence_limit:'Retained cancellation and acceptance records as of check. Tombstones have no thread column; named case attribution is owner-relayed. Absence of accepted rows does not prove no HTTP request was attempted or certify local deletion.'};
  writeFileSync(output,JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
  process.stdout.write(JSON.stringify(result)+'\n');
} catch(error) {
  await client.query('ROLLBACK').catch(()=>{});
  process.stdout.write(JSON.stringify({failed_stage:stage,code:/^[A-Z0-9]{5}$/.test(error.code??'')?error.code:'CHECK_FAILED',raw_error_omitted:true})+'\n');
  process.exitCode=1;
} finally {await client.end().catch(()=>{});}
