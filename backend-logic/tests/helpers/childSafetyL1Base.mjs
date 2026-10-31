// The base schema the CHILD-SAFETY-L1 proofs share (tests/childSafetyL1Evidence.pgproof.mjs and
// tests/childSafetyR3Fence.pgproof.mjs): the live-shaped tables, roles and functions migrations 01 and 04 need,
// the LIVE byte-removal gate patched by MAIN-B5 D6, the live operator-session check and the live ban layer.
// Fixture rows are each proof's own. Moved verbatim out of childSafetyL1Evidence.pgproof.mjs (review R3-A).
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r/g, "");
const b5 = read("../../scripts/sql/MAIN_B5_2026-10-18_child_safety_preservation.sql");
const liveGate = read("../fixtures/mainBatch5LiveMediaRemovalGate.sql");
// The live ban layer (account_is_banned_v1, account_content_hidden_v1), verbatim
// from the migration that created it: what hides a banned account's existing
// content and media (the readers call account_content_hidden_v1; live 28 Oct:
// evidence/catalog/l1-quarantine-live-results.json).
const banLayer = read("../../scripts/sql/TRACK_B_2026-10-03_ban_hides_content.sql");
const banPredicates = banLayer.slice(banLayer.indexOf("CREATE OR REPLACE FUNCTION public.account_is_banned_v1"),
  banLayer.indexOf("-- 3. The content readers"));
// The live operator-session check, taken verbatim from the migration that created it.
const ms13 = read("../../scripts/sql/MEDIA_SAFETY_2026-10-06_13_child_safety.sql");
const operatorSession = ms13.slice(ms13.indexOf("CREATE OR REPLACE FUNCTION public.child_safety_operator_session_v1"), ms13.indexOf("END $$;", ms13.indexOf("child_safety_operator_session_v1(p_actor uuid")) + "END $$;".length);

