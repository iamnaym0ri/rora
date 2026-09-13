import {safetyFenceSql} from './riskSafetyFenceSql.mjs';
import {policySql} from './riskPolicySql.mjs';
import {safetySql} from './riskSafetySql.mjs';
import {discordSql} from './riskDiscordSql.mjs';
import {learningSql} from './riskLearningSql.mjs';
import {ageSql} from './riskAgeSql.mjs';
import {blockOperationsSql} from './riskBlockOperationsSql.mjs';
import {blockSql} from './riskBlockSql.mjs';
// Small compatible SQL changes, applied directly with target, drift and ledger checks.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import dotenv from 'dotenv';
import pg from 'pg';
export const essentialSql = `
CREATE TABLE public.essential_worker_state (
 name text PRIMARY KEY, token uuid, lease_until timestamptz,
 last_started_at timestamptz, last_succeeded_at timestamptz, next_due_at timestamptz,
 first_failed_at timestamptz, error_code text, runs bigint NOT NULL DEFAULT 0,
 summary jsonb NOT NULL DEFAULT '{}'
);
ALTER TABLE public.essential_worker_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.essential_worker_state FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.essential_worker_state TO service_role;
CREATE FUNCTION public.essential_worker_v1(p_name text,p_action text,p_token uuid DEFAULT NULL,p_summary jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r public.essential_worker_state; new_token uuid;
BEGIN
 IF p_name !~ '^essential\\.[a-z_]{1,50}$' THEN RAISE EXCEPTION 'invalid_worker'; END IF;
 IF p_action='claim' THEN
  INSERT INTO public.essential_worker_state(name) VALUES(p_name) ON CONFLICT DO NOTHING;
  SELECT * INTO r FROM public.essential_worker_state WHERE name=p_name FOR UPDATE;
  IF r.lease_until>clock_timestamp() OR r.next_due_at>clock_timestamp() THEN RETURN NULL; END IF;
  new_token:=gen_random_uuid();
  UPDATE public.essential_worker_state SET token=new_token,lease_until=clock_timestamp()+interval '2 minutes',last_started_at=clock_timestamp(),runs=runs+1 WHERE name=p_name RETURNING * INTO r;
 ELSIF p_action='renew' THEN
  UPDATE public.essential_worker_state SET lease_until=clock_timestamp()+interval '2 minutes'
    WHERE name=p_name AND token=p_token AND lease_until>clock_timestamp() RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'worker_claim_lost'; END IF;
 ELSIF p_action IN ('succeeded','failed') THEN
  UPDATE public.essential_worker_state SET token=NULL,lease_until=NULL,next_due_at=clock_timestamp()+interval '60 seconds',
   last_succeeded_at=CASE WHEN p_action='succeeded' THEN clock_timestamp() ELSE last_succeeded_at END,
   first_failed_at=CASE WHEN p_action='failed' THEN coalesce(first_failed_at,clock_timestamp()) ELSE NULL END,
   error_code=CASE WHEN p_action='failed' THEN left(coalesce(p_summary->>'code','essential_job_failed'),80) ELSE NULL END,
   summary=p_summary-'code'
   WHERE name=p_name AND token=p_token AND lease_until>clock_timestamp() RETURNING * INTO r;
  IF NOT FOUND THEN RAISE EXCEPTION 'worker_claim_lost'; END IF;
 ELSE RAISE EXCEPTION 'invalid_worker_action'; END IF;
 RETURN to_jsonb(r);
END $$;
REVOKE ALL ON FUNCTION public.essential_worker_v1(text,text,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.essential_worker_v1(text,text,uuid,jsonb) TO service_role;
`;
export const changes = { A02: essentialSql, A03: blockSql, A03_calls: blockOperationsSql, A04: ageSql, A05: learningSql, A06: discordSql, A09: safetySql, A05_policy: policySql, A09_fence: safetyFenceSql };
export async function openRiskDatabase() {
 const env=dotenv.parse(fs.readFileSync(new URL('../.env',import.meta.url)));
 const target=new URL(env.DATABASE_URL);
 if(target.hostname!=='rora-data-vps.tail3e8e6b.ts.net'||target.pathname!=='/postgres') throw Error('unexpected_target');
 const db=new pg.Client({connectionString:env.DATABASE_URL,connectionTimeoutMillis:8000,application_name:'rora_risk_repair'});
 await db.connect();return db;
}
export async function applyRiskChange(key,{apply=false}={}) {
 const sql=changes[key];if(!sql) throw Error('unknown_change');
 const id=`2026-09-12:risk-${key.toLowerCase()}-v1`,sha256=createHash('sha256').update(sql).digest('hex');
 const db=await openRiskDatabase();
 try {
  await db.query('BEGIN');await db.query("SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='30s'; SELECT pg_advisory_xact_lock(hashtextextended('rora-legal-schema-release',0))");
  const identity=(await db.query('SELECT current_database() db,current_user actor')).rows[0];
  if(identity.db!=='postgres'||identity.actor!=='postgres') throw Error('unexpected_identity');
  const hub=(await db.query("SELECT sha256 FROM rora_legal_migrations WHERE id='2026-09-12:hub-and-discord-contracts-v1'")).rows[0];
  if(hub?.sha256!=='0fda9c206a75b22ca074b8247bed56cb0f6d4e7dfd559d49ba8208d1a12da660') throw Error('hub_ledger_drift');
  const old=(await db.query('SELECT * FROM rora_legal_migrations WHERE id=$1',[id])).rows[0];
  if(old&&old.sha256!==sha256) throw Error('repair_ledger_drift');
  if(old||!apply){await db.query('ROLLBACK');return {id,sha256,state:old?'already_applied':'prepared',appliedAt:old?.applied_at};}
  await db.query(sql);await db.query('INSERT INTO rora_legal_migrations(id,sha256) VALUES($1,$2)',[id,sha256]);
  await db.query("NOTIFY pgrst, 'reload schema'");await db.query('COMMIT');return {id,sha256,state:'committed',appliedAt:new Date().toISOString()};
 } catch(error){await db.query('ROLLBACK');throw error;}finally{await db.end();}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
 applyRiskChange(process.argv[2],{apply:process.argv.includes('--apply')}).then(result=>process.stdout.write(JSON.stringify(result)+'\n')).catch(error=>{process.stderr.write(JSON.stringify({error:error.code||error.message})+'\n');process.exitCode=1;});
}
