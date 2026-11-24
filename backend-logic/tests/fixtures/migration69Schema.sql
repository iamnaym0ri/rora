-- Live schema (read-only pg_dump --schema-only, 23 Nov 2026) of the six tables migration 69 reads or writes,
-- without foreign keys, triggers and policies (their referenced tables are not part of the proof).
CREATE TABLE public.media_admissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    subject_type text NOT NULL,
    subject_id text NOT NULL,
    revision text NOT NULL,
    owner_user_id bigint,
    state text DEFAULT 'checking'::text NOT NULL,
    origin text DEFAULT 'api'::text NOT NULL,
    required_capabilities text[] DEFAULT '{}'::text[] NOT NULL,
    objects jsonb DEFAULT '[]'::jsonb NOT NULL,
    policy_version_id uuid,
    mapping_version text,
    assessment jsonb,
    hold_reason text,
    human_decision jsonb,
    pending_target jsonb,
    admitted_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    decided_at timestamp with time zone,
    released_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT media_admissions_assessment_check CHECK (((assessment IS NULL) OR (jsonb_typeof(assessment) = 'object'::text))),
    CONSTRAINT media_admissions_capabilities_known CHECK ((required_capabilities <@ ARRAY['suitability.image'::text, 'suitability.video'::text, 'child_safety.known_image'::text, 'child_safety.known_video'::text, 'child_safety.priority'::text])),
    CONSTRAINT media_admissions_hold_reason_check CHECK (((hold_reason IS NULL) OR (length(hold_reason) <= 80))),
    CONSTRAINT media_admissions_human_decision_check CHECK (((human_decision IS NULL) OR (jsonb_typeof(human_decision) = 'object'::text))),
    CONSTRAINT media_admissions_objects_check CHECK ((jsonb_typeof(objects) = 'array'::text)),
    CONSTRAINT media_admissions_origin_check CHECK ((origin = ANY (ARRAY['api'::text, 'db_default'::text]))),
    CONSTRAINT media_admissions_released_has_time CHECK (((state <> 'released'::text) OR (released_at IS NOT NULL))),
    CONSTRAINT media_admissions_revision_check CHECK ((revision ~ '^[0-9a-f]{64}$'::text)),
    CONSTRAINT media_admissions_state_check CHECK ((state = ANY (ARRAY['checking'::text, 'awaiting_review'::text, 'refused'::text, 'released'::text, 'cancelled'::text, 'superseded'::text, 'failed'::text]))),
    CONSTRAINT media_admissions_subject_id_check CHECK (((length(subject_id) >= 1) AND (length(subject_id) <= 200))),
    CONSTRAINT media_admissions_subject_type_check CHECK ((subject_type = ANY (ARRAY['post'::text, 'comment'::text, 'seed_asset'::text, 'main_dm_message'::text, 'verse_dm_message'::text, 'verse_chat_message'::text, 'user_profile'::text, 'verse_profile'::text, 'board_cover'::text, 'verse_visual'::text, 'verse_resource'::text, 'main_group_avatar'::text, 'connector_avatar'::text])))
);

