// C7 evidence only. Explicit projections omit content, tokens, URLs and full operation IDs.
// Run with the existing private env file; every query shares one READ ONLY transaction.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(new URL('../../../backend-logic/package.json', import.meta.url));
const { Client } = require('pg');
const ids = "('287','288','290','291','292','295','296','297','298','300','301','302','303','304','305','307','308','309')";
const queries = {
  clock: `SELECT clock_timestamp() AS collected_at, current_setting('transaction_read_only') AS transaction_read_only`,
  a1: `SELECT user_id,kind,left(operation_id::text,8) AS operation_prefix,cancelled_at,reason,
    (SELECT count(*) FROM main_messages m WHERE m.sender_id=t.user_id AND m.client_operation_id=t.operation_id) AS message_count,
    (SELECT count(*) FROM client_operation_receipts r WHERE r.user_id=t.user_id AND r.kind=t.kind AND r.operation_id=t.operation_id) AS receipt_count
    FROM client_operation_tombstones t WHERE user_id=28 AND kind='main_message' AND operation_id::text LIKE '779e7900%'`,
  messages: `SELECT id,thread_id,sender_id,created_at,visible_at,left(client_operation_id::text,8) AS operation_prefix,
    (SELECT count(*) FROM main_messages d WHERE d.sender_id=m.sender_id AND d.client_operation_id=m.client_operation_id) AS same_operation_rows
    FROM main_messages m WHERE id::text IN ${ids} ORDER BY id`,
  admissions: `SELECT a.id AS admission_id,a.subject_type,a.subject_id,a.owner_user_id,a.revision,a.state,a.hold_reason,a.admitted_at,a.decided_at,a.released_at,
    a.assessment->'timings' AS timings,
    (SELECT jsonb_agg(jsonb_build_object('mime',o->>'mime','bytes',o->'bytes','class',o->>'class','digest_prefix',left(o->>'sha256',12))) FROM jsonb_array_elements(a.objects) o) AS objects,
    (SELECT jsonb_object_agg(key,value - 'operationRef') FROM jsonb_each(a.assessment->'capabilities')) AS capabilities
    FROM media_admissions a WHERE a.subject_type='main_dm_message' AND a.subject_id IN ${ids} ORDER BY a.subject_id::bigint`,
  jobs: `SELECT id,subject_id,admission_id,status,attempts,claimed_at,available_at,created_at,updated_at,
    result->'timings' AS timings,result->>'outcome' AS outcome,result->>'action' AS action,result->>'reason' AS reason
    FROM moderation_media_jobs WHERE subject_type='main_dm_message' AND subject_id IN ${ids} ORDER BY subject_id::bigint,id`,
  screening: `SELECT DISTINCT a.subject_id,s.capability,s.provider,s.model,s.owner_user_id,s.status,left(s.sha256,12) AS digest_prefix,
    s.submitted_at,s.completed_at,s.created_at,s.updated_at,s.coverage
    FROM media_admissions a CROSS JOIN LATERAL jsonb_array_elements(a.objects) o
    JOIN media_screening_results s ON s.sha256=o->>'sha256' AND s.owner_user_id=a.owner_user_id
    WHERE a.subject_type='main_dm_message' AND a.subject_id IN ${ids} ORDER BY a.subject_id`,
  outbox: `SELECT id,admission_id,subject_id,delivery,created_at,available_at,attempts,done_at,
    (SELECT jsonb_agg(k ORDER BY k) FROM jsonb_object_keys(effects) k) AS effect_names,
    last_error IS NOT NULL AS has_error FROM media_safety_release_outbox WHERE subject_type='main_dm_message' AND subject_id IN ${ids} ORDER BY subject_id::bigint,id`,
  a7_inbox: `SELECT id,user_id,actor_id,event_type,status,target_type,target_id,idempotency_key,created_at,read_at,resolved_at
    FROM inbox_events WHERE idempotency_key LIKE 'dm:307:%' OR idempotency_key LIKE 'dm:308:%' ORDER BY id`,
  a7_push: `SELECT p.id,p.event_id,p.user_id,p.category,p.state,p.attempts,p.created_at,p.accepted_at,p.terminal_at,p.updated_at,p.terminal_reason,p.last_error_code,p.outcome_uncertain,
    p.provider_message_id IS NOT NULL AS has_provider_receipt,i.platform,i.provider,i.environment,i.protocol
    FROM push_deliveries p LEFT JOIN push_installations i ON i.installation_id=p.installation_id
    WHERE p.event_id IN (SELECT id FROM inbox_events WHERE idempotency_key LIKE 'dm:307:%' OR idempotency_key LIKE 'dm:308:%') ORDER BY p.id`,
  a7_jobs: `SELECT message_id,user_id,created_at,expires_at,state,attempts,next_attempt_at,last_error_code FROM main_message_notification_jobs WHERE message_id IN (307,308) ORDER BY message_id,user_id`,
  android_a7_messages: `SELECT m.id,m.thread_id,m.sender_id,m.created_at,m.visible_at,left(m.client_operation_id::text,8) AS operation_prefix,
    a.state AS admission_state,a.hold_reason FROM main_messages m LEFT JOIN media_admissions a ON a.subject_type='main_dm_message' AND a.subject_id=m.id::text
    WHERE m.sender_id=54 AND m.created_at >= '2026-10-07T23:43:00Z' AND m.created_at < '2026-10-08T06:30:00Z' ORDER BY m.id`,
  android_a7_receipts: `SELECT kind,left(operation_id::text,8) AS operation_prefix,result_id,created_at FROM client_operation_receipts
    WHERE user_id=54 AND kind='main_message' AND created_at >= '2026-10-07T23:43:00Z' AND created_at < '2026-10-08T06:30:00Z' ORDER BY created_at`,
  android_a7_admissions: `SELECT id,subject_type,subject_id,state,hold_reason,admitted_at,released_at FROM media_admissions
    WHERE owner_user_id=54 AND admitted_at >= '2026-10-07T23:43:00Z' AND admitted_at < '2026-10-08T06:30:00Z' ORDER BY admitted_at`,
  known_extra_sends: `SELECT id,thread_id,sender_id,created_at,left(client_operation_id::text,8) AS operation_prefix,
    (SELECT count(*) FROM main_messages d WHERE d.sender_id=m.sender_id AND d.client_operation_id=m.client_operation_id) AS same_operation_rows FROM main_messages m WHERE id IN (302,303,304) ORDER BY id`,
  fixture_accounts: `SELECT r.id,r.is_minor,r.age_band,p.profile_picture IS NOT NULL AS has_profile_picture,p.banner_picture IS NOT NULL AS has_banner_picture,p.background_image IS NOT NULL AS has_background,
    (SELECT count(*) FROM push_installations i WHERE i.user_id=r.id AND i.disabled_at IS NULL AND i.detached_at IS NULL) AS attached_installations
    FROM rora r LEFT JOIN user_profiles p ON p.user_id=r.id WHERE r.id IN (50,64) ORDER BY r.id`,
  fixture_group: `SELECT thread_id,user_id,role,closed_at FROM main_message_participants WHERE thread_id IN (208,209) ORDER BY thread_id,user_id`,
  fixture_verses: `SELECT v.id,v.verse_id,v.owner_user_id,v.status,v.visibility,v.is_predefined,v.template_key,
    (SELECT jsonb_agg(jsonb_build_object('id',s.id,'user_id',s.user_id,'deactivated',s.deactivated_at IS NOT NULL,'purged',s.purged_at IS NOT NULL)) FROM verse_sub_accounts s WHERE s.verse_id=v.id) AS members,
    (SELECT jsonb_agg(jsonb_build_object('id',ri.id,'recipe_key',ri.recipe_key,'variant_key',ri.variant_key,'status',ri.status)) FROM verse_recipe_instances ri WHERE ri.verse_id=v.id) AS recipes
    FROM verses v WHERE v.owner_user_id=50 AND v.id IN (291,292,293,294) ORDER BY v.id`,
  fixture_boards: `SELECT b.id,b.subaccount_id,s.verse_id,b.recipe_instance_id,b.is_private,b.cover_image_url IS NOT NULL AS has_cover_image,b.cover_media_url IS NOT NULL AS has_cover_media
    FROM verse_boards b JOIN verse_sub_accounts s ON s.id=b.subaccount_id WHERE s.user_id IN (50,64) ORDER BY b.id`,
};
const client = new Client({ connectionString: process.env.DATABASE_URL, application_name: 'rora_c7_bounded_readonly_evidence' });
await client.connect();
try {
  const result = await client.query(`BEGIN READ ONLY; SET LOCAL statement_timeout='20s'; ${Object.values(queries).join(';\n')}; ROLLBACK;`);
  const evidence = { schema: 'rora-c7-readonly-evidence/1', source: 'production PostgreSQL; metadata-only explicit projections', collectedAtUtc: new Date().toISOString(), queries: Object.fromEntries(Object.keys(queries).map((k,i)=>[k,result[i+2].rows])) };
  writeFileSync(new URL('./read-only-correlation.json', import.meta.url), JSON.stringify(evidence,null,2)+'\n');
  console.log(JSON.stringify({ collectedAtUtc:evidence.collectedAtUtc, counts:Object.fromEntries(Object.entries(evidence.queries).map(([k,v])=>[k,v.length])) }));
} finally { await client.end(); }