/** Apply the shared base to a disposable database (superuser connection). */
export async function applyChildSafetyL1Base(db) {
  await db.query(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets(id text PRIMARY KEY, name text NOT NULL, public boolean DEFAULT false, file_size_limit bigint, allowed_mime_types text[]);
    CREATE TABLE privileged_accounts(id uuid PRIMARY KEY, status text, tier text);
    CREATE TABLE privileged_sessions(id uuid PRIMARY KEY, account_id uuid, invalidated_at timestamptz, expires_at timestamptz);
    -- child_safety_cases as live on 28 Oct (evidence/catalog/l1-catalog-results.json).
    CREATE TABLE child_safety_cases(case_reference text PRIMARY KEY CHECK (case_reference ~ '^RORA-[0-9a-f-]{36}$'),
      subject_type text NOT NULL, subject_id text NOT NULL,
      state text NOT NULL DEFAULT 'open' CHECK (state = ANY (ARRAY['open','assessing','awaiting_external_report','resolved','closed_no_escalation'])),
      opened_at timestamptz NOT NULL DEFAULT now(), opened_by uuid REFERENCES privileged_accounts(id), assigned_to uuid REFERENCES privileged_accounts(id), assessment_ref text,
      external_report_status text NOT NULL DEFAULT 'not_reported' CHECK (external_report_status = ANY (ARRAY['not_reported','reported','acknowledged'])),
      external_report_reference text, external_reported_at timestamptz, acknowledgment_reference text,
      acknowledged_at timestamptz, reported_by uuid REFERENCES privileged_accounts(id), resolved_at timestamptz, resolution text, updated_at timestamptz NOT NULL DEFAULT now(),
      origin text CHECK (origin IS NULL OR origin IN ('human_review','user_report','specialist_match','specialist_priority','legacy_automated')),
      resolved_by uuid, acknowledged_by uuid,
      CONSTRAINT child_safety_cases_subject_type_check CHECK (subject_type = ANY (ARRAY['post','comment','seed_asset','main_dm_message','verse_dm_message',
        'verse_chat_message','user_profile','verse_profile','board_cover','verse_visual','verse_resource','main_group_avatar'])),
      CONSTRAINT child_safety_cases_reported_has_evidence CHECK (external_report_status = 'not_reported' OR (external_report_reference IS NOT NULL AND external_reported_at IS NOT NULL)));
    CREATE UNIQUE INDEX child_safety_cases_one_open_per_subject ON child_safety_cases (subject_type, subject_id) WHERE state NOT IN ('resolved','closed_no_escalation');
    CREATE TABLE content_reports(id uuid PRIMARY KEY, subject_type text, subject_id text, reason_code text, status text, created_at timestamptz DEFAULT now());
    CREATE TABLE rora(id integer PRIMARY KEY, username text, name text, email text, password text, email_enc text, email_verified boolean, created_via text,
      created_at timestamptz, last_login_at timestamptz, birth_date date, age_band text, is_minor boolean);
    CREATE TABLE rora_posts(id bigint PRIMARY KEY, user_id integer REFERENCES rora(id) ON DELETE CASCADE, text_content text, media jsonb, metadata jsonb, created_at timestamptz DEFAULT now());
    CREATE TABLE rora_comments(id bigint PRIMARY KEY, post_id bigint, user_id integer, text text, created_at timestamptz DEFAULT now());
    CREATE TABLE owned_media_objects(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket text, object_key text, owner_user_id bigint, audience text DEFAULT 'owner',
      created_at timestamptz DEFAULT now(), deleted_at timestamptz, provenance text DEFAULT 'upload', legacy_urls text[] DEFAULT '{}');
    CREATE TABLE media_storage_references(bucket text, object_key text, source_table text, source_id text, owner_user_id bigint, scope_id text, active boolean);
    CREATE TABLE media_storage_fences(bucket text, object_key text, epoch bigint NOT NULL DEFAULT 0, state text NOT NULL DEFAULT 'live', started_at timestamptz,
      updated_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY (bucket, object_key));
    CREATE TABLE safety_media_holds(case_reference text, bucket text, object_key text, assessment_ref text, report_reference text, reported_at timestamptz, expires_at timestamptz, review_at timestamptz);
    CREATE TABLE copyright_media_holds(case_reference text, bucket text, object_key text, assessment_ref text, review_at timestamptz, expires_at timestamptz);
    CREATE TABLE account_deletion_requests(id bigint, cleanup_user_id bigint, claim_token uuid, status text, purge_after timestamptz);
    CREATE TABLE main_message_participants(thread_id bigint, closed_at timestamptz);
    CREATE TABLE media_removal_steps(kind text, entity_id text, completed_at timestamptz);
    -- moderation tables: live columns, checks and the unique subject index; live grants (full DML) to the three API roles.
    CREATE TABLE moderation_subject_state(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject_type text NOT NULL, subject_id text NOT NULL,
      origin_architecture text NOT NULL CHECK (origin_architecture IN ('main','verse')), verse_type text, owner_user_id bigint, owner_subaccount_id bigint,
      visibility_state text NOT NULL DEFAULT 'visible' CHECK (visibility_state IN ('visible','soft_hidden','quarantined','removed')),
      decision_state text NOT NULL DEFAULT 'clean' CHECK (decision_state IN ('clean','flagged','pending_review','actioned')),
      reason_codes jsonb DEFAULT '[]', confidence_scores jsonb DEFAULT '{}', policy_version uuid, actioned_by uuid REFERENCES privileged_accounts(id),
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), assigned_to uuid, owner_notified_at timestamptz,
      notification_type text, metadata jsonb DEFAULT '{}');
    CREATE UNIQUE INDEX idx_mod_subject_unique ON moderation_subject_state (subject_type, subject_id);
    CREATE TABLE moderation_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject_type text NOT NULL, subject_id text NOT NULL,
      event_type text NOT NULL CHECK (event_type IN ('auto_flagged','auto_removed','auto_quarantined','reported','reviewed','cleared','soft_hidden','quarantined','removed','escalated','appealed','restored','account_restricted','account_banned')),
      actor_type text NOT NULL CHECK (actor_type IN ('system','user','mod','admin','root')), actor_id text, previous_state jsonb, new_state jsonb,
      reason_codes jsonb DEFAULT '[]', ip_address text, session_id text, policy_version uuid, created_at timestamptz NOT NULL DEFAULT now(),
      verdict_sequence integer, was_overturned boolean DEFAULT false, overturned_by_event_id bigint);
    CREATE TABLE privilege_audit_log(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), action_type text, created_at timestamptz DEFAULT now());
    CREATE TABLE verse_moderation_actions(id bigserial PRIMARY KEY, report_id bigint, verse_id bigint, actor_user_id bigint, action text, created_at timestamptz DEFAULT now());
    ALTER TABLE moderation_subject_state ENABLE ROW LEVEL SECURITY; ALTER TABLE moderation_events ENABLE ROW LEVEL SECURITY;
    ALTER TABLE privilege_audit_log ENABLE ROW LEVEL SECURITY; ALTER TABLE verse_moderation_actions ENABLE ROW LEVEL SECURITY;
    GRANT ALL ON moderation_subject_state, moderation_events TO anon, authenticated, service_role;
    GRANT ALL ON privilege_audit_log, verse_moderation_actions TO service_role;
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    GRANT SELECT ON child_safety_cases TO service_role;
    -- The API's session revocation RPC (stub that records the call).
    CREATE TABLE revoked_sessions_log(user_id integer, at timestamptz DEFAULT clock_timestamp());
    CREATE FUNCTION revoke_user_sessions(p_user_id integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS
      $$ BEGIN INSERT INTO revoked_sessions_log(user_id) VALUES (p_user_id); RETURN 1; END $$;
    REVOKE ALL ON FUNCTION revoke_user_sessions(integer) FROM PUBLIC; GRANT EXECUTE ON FUNCTION revoke_user_sessions(integer) TO service_role;
    -- An existing definer function that anonymises history (the purge's shape): must keep working after 02.
    CREATE FUNCTION fixture_definer_anonymise(p_user bigint) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=public AS
      $$ UPDATE verse_moderation_actions SET actor_user_id = NULL WHERE actor_user_id = p_user $$;
    GRANT EXECUTE ON FUNCTION fixture_definer_anonymise(bigint) TO service_role;`);
  await db.query(liveGate);
  await db.query(b5);
  await db.query(operatorSession);
  await db.query(`CREATE TABLE account_erasure_ledger(user_id bigint);
    CREATE FUNCTION account_is_hidden(p_user_id bigint) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
      SELECT EXISTS(SELECT 1 FROM account_deletion_requests WHERE cleanup_user_id=p_user_id AND status IN ('pending','purging'))
          OR EXISTS(SELECT 1 FROM account_erasure_ledger WHERE user_id=p_user_id) $$;`);
  await db.query(banPredicates);
  await db.query(`CREATE TABLE platform_heartbeats(tick_at timestamptz NOT NULL, writer_id text NOT NULL, observed_at timestamptz NOT NULL DEFAULT now(),
    cadence_seconds integer NOT NULL, release_id text, retain_until timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tick_at, writer_id));`);
}