CREATE TABLE public.child_safety_cases (
    case_reference text NOT NULL,
    subject_type text NOT NULL,
    subject_id text NOT NULL,
    state text DEFAULT 'open'::text NOT NULL,
    opened_at timestamp with time zone DEFAULT now() NOT NULL,
    opened_by uuid,
    assigned_to uuid,
    assessment_ref text,
    external_report_status text DEFAULT 'not_reported'::text NOT NULL,
    external_report_reference text,
    external_reported_at timestamp with time zone,
    acknowledgment_reference text,
    acknowledged_at timestamp with time zone,
    reported_by uuid,
    resolved_at timestamp with time zone,
    resolution text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    origin text,
    resolved_by uuid,
    acknowledged_by uuid,
    ncmec_report_state text,
    ncmec_environment text,
    ncmec_report_id text,
    ncmec_claim_token uuid,
    ncmec_lease_until timestamp with time zone,
    ncmec_detail jsonb DEFAULT '{}'::jsonb NOT NULL,
    ncmec_updated_at timestamp with time zone,
    CONSTRAINT child_safety_cases_ack_requires_report CHECK (((external_report_status <> 'acknowledged'::text) OR ((acknowledgment_reference IS NOT NULL) AND (acknowledged_at IS NOT NULL)))),
    CONSTRAINT child_safety_cases_case_reference_check CHECK ((case_reference ~ '^RORA-[0-9a-f-]{36}$'::text)),
    CONSTRAINT child_safety_cases_external_report_status_check CHECK ((external_report_status = ANY (ARRAY['not_reported'::text, 'reported'::text, 'acknowledged'::text]))),
    CONSTRAINT child_safety_cases_ncmec_detail_check CHECK (((jsonb_typeof(ncmec_detail) = 'object'::text) AND (pg_column_size(ncmec_detail) <= 8192))),
    CONSTRAINT child_safety_cases_ncmec_environment_check CHECK ((((ncmec_report_state IS NULL) = (ncmec_environment IS NULL)) AND ((ncmec_environment IS NULL) OR (ncmec_environment = ANY (ARRAY['test'::text, 'production'::text]))))),
    CONSTRAINT child_safety_cases_ncmec_lease_check CHECK ((((ncmec_claim_token IS NULL) = (ncmec_lease_until IS NULL)) AND ((ncmec_report_state IS NULL) OR (ncmec_report_state <> ALL (ARRAY['finished'::text, 'manual'::text])) OR (ncmec_claim_token IS NULL)))),
    CONSTRAINT child_safety_cases_ncmec_report_id_check CHECK ((((ncmec_report_id IS NULL) OR ((length(ncmec_report_id) >= 1) AND (length(ncmec_report_id) <= 100))) AND ((ncmec_report_state IS NULL) OR (ncmec_report_state <> ALL (ARRAY['opened'::text, 'uploaded'::text, 'described'::text, 'finished'::text])) OR (ncmec_report_id IS NOT NULL)))),
    CONSTRAINT child_safety_cases_ncmec_state_check CHECK (((ncmec_report_state IS NULL) OR (ncmec_report_state = ANY (ARRAY['claimed'::text, 'opened'::text, 'uploaded'::text, 'described'::text, 'finished'::text, 'manual'::text])))),
    CONSTRAINT child_safety_cases_origin_check CHECK (((origin IS NULL) OR (origin = ANY (ARRAY['human_review'::text, 'user_report'::text, 'specialist_match'::text, 'specialist_priority'::text, 'legacy_automated'::text])))),
    CONSTRAINT child_safety_cases_reported_has_evidence CHECK (((external_report_status = 'not_reported'::text) OR ((external_report_reference IS NOT NULL) AND (external_reported_at IS NOT NULL)))),
    CONSTRAINT child_safety_cases_resolved_has_time CHECK (((state <> ALL (ARRAY['resolved'::text, 'closed_no_escalation'::text])) OR (resolved_at IS NOT NULL))),
    CONSTRAINT child_safety_cases_state_check CHECK ((state = ANY (ARRAY['open'::text, 'assessing'::text, 'awaiting_external_report'::text, 'resolved'::text, 'closed_no_escalation'::text]))),
    CONSTRAINT child_safety_cases_subject_type_check CHECK ((subject_type = ANY (ARRAY['post'::text, 'comment'::text, 'seed_asset'::text, 'main_dm_message'::text, 'verse_dm_message'::text, 'verse_chat_message'::text, 'user_profile'::text, 'verse_profile'::text, 'board_cover'::text, 'verse_visual'::text, 'verse_resource'::text, 'main_group_avatar'::text, 'upload_admission'::text])))
);

CREATE TABLE public.moderation_events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    subject_type text NOT NULL,
    subject_id text NOT NULL,
    event_type text NOT NULL,
    actor_type text NOT NULL,
    actor_id text,
    previous_state jsonb,
    new_state jsonb,
    reason_codes jsonb DEFAULT '[]'::jsonb,
    ip_address text,
    session_id text,
    policy_version uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    verdict_sequence integer,
    was_overturned boolean DEFAULT false,
    overturned_by_event_id bigint,
    CONSTRAINT moderation_events_actor_type_check CHECK ((actor_type = ANY (ARRAY['system'::text, 'user'::text, 'mod'::text, 'admin'::text, 'root'::text]))),
    CONSTRAINT moderation_events_event_type_check CHECK ((event_type = ANY (ARRAY['auto_flagged'::text, 'auto_removed'::text, 'auto_quarantined'::text, 'reported'::text, 'reviewed'::text, 'cleared'::text, 'soft_hidden'::text, 'quarantined'::text, 'removed'::text, 'escalated'::text, 'appealed'::text, 'restored'::text, 'account_restricted'::text, 'account_banned'::text])))
);

