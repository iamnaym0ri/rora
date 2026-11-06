// Synthetic supporting tables; real deletion SQL41, full Config Core chain,
// exact live VL018/VL099/finalizer, and real claim/lifecycle functions.
// Used only with tests/helpers/disposablePostgres.mjs, never production.
import {readFileSync} from 'node:fs';
import {MIGRATION_MANIFEST} from '../support/configCoreEphemeralPg.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const functionSql=(source,name)=>{
 const start=source.indexOf('CREATE OR REPLACE FUNCTION public.'+name+'(');
 if(start<0)throw Error('missing real function '+name);
 const end=source.indexOf('\n$$;',start);
 if(end<0)throw Error('missing function end '+name);
 return source.slice(start,end+4);
};
export async function setupCanonicalErasureFixture(db){
  await db.query(read('../fixtures/accountDeletionReviewLive-2026-10-29.sql'));
  // Minimal unrelated table shapes needed by the unchanged purge body. The
  // changed gates, staff disposition, inventory and completion are real SQL.
  await db.query(`
    ALTER ROLE service_role BYPASSRLS;
    CREATE TABLE account_cleanup_steps(request_id bigint,step text,status text,PRIMARY KEY(request_id,step));
    CREATE TABLE account_erasure_ledger(user_id bigint PRIMARY KEY,request_id bigint);
    CREATE TABLE child_safety_known_content_evidence(uploader_user_id bigint,vendor_test boolean,preserve_until timestamptz);
    CREATE TABLE child_safety_known_content_pending(LIKE child_safety_known_content_evidence);
    CREATE TABLE owned_media_objects(id uuid,owner_user_id bigint,object_key text,legacy_urls text[]);
    CREATE TABLE rora_posts(id bigint,user_id bigint,verse_subaccount_id bigint);
    CREATE TABLE verses(id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,verse_id integer NOT NULL UNIQUE,owner_user_id bigint,
      slug text NOT NULL DEFAULT 'stub',template_key text NOT NULL DEFAULT 'aesthetic_club',status text NOT NULL DEFAULT 'active',
      visibility text NOT NULL DEFAULT 'invite_only',is_predefined boolean NOT NULL DEFAULT false,builder_config jsonb,
      compiled_payload jsonb,payload_version integer DEFAULT 1,governance jsonb);
    CREATE TABLE profile_verse_publications(owner_user_id bigint);
    CREATE TABLE verse_dormancy_records(verse_id bigint,owner_user_id bigint,resolved_at timestamptz,resolution text,lifecycle_kind text,deletion_request_id bigint,independently_changed boolean DEFAULT false);
    CREATE TABLE verse_outreach_drafts(verse_id bigint,created_by_user_id bigint,status text);
    CREATE TABLE rora_comments(id bigint,user_id bigint,verse_subaccount_id bigint,parent_comment_id bigint,post_id bigint);
    CREATE TABLE dm_members(subaccount_id bigint,thread_id bigint);
    CREATE TABLE dm_threads(created_by_subaccount_id bigint,last_sender_subaccount_id bigint,last_message_text text);
    CREATE TABLE dm_messages(id bigint,sender_subaccount_id bigint,thread_id bigint,reply_to_message_id bigint);
    CREATE TABLE verse_chat_messages(LIKE dm_messages);
    CREATE TABLE verse_board_items(post_id bigint,added_by_subaccount_id bigint);
    CREATE TABLE moderation_media_jobs(user_id bigint,subaccount_id bigint);
    CREATE TABLE verse_resource_links(created_by_subaccount_id bigint);
    CREATE TABLE verse_embedding_jobs(post_id bigint);
    CREATE TABLE verse_feed_post_features(post_id bigint);
    CREATE TABLE verse_search_history(sub_acc_id bigint);
    CREATE TABLE verse_activity_events(recipient_sub_acc_id bigint,actor_sub_acc_id bigint);
    CREATE TABLE call_sessions(creator_user_id bigint,creator_subaccount_id bigint);
    CREATE TABLE account_lifecycle_notices(recipient_id bigint);
    CREATE TABLE session(sess jsonb);
    CREATE TABLE verse_audit_events(metadata jsonb);
  `);
  for (const name of ['verse_seed_asset_events','verse_hearth_drops','verse_open_hours_streaks','verse_presence_traces','verse_prompt_response_reactions','verse_prompt_responses','verse_tracker_snapshots','verse_feed_events','verse_feed_user_profiles']) {
    await db.query(`CREATE TABLE ${name}(subaccount_id bigint)`);
  }
  await db.query(read('../fixtures/automaticDeletionLive-2026-11-06.sql'));
  await db.query(read('../../scripts/sql/PLATFORM_SWEEP_2026-11-06_41_automatic_account_deletion.sql'));
  // Match production default grants, so new private objects must revoke them.
  await db.query(`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon,authenticated,service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated,service_role;`);
  for(const item of MIGRATION_MANIFEST)await db.query(readFileSync(item.path,'utf8'));
  await db.query(read('../fixtures/canonicalErasureLive-2026-11-06.sql'));
  const lifecycle=read('../../scripts/sql/2026-09-06_legal_account_lifecycle.sql');
  for(const name of ['account_is_hidden','claim_account_purge_v2','guard_lifecycle_verse_change'])await db.query(functionSql(lifecycle,name));
  await db.query(`CREATE TRIGGER guard_lifecycle_verse_change BEFORE UPDATE OF status,owner_user_id ON verses
    FOR EACH ROW EXECUTE FUNCTION guard_lifecycle_verse_change();
    REVOKE ALL ON FUNCTION finalize_deleted_owner_verses(bigint),claim_account_purge_v2(bigint),guard_lifecycle_verse_change() FROM PUBLIC,anon,authenticated;
    GRANT EXECUTE ON FUNCTION finalize_deleted_owner_verses(bigint),claim_account_purge_v2(bigint) TO service_role;`);
  await db.query(functionSql(read('../../scripts/sql/2026-09-07_legal_release_prepare.sql'),'remove_owned_media_references'));
}
