-- Disposable proof fixture ONLY. This is not a production migration.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role LOGIN BYPASSRLS PASSWORD 'disposable-fixture';
CREATE ROLE authenticator LOGIN NOINHERIT PASSWORD 'disposable-fixture';
GRANT anon, authenticated, service_role TO authenticator;
CREATE TABLE rora_posts (
 id bigserial PRIMARY KEY, user_id bigint NOT NULL, verse_type text, verse_id bigint,
 verse_subaccount_id bigint, post_type text, text_content text, media jsonb,
 visibility text DEFAULT 'public', metadata jsonb DEFAULT '{}', hashtags jsonb,
 mentions jsonb, post_location jsonb, created_at timestamptz DEFAULT now(),
 like_count int DEFAULT 0, comment_count int DEFAULT 0, share_count int DEFAULT 0,
 view_count int DEFAULT 0, save_count int DEFAULT 0
);
CREATE TABLE moderation_subject_state (
 id uuid DEFAULT gen_random_uuid(), subject_type text NOT NULL, subject_id text NOT NULL,
 origin_architecture text NOT NULL, verse_type text, owner_user_id bigint, owner_subaccount_id bigint,
 visibility_state text NOT NULL DEFAULT 'visible' CHECK (visibility_state IN ('visible','soft_hidden','quarantined','removed')),
 decision_state text NOT NULL DEFAULT 'clean' CHECK (decision_state IN ('clean','flagged','pending_review','actioned')),
 reason_codes jsonb DEFAULT '[]', confidence_scores jsonb DEFAULT '{}', policy_version uuid,
 actioned_by uuid, metadata jsonb DEFAULT '{}', created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
 UNIQUE(subject_type,subject_id)
);
-- The two vocabulary CHECKs are production's, so a writer using another table's
-- event names fails here as it does live.
CREATE TABLE moderation_events (id bigserial, subject_type text, subject_id text,
 event_type text CHECK (event_type = ANY (ARRAY['auto_flagged','auto_removed','auto_quarantined','reported','reviewed',
  'cleared','soft_hidden','quarantined','removed','escalated','appealed','restored','account_restricted','account_banned'])),
 actor_type text CHECK (actor_type = ANY (ARRAY['system','user','mod','admin','root'])),
 actor_id uuid, new_state jsonb, reason_codes jsonb, created_at timestamptz);
CREATE TABLE moderation_policy_versions (id uuid DEFAULT gen_random_uuid(), version text, is_active boolean, policy_config jsonb);
INSERT INTO moderation_policy_versions(version,is_active,policy_config) VALUES ('fixture',true,
 '{"textBlocklist":["fixture-text-hold"],"autoRemovePatterns":[],"classifiers":{"textPatternMatching":true,"mediaScanning":true}}');
CREATE TABLE verses (verse_id bigint, visibility text, status text, governance jsonb, slug text);
CREATE TABLE verse_user_settings (user_id bigint, settings jsonb);
CREATE FUNCTION account_is_hidden(bigint) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
CREATE TABLE verse_embedding_jobs(id bigserial, post_id bigint, verse_type text, payload jsonb, status text DEFAULT 'pending',
 attempts int DEFAULT 0, locked_at timestamptz, locked_by text, last_error text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE client_operation_receipts(user_id bigint,kind text,operation_id uuid,request_hash text,result_id bigint,
 created_at timestamptz DEFAULT now(),PRIMARY KEY(user_id,kind,operation_id));
CREATE TABLE push_installations(id bigserial PRIMARY KEY,user_id bigint,disabled_at timestamptz,detached_at timestamptz);
CREATE TABLE push_deliveries(id bigserial PRIMARY KEY,installation_id bigint REFERENCES push_installations(id) ON DELETE CASCADE,terminal_at timestamptz);
CREATE TABLE main_messages(id bigserial PRIMARY KEY,user_id bigint,media_url text,media_type text,meta jsonb,deleted_at timestamptz);
GRANT USAGE ON SCHEMA public TO service_role,anon;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
-- Mirror the runtime cleanup permissions separately from the fixture administrator.
REVOKE UPDATE ON client_operation_receipts FROM service_role;
ALTER TABLE moderation_subject_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE rora_posts ENABLE ROW LEVEL SECURITY;

CREATE TABLE privileged_accounts(id uuid PRIMARY KEY,username text,tier text,status text);
INSERT INTO privileged_accounts VALUES
 ('00000000-0000-4000-8000-000000000097','fixture-mod','mod','active'),
 ('00000000-0000-4000-8000-000000000098','fixture-human','admin','active'),
 ('00000000-0000-4000-8000-000000000099','fixture-system','admin','active');
GRANT SELECT ON privileged_accounts TO service_role;

CREATE TABLE owned_media_objects(id uuid PRIMARY KEY,bucket text,object_key text,owner_user_id bigint,deleted_at timestamptz,legacy_urls text[]);
CREATE TABLE media_upload_stages(object_id uuid,owner_user_id bigint,authority text,status text,mime_type text,sha256 text);
CREATE TABLE media_storage_fences(bucket text,object_key text,state text);
CREATE TABLE media_trusted_origins(origin text,api_origin boolean,storage_origin boolean);
INSERT INTO media_trusted_origins VALUES('https://api.fixture.invalid',true,false);
INSERT INTO owned_media_objects VALUES
 ('00000000-0000-4000-8000-000000000001','rora-media','a.jpg',42,null,ARRAY['https://api.fixture.invalid/media/v1/o/fixture-a']),
 ('00000000-0000-4000-8000-000000000002','rora-media','b.mp4',42,null,ARRAY['https://api.fixture.invalid/media/v1/o/fixture-b']),
 ('00000000-0000-4000-8000-000000000003','rora-media','verse.jpg',42,null,ARRAY['https://api.fixture.invalid/media/v1/o/fixture-verse']);
INSERT INTO media_upload_stages SELECT id,owner_user_id,'owned','published',CASE WHEN object_key LIKE '%.mp4' THEN 'video/mp4' ELSE 'image/jpeg' END,
 encode(sha256('harmless synthetic image fixture'::bytea),'hex') FROM owned_media_objects;
INSERT INTO media_storage_fences SELECT bucket,object_key,'live' FROM owned_media_objects;
GRANT SELECT ON owned_media_objects,media_upload_stages,media_storage_fences,media_trusted_origins TO service_role;