CREATE TABLE public.moderation_media_jobs (
    id bigint NOT NULL,
    subject_type text NOT NULL,
    subject_id text NOT NULL,
    media_url text NOT NULL,
    media_type text,
    verse_type text,
    channel_key text,
    user_id bigint,
    subaccount_id bigint,
    status text DEFAULT 'pending'::text NOT NULL,
    attempts integer DEFAULT 0 NOT NULL,
    claimed_by text,
    claimed_at timestamp with time zone,
    available_at timestamp with time zone DEFAULT now() NOT NULL,
    last_error text,
    result jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    admission_id uuid,
    CONSTRAINT moderation_media_jobs_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'claimed'::text, 'done'::text, 'failed'::text, 'skipped'::text])))
);

CREATE SEQUENCE public.moderation_media_jobs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE public.moderation_media_jobs_id_seq OWNED BY public.moderation_media_jobs.id;

CREATE TABLE public.moderation_subject_state (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    subject_type text NOT NULL,
    subject_id text NOT NULL,
    origin_architecture text NOT NULL,
    verse_type text,
    owner_user_id bigint,
    owner_subaccount_id bigint,
    visibility_state text DEFAULT 'visible'::text NOT NULL,
    decision_state text DEFAULT 'clean'::text NOT NULL,
    reason_codes jsonb DEFAULT '[]'::jsonb,
    confidence_scores jsonb DEFAULT '{}'::jsonb,
    policy_version uuid,
    actioned_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    assigned_to uuid,
    owner_notified_at timestamp with time zone,
    notification_type text,
    metadata jsonb DEFAULT '{}'::jsonb,
    CONSTRAINT moderation_subject_state_decision_state_check CHECK ((decision_state = ANY (ARRAY['clean'::text, 'flagged'::text, 'pending_review'::text, 'actioned'::text]))),
    CONSTRAINT moderation_subject_state_origin_architecture_check CHECK ((origin_architecture = ANY (ARRAY['main'::text, 'verse'::text]))),
    CONSTRAINT moderation_subject_state_subject_type_check CHECK ((subject_type = ANY (ARRAY['post'::text, 'comment'::text, 'seed_asset'::text, 'main_dm_message'::text, 'verse_dm_message'::text, 'verse_chat_message'::text, 'user_profile'::text, 'verse_profile'::text]))),
    CONSTRAINT moderation_subject_state_visibility_state_check CHECK ((visibility_state = ANY (ARRAY['visible'::text, 'soft_hidden'::text, 'quarantined'::text, 'removed'::text])))
);

CREATE TABLE public.privilege_audit_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    actor_account_id uuid,
    actor_tier text,
    action_type text NOT NULL,
    target_type text,
    target_id text,
    payload jsonb DEFAULT '{}'::jsonb,
    ip_address text,
    session_id uuid,
    step_up_verified boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    actor_kind text DEFAULT 'privileged_account'::text NOT NULL,
    correlation_id text,
    operation_id text,
    scope_ref text,
    control_plane_actor jsonb,
    CONSTRAINT privilege_audit_log_actor_kind_check CHECK ((actor_kind = ANY (ARRAY['privileged_account'::text, 'unauthenticated'::text, 'system'::text]))),
    CONSTRAINT privilege_audit_log_actor_shape_check CHECK ((((actor_kind = 'privileged_account'::text) AND (actor_account_id IS NOT NULL) AND (actor_tier = ANY (ARRAY['mod'::text, 'admin'::text, 'root'::text]))) OR ((actor_kind = ANY (ARRAY['unauthenticated'::text, 'system'::text])) AND (actor_account_id IS NULL) AND (actor_tier IS NULL)))),
    CONSTRAINT privilege_audit_log_target_type_check CHECK (((target_type = ANY (ARRAY['privileged_account'::text, 'user'::text, 'content'::text, 'policy'::text, 'platform'::text, 'session'::text])) OR (target_type IS NULL)))
);

