// Quarantine restoration only. The authority snapshot is fresh, restricted,
// and independently hashed; an old backup cannot provide its own exclusions.
import {createHash} from 'node:crypto';
export const snapshotHash=bytes=>createHash('sha256').update(bytes).digest('hex');
export function validateRestoreSnapshot(snapshot,{now=new Date()}={}){
 const age=+now-Date.parse(snapshot.capturedAt);
 if(snapshot.schema!==3||!Number.isFinite(age)||age<0||age>3600000||!snapshot.authorityReference)throw new Error('fresh_restore_authority_required');
 for(const key of ['accounts','removedMedia','liveObjects','adminControls','reviewedRecords','closedRightsRecords','currentControls','verseStates'])if(!Array.isArray(snapshot[key]))throw new Error('incomplete_restore_authority');
 if(snapshot.accounts.some(a=>!Number.isSafeInteger(Number(a.id))||Number(a.id)<1||typeof a.hidden!=='boolean'))throw new Error('invalid_restore_accounts');
 return snapshot;
}
export function restorationObjectDecision(snapshot,bucket,key){
 validateRestoreSnapshot(snapshot);
 if(snapshot.removedMedia.some(o=>o.bucket===bucket&&o.object_key===key))return 'exclude_removed';
 if(!snapshot.liveObjects.some(o=>o.bucket===bucket&&o.object_key===key))return 'exclude_absent_or_unclassified';
 return 'quarantine_only'; // Presence is not audience/ownership authorization.
}
export async function applyRestorePrivacyOverlay(db,snapshot){
 validateRestoreSnapshot(snapshot);
 const identity=(await db.query('SELECT current_database() AS name')).rows[0];
 if(!/^rora_restore_[a-z0-9_]+$/.test(identity.name))throw new Error('quarantine_database_required');
 await db.query('BEGIN');
 try{
  await db.query("SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='60s'");
  const present=snapshot.accounts.map(a=>String(a.id)),hidden=snapshot.accounts.filter(a=>a.hidden).map(a=>String(a.id));
  await db.query(`INSERT INTO account_restore_restrictions(user_id,restoration_reference,reason,captured_at,review_after)
    SELECT id,$1,CASE WHEN id=ANY($2::bigint[]) THEN 'restricted_at_restore' ELSE 'no_longer_present' END,$4::timestamptz,$4::timestamptz+interval '1 day'
    FROM rora WHERE NOT id=ANY($3::bigint[]) OR id=ANY($2::bigint[])
    ON CONFLICT(user_id) DO UPDATE SET restoration_reference=excluded.restoration_reference,reason=excluded.reason,captured_at=excluded.captured_at,review_after=excluded.review_after`,
    [snapshot.authorityReference,hidden,present,snapshot.capturedAt]);
  // Current restrictions and holds are independent. Never clear unrelated
  // restrictions from the backup when overlaying a fresh decision.
  const controlTables={safety_media_holds:['case_reference','bucket','object_key'],copyright_use_restrictions:['case_reference','source_table','source_id','object_scope'],copyright_media_holds:['case_reference','bucket','object_key'],verse_platform_containment:['verse_id'],media_storage_fences:['bucket','object_key']};
  for(const item of snapshot.currentControls){
   const keys=controlTables[item.table];if(!keys)throw new Error('invalid_restore_control');
   const {rows}=await db.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND is_generated='NEVER'",[item.table]);
   const cols=rows.map(r=>r.column_name).filter(k=>Object.hasOwn(item.record,k));
   if(!keys.every(k=>cols.includes(k)))throw new Error('restore_control_schema_missing');
   const quote=s=>'"'+s.replaceAll('"','""')+'"';
   await db.query(`INSERT INTO public.${item.table} (${cols.map(quote)}) SELECT ${cols.map(quote)} FROM jsonb_populate_record(NULL::public.${item.table},$1::jsonb) ON CONFLICT (${keys.map(quote)}) DO UPDATE SET ${cols.filter(k=>!keys.includes(k)).map(k=>`${quote(k)}=EXCLUDED.${quote(k)}`).join(',')}`,[item.record]);
  }
  for(const verse of snapshot.verseStates)await db.query('UPDATE verses SET status=$2,visibility=$3 WHERE verse_id=$1',[verse.verse_id,verse.status,verse.visibility]);
  // No replayed cookies, signup/verification tokens or public bucket flags.
  await db.query('DELETE FROM session; DELETE FROM pending_signups; DELETE FROM email_verification_codes; UPDATE storage.buckets SET public=false');
  // Only restored metadata exists at this stage. The separate importer skips
  // these bytes. Supabase otherwise forbids raw metadata deletes to prevent
  // orphaned live objects; this setting is LOCAL to a quarantine transaction.
  await db.query("SET LOCAL storage.allow_delete_query='true'");
  for(const o of snapshot.removedMedia){
   await db.query('DELETE FROM storage.objects WHERE bucket_id=$1 AND name=$2',[o.bucket,o.object_key]);
   await db.query('UPDATE owned_media_objects SET deleted_at=coalesce(deleted_at,clock_timestamp()) WHERE bucket=$1 AND object_key=$2',[o.bucket,o.object_key]);
   await db.query('INSERT INTO media_erasure_ledger(bucket,object_key,request_id,removed_at,review_after) VALUES($1,$2,$3,$4,$5) ON CONFLICT(bucket,object_key) DO NOTHING',
    [o.bucket,o.object_key,o.request_id,o.removed_at,o.review_after]);
  }
  const tables={note:['user_case_notes','id'],audit:['privilege_audit_log','id'],audience:['platform_audience_daily','day']};
  for(const c of snapshot.adminControls){
   const table=tables[c.record_kind];if(!table)throw new Error('unknown_restore_record');
   if(c.state==='removed')await db.query(`DELETE FROM public.${table[0]} WHERE ${table[1]}::text=$1`,[c.record_key]);
  }
  for(const item of snapshot.reviewedRecords){
   const table=tables[item.kind];if(!table||item.kind==='audience')throw new Error('invalid_restored_correction');
   const record=item.record;if(String(record[table[1]])!==item.key)throw new Error('restored_correction_key_mismatch');
   // Only columns discovered from this exact schema can become identifiers.
   const {rows}=await db.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND is_generated='NEVER' AND column_name<>$2",table);
   const cols=rows.map(r=>r.column_name).filter(k=>Object.hasOwn(record,k));
   const quoted=s=>'"'+s.replaceAll('"','""')+'"';
   await db.query(`UPDATE public.${table[0]} existing SET ${cols.map(k=>`${quoted(k)}=fresh.${quoted(k)}`).join(',')} FROM jsonb_populate_record(NULL::public.${table[0]},$1::jsonb) fresh WHERE existing.${table[1]}::text=$2`,[record,item.key]);
  }
  for(const c of snapshot.adminControls){
   await db.query(`INSERT INTO admin_record_controls SELECT (jsonb_populate_record(NULL::admin_record_controls,$1::jsonb)).*
    ON CONFLICT(record_kind,record_key) DO UPDATE SET state=excluded.state,purpose=excluded.purpose,assessment_reference=excluded.assessment_reference,subject_ids=excluded.subject_ids,
    content_hash=excluded.content_hash,erasure_clearances=excluded.erasure_clearances,reviewed_at=excluded.reviewed_at,review_due_at=excluded.review_due_at,expires_at=excluded.expires_at,
    hold_reference=excluded.hold_reference,hold_until=excluded.hold_until,hold_review_at=excluded.hold_review_at`,[c]);
  }
  // The fresh minimal index replaces the stale backup index, including early
  // removals, corrections and current holds. No closed case is resurrected.
  await db.query('DELETE FROM legal_closed_rights_records');
  for (const record of snapshot.closedRightsRecords) await db.query('INSERT INTO legal_closed_rights_records SELECT (jsonb_populate_record(NULL::legal_closed_rights_records,$1::jsonb)).*', [record]);
  const counts=(await db.query("SELECT (SELECT count(*)::int FROM account_restore_restrictions) restricted_accounts,(SELECT count(*)::int FROM storage.buckets WHERE public) public_buckets,(SELECT count(*)::int FROM session) sessions")).rows[0];
  if(counts.public_buckets||counts.sessions)throw new Error('restore_privacy_overlay_failed');
  await db.query('COMMIT');return {...counts,state:'quarantine_only',authorityReference:snapshot.authorityReference};
 }catch(e){await db.query('ROLLBACK');throw e;}
}

export async function verifyRecoverySchema(db,changes){
 const ledger=(await db.query("SELECT id,sha256 FROM rora_legal_migrations WHERE id LIKE '2026-09-12:%'")).rows;
 for(const [key,sql] of Object.entries(changes)){
  const id=`2026-09-12:risk-${key.toLowerCase()}-v1`;
  if(!ledger.some(row=>row.id===id&&row.sha256===snapshotHash(sql)))throw Error('recovery_point_schema_requires_isolated_upgrade_rehearsal');
 }
 const definition=(await db.query("SELECT pg_get_functiondef('account_is_hidden(bigint)'::regprocedure) value")).rows[0].value;
 if(!definition.includes('account_restore_restrictions'))throw Error('restoration_read_restriction_missing');
}