ALTER TABLE ONLY public.moderation_media_jobs ALTER COLUMN id SET DEFAULT nextval('public.moderation_media_jobs_id_seq'::regclass);

ALTER TABLE ONLY public.child_safety_cases
    ADD CONSTRAINT child_safety_cases_pkey PRIMARY KEY (case_reference);

ALTER TABLE ONLY public.media_admissions
    ADD CONSTRAINT media_admissions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.media_admissions
    ADD CONSTRAINT media_admissions_subject_revision_key UNIQUE (subject_type, subject_id, revision);

ALTER TABLE ONLY public.moderation_events
    ADD CONSTRAINT moderation_events_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.moderation_media_jobs
    ADD CONSTRAINT moderation_media_jobs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.moderation_subject_state
    ADD CONSTRAINT moderation_subject_state_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.privilege_audit_log
    ADD CONSTRAINT privilege_audit_log_pkey PRIMARY KEY (id);

CREATE UNIQUE INDEX child_safety_cases_one_open_per_subject ON public.child_safety_cases USING btree (subject_type, subject_id) WHERE (state <> ALL (ARRAY['resolved'::text, 'closed_no_escalation'::text]));

CREATE INDEX idx_child_safety_cases_open ON public.child_safety_cases USING btree (opened_at) WHERE ((state <> 'resolved'::text) AND (state <> 'closed_no_escalation'::text));

CREATE INDEX idx_child_safety_cases_subject ON public.child_safety_cases USING btree (subject_type, subject_id);

CREATE INDEX idx_mod_events_subject ON public.moderation_events USING btree (subject_type, subject_id, created_at DESC);

CREATE INDEX idx_mod_events_type ON public.moderation_events USING btree (event_type, created_at DESC);

CREATE INDEX idx_mod_subject_decision ON public.moderation_subject_state USING btree (decision_state) WHERE (decision_state <> 'clean'::text);

CREATE INDEX idx_mod_subject_owner ON public.moderation_subject_state USING btree (owner_user_id);

CREATE INDEX idx_mod_subject_state_assigned_to ON public.moderation_subject_state USING btree (assigned_to) WHERE (assigned_to IS NOT NULL);

CREATE UNIQUE INDEX idx_mod_subject_unique ON public.moderation_subject_state USING btree (subject_type, subject_id);

CREATE INDEX idx_mod_subject_updated ON public.moderation_subject_state USING btree (updated_at DESC);

CREATE INDEX idx_mod_subject_visibility ON public.moderation_subject_state USING btree (visibility_state) WHERE (visibility_state <> 'visible'::text);

CREATE INDEX idx_priv_audit_action ON public.privilege_audit_log USING btree (action_type, created_at DESC);

CREATE INDEX idx_priv_audit_actor ON public.privilege_audit_log USING btree (actor_account_id, created_at DESC);

CREATE INDEX idx_priv_audit_target ON public.privilege_audit_log USING btree (target_type, target_id) WHERE (target_id IS NOT NULL);

CREATE INDEX media_admissions_open_idx ON public.media_admissions USING btree (state, admitted_at) WHERE (state = ANY (ARRAY['checking'::text, 'awaiting_review'::text]));

CREATE INDEX media_admissions_owner_idx ON public.media_admissions USING btree (owner_user_id);

CREATE INDEX media_admissions_subject_idx ON public.media_admissions USING btree (subject_type, subject_id, admitted_at DESC);

CREATE INDEX moderation_media_jobs_admission_idx ON public.moderation_media_jobs USING btree (admission_id) WHERE (admission_id IS NOT NULL);

CREATE INDEX moderation_media_jobs_claim_idx ON public.moderation_media_jobs USING btree (status, available_at) WHERE (status = 'pending'::text);

CREATE UNIQUE INDEX moderation_media_jobs_subject_url_uidx ON public.moderation_media_jobs USING btree (subject_type, subject_id, media_url);

CREATE INDEX privilege_audit_log_correlation_idx ON public.privilege_audit_log USING btree (correlation_id) WHERE (correlation_id IS NOT NULL);

ALTER TABLE public.child_safety_cases ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.media_admissions ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.moderation_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.moderation_media_jobs ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.moderation_subject_state ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.privilege_audit_log ENABLE ROW LEVEL SECURITY;
