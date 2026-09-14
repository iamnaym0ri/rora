// PROTECTED CONVERSATIONS — the migration, the guards it teaches, and the
// backfill/retire/restore lifecycle, against a disposable PostgreSQL 17.6.
//
//   node --test tests/protectedConversations.pgproof.mjs
//
// The schema below is the minimum of production those functions touch, with
// the production guard triggers attached. It proves: the deployed call shapes
// still work; a sealed send lands under the application-chosen id and opens
// only there; a replay returns the original; the database refuses an envelope
// of another purpose; a thread preview is never derived from a sealed body;
// a Main message id can be allocated first; sealing and retiring are allowed in
// a blocked thread and for an account in its deletion window while real edits
// there are still refused, and they do not bump the media cache generation;
// an older writer's text change drops the stale envelope, and the account
// purge drops a preview envelope; an edit landing between the backfill's read
// and write is not overwritten; a corrupted envelope is never retired over;
// restore brings every readable copy back.

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import pg from "pg";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";
import { generateKeyMaterial, resetKeyringCache } from "../shared/protectedData.js";

process.env.RORA_DATA_KEY_ACTIVE = "k1"; process.env.RORA_DATA_KEY_K1 = generateKeyMaterial();
resetKeyringCache();
const { activityPreviewFields, messageColumns, mutationArguments, openActivityRow, openMessageRow, openThreadRow, sealMessage } = await import("../roraArch/contracts/protectedConversations.js");
const { backfillTable, retireTable, restoreTable } = await import("../scripts/protectedConversationsBackfill.mjs");

const migration = readFileSync(new URL("../scripts/sql/2026-09-13_protected_conversations.sql", import.meta.url), "utf8");
const fp = "a".repeat(64);
const TABLES = ["dm_messages", "verse_chat_messages", "main_messages", "dm_threads", "verse_activity_events"];

test("protected conversations against PostgreSQL 17.6", async (t) => {
  const db = await startDisposablePostgres("protected-conversations");
  t.after(() => db.stop());
  await db.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;
    CREATE ROLE service_role NOLOGIN; CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    -- Accounts, personas, blocks, and the deletion window.
    CREATE TABLE public.rora (id bigserial PRIMARY KEY, hidden boolean NOT NULL DEFAULT false);
    CREATE FUNCTION public.account_is_hidden(uid bigint) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT coalesce((SELECT hidden FROM public.rora WHERE id = uid), false) $$;
    CREATE TABLE public.verse_sub_accounts (id bigserial PRIMARY KEY, user_id bigint NOT NULL);
    CREATE TABLE public.user_blocks (user_id bigint, blocked_user_id bigint, kind text NOT NULL DEFAULT 'block');
    CREATE FUNCTION public.contact_allowed_v1(a bigint, b bigint) RETURNS boolean LANGUAGE sql STABLE AS $$
      SELECT a IS NOT NULL AND b IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.user_blocks WHERE kind='block' AND ((user_id=a AND blocked_user_id=b) OR (user_id=b AND blocked_user_id=a))) $$;
    CREATE FUNCTION public.contact_content_actor_v1(k text, i text) RETURNS bigint LANGUAGE sql AS $$ SELECT NULL::bigint $$;
    -- Media side effects the guards call.
    CREATE TABLE public.media_cache_invalidation (scope text PRIMARY KEY, generation bigint NOT NULL DEFAULT 0, updated_at timestamptz);
    INSERT INTO public.media_cache_invalidation (scope) VALUES ('media');
    CREATE FUNCTION public.enqueue_media_invalidation_v1() RETURNS bigint LANGUAGE sql AS $$ UPDATE public.media_cache_invalidation SET generation = generation + 1, updated_at = clock_timestamp() WHERE scope = 'media' RETURNING generation $$;
    CREATE TABLE public.media_upload_stages (id bigserial PRIMARY KEY, bucket text, object_key text, status text, expires_at timestamptz, owner_user_id bigint, authority text, size_bytes bigint, published_at timestamptz);
    CREATE FUNCTION public.media_reference_row_v1(p_table text, r jsonb) RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('active', true, 'media', '[]'::jsonb) $$;
    CREATE FUNCTION public.media_reference_keys_v1(p jsonb) RETURNS TABLE(bucket text, object_key text) LANGUAGE sql AS $$ SELECT NULL::text, NULL::text WHERE false $$;
    -- Conversations.
    CREATE TABLE public.verses (verse_id bigserial PRIMARY KEY, template_key text);
    CREATE TABLE public.verse_chat_rooms (id bigserial PRIMARY KEY, verse_id bigint, name text);
    CREATE TABLE public.verse_chat_channels (id bigserial PRIMARY KEY, verse_id bigint, slug text);
    CREATE TABLE public.verse_chat_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), verse_type text NOT NULL, channel_key text NOT NULL,
      sender_subaccount_id bigint NOT NULL, content text NOT NULL DEFAULT '', reply_to_message_id uuid, media_url text, media_type text,
      created_at timestamptz NOT NULL DEFAULT now(), room_id bigint, channel_id bigint, recipe_instance_id uuid, edited_at timestamptz);
    CREATE TABLE public.channel_hub_send_receipts (actor_user_id bigint, verse_id bigint, action_id uuid, request_fingerprint text, room_id bigint, channel_id bigint,
      sender_subaccount_id bigint, message_id uuid, created_at timestamptz, attachment_stage_id uuid, PRIMARY KEY (actor_user_id, verse_id, action_id));
    CREATE TABLE public.channel_hub_attachment_stages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_user_id bigint, verse_id bigint, room_id bigint, channel_id bigint,
      sender_subaccount_id bigint, action_id uuid, ordinal smallint DEFAULT 0, status text, expires_at timestamptz, committed_message_id uuid, display_name text, media_class text,
      mime_type text, size_bytes bigint, sha256 text, updated_at timestamptz, cleanup_lease_token text, cleanup_lease_until timestamptz, cleanup_next_attempt_at timestamptz,
      failure_category text, storage_bucket text, storage_object_key text);
    CREATE TABLE public.channel_hub_message_attachments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), message_id uuid, stage_id uuid, ordinal smallint, display_name text,
      media_class text, mime_type text, size_bytes bigint, sha256 text);
    CREATE OR REPLACE FUNCTION public.assert_channel_hub_attachment_write_authority(bigint, bigint, bigint, bigint, bigint) RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;
    CREATE TABLE public.dm_threads (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), verse_type text NOT NULL DEFAULT 'v', is_group boolean DEFAULT false, title text,
      created_by_subaccount_id bigint, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
      last_message_text text, last_message_at timestamptz, last_sender_subaccount_id bigint);
    CREATE TABLE public.dm_members (thread_id uuid, subaccount_id bigint);
    CREATE TABLE public.dm_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), thread_id uuid NOT NULL, sender_subaccount_id bigint NOT NULL, content text,
      media_url text, media_type text, reply_to_message_id uuid, created_at timestamptz NOT NULL DEFAULT now(), attachments jsonb, edited_at timestamptz);
    CREATE TABLE public.main_message_threads (id bigserial PRIMARY KEY, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
    CREATE TABLE public.main_messages (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, thread_id bigint NOT NULL, sender_id bigint NOT NULL,
      body text NOT NULL DEFAULT '', meta jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(), attachments jsonb, edited_at timestamptz);
    CREATE TABLE public.verse_activity_events (id bigserial PRIMARY KEY, verse_type text NOT NULL DEFAULT 'v', recipient_sub_acc_id bigint NOT NULL, actor_sub_acc_id bigint,
      activity_type text NOT NULL DEFAULT 'dm_message', object_type text NOT NULL DEFAULT 'dm_thread', object_id text NOT NULL, payload jsonb NOT NULL DEFAULT '{}',
      dedupe_key text, rollup_count int DEFAULT 1, is_read boolean DEFAULT false, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
    INSERT INTO verses (template_key) VALUES ('hybrid_club');
    INSERT INTO verse_chat_rooms (verse_id, name) VALUES (1, 'Main');
    INSERT INTO verse_chat_channels (verse_id, slug) VALUES (1, 'general');
    INSERT INTO main_message_threads DEFAULT VALUES;
    -- Accounts 1..4, personas 1..4 (persona n belongs to account n).
    INSERT INTO rora (id) VALUES (1), (2), (3), (4);
    INSERT INTO verse_sub_accounts (id, user_id) VALUES (1, 1), (2, 2), (3, 3), (4, 4);
  `);
  // Rows as the deployed code wrote them: readable bodies, one marker, one thread preview, one activity preview.
  const thread = (await db.query("INSERT INTO dm_threads (last_message_text, last_message_at, last_sender_subaccount_id) VALUES ('older words', now(), 1) RETURNING id")).rows[0].id;
  await db.query("INSERT INTO dm_members VALUES ($1, 1), ($1, 2)", [thread]);
  await db.query("INSERT INTO dm_messages (thread_id, sender_subaccount_id, content, created_at) VALUES ($1, 1, 'older words', now() - interval '2 minutes'), ($1, 2, '[attachment]', now() - interval '1 minute')", [thread]);
  await db.query("INSERT INTO verse_chat_messages (verse_type, channel_key, sender_subaccount_id, content, room_id, channel_id) VALUES ('hybrid_club', '1:main:general', 1, 'legacy chat', 1, 1)");
  await db.query("INSERT INTO main_messages (thread_id, sender_id, body) VALUES (1, 1, 'legacy main body')");
  await db.query("INSERT INTO verse_activity_events (recipient_sub_acc_id, object_id, payload) VALUES (2, $1, '{\"messagePreview\":\"older words\",\"actor\":{\"name\":\"A\"}}')", [thread]);
  // Production's default privileges: a function created in public is executable by its owner only.
  await db.query("ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC");
  await db.query(migration);
  await db.query("CREATE ROLE writer NOLOGIN; GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO writer; GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO writer;");
  // The production guard triggers, attached as production attaches them.
  await db.query(`
    CREATE TRIGGER guard_account_content_write BEFORE INSERT OR UPDATE ON public.dm_messages FOR EACH ROW EXECUTE FUNCTION guard_account_content_write('persona', 'sender_subaccount_id');
    CREATE TRIGGER guard_account_content_write BEFORE INSERT OR UPDATE ON public.verse_chat_messages FOR EACH ROW EXECUTE FUNCTION guard_account_content_write('persona', 'sender_subaccount_id');
    CREATE TRIGGER guard_account_content_write BEFORE INSERT OR UPDATE ON public.main_messages FOR EACH ROW EXECUTE FUNCTION guard_account_content_write('user', 'sender_id');
    CREATE TRIGGER risk_block_contact BEFORE INSERT OR UPDATE ON public.dm_messages FOR EACH ROW EXECUTE FUNCTION guard_blocked_contact_v1();
    CREATE TRIGGER risk_block_contact BEFORE INSERT OR UPDATE ON public.verse_chat_messages FOR EACH ROW EXECUTE FUNCTION guard_blocked_contact_v1();
    CREATE TRIGGER media_cache_invalidation AFTER INSERT OR DELETE OR UPDATE ON public.dm_messages FOR EACH ROW EXECUTE FUNCTION media_authority_change_v2();
    CREATE TRIGGER media_cache_invalidation AFTER INSERT OR DELETE OR UPDATE ON public.verse_chat_messages FOR EACH ROW EXECUTE FUNCTION media_authority_change_v2();
    CREATE TRIGGER media_cache_invalidation AFTER INSERT OR DELETE OR UPDATE ON public.main_messages FOR EACH ROW EXECUTE FUNCTION media_authority_change_v2();
    CREATE TRIGGER media_upload_finalize AFTER INSERT OR UPDATE ON public.dm_messages FOR EACH ROW EXECUTE FUNCTION finalize_media_upload_reference_v1();
  `);
  const c = new pg.Client({ connectionString: db.connectionString });
  await c.connect();
  t.after(() => c.end());
  const one = async (sql, p) => (await c.query(sql, p)).rows[0];
  const generation = async () => Number((await one("SELECT generation FROM media_cache_invalidation WHERE scope = 'media'")).generation);

  await t.test("the deployed call shapes still work unchanged (readable bodies)", async () => {
    const send = await one("SELECT * FROM apply_channel_hub_message_send(1, 1, 1, 1, 1, $1, $2, 'plain send', NULL, NULL)", [randomUUID(), fp]);
    assert.equal(send.replayed, false);
    assert.equal((await one("SELECT content FROM verse_chat_messages WHERE id = $1", [send.message_id])).content, "plain send");
    const legacy = await one("SELECT id FROM dm_messages WHERE content = 'older words'");
    const edit = await one("SELECT * FROM mutate_owned_dm_message_v1($1, 1, 'edit', 'older words, edited')", [legacy.id]);
    assert.equal(edit.outcome, "accepted"); assert.equal(edit.result.content, "older words, edited"); assert.equal(edit.result.content_enc, null);
    const main = await one("SELECT id FROM main_messages WHERE body = 'legacy main body'");
    const mainEdit = await one("SELECT * FROM mutate_owned_main_message_v1($1, 1, 1, 'edit', 'legacy main body, edited')", [main.id]);
    assert.equal(mainEdit.outcome, "updated"); assert.equal(mainEdit.result.body, "legacy main body, edited");
  });

  await t.test("a sealed send lands under the application-chosen id and opens only there; a replay returns the original", async () => {
    const id = randomUUID(); const action = randomUUID();
    const cols = messageColumns({ table: "verse_chat_messages", id, text: "sealed words", mode: "sealed" });
    const send = await one("SELECT * FROM apply_channel_hub_message_send(1, 1, 1, 1, 1, $1, $2, $3, NULL, NULL, $4, $5)", [action, fp, cols.content, id, cols.content_enc]);
    assert.equal(send.message_id, id); assert.equal(send.replayed, false);
    const row = await one("SELECT id, content, content_enc FROM verse_chat_messages WHERE id = $1", [id]);
    assert.equal(row.content, ""); assert.equal(openMessageRow({ table: "verse_chat_messages", row }).content, "sealed words");
    assert.throws(() => openMessageRow({ table: "verse_chat_messages", row: { ...row, id: randomUUID() } }), { code: "protected_data_auth_failed" });
    const retry = messageColumns({ table: "verse_chat_messages", id: randomUUID(), text: "sealed words", mode: "sealed" });
    const replay = await one("SELECT * FROM apply_channel_hub_message_send(1, 1, 1, 1, 1, $1, $2, $3, NULL, NULL, $4, $5)", [action, fp, retry.content, randomUUID(), retry.content_enc]);
    assert.equal(replay.message_id, id); assert.equal(replay.replayed, true);
  });

  await t.test("the database refuses an empty send without an envelope, and an envelope of another purpose", async () => {
    await assert.rejects(c.query("SELECT * FROM apply_channel_hub_message_send(1, 1, 1, 1, 1, $1, $2, '', NULL, NULL, $3, NULL)", [randomUUID(), fp, randomUUID()]), /channel_hub_send_invalid/);
    const wrong = sealMessage({ table: "dm_messages", id: randomUUID(), text: "x" });
    await assert.rejects(c.query("SELECT * FROM apply_channel_hub_message_send(1, 1, 1, 1, 1, $1, $2, '', NULL, NULL, $3, $4)", [randomUUID(), fp, randomUUID(), wrong]), /channel_hub_send_invalid/);
    const chat = await one("SELECT id FROM verse_chat_messages WHERE content = 'plain send'");
    assert.equal((await one("SELECT * FROM mutate_owned_verse_chat_message_v1($1, 1, 'edit', '', $2)", [chat.id, wrong])).outcome, "invalid_content");
    const main = await one("SELECT id FROM main_messages LIMIT 1");
    assert.equal((await one("SELECT * FROM mutate_owned_main_message_v1($1, 1, 1, 'edit', '', $2)", [main.id, wrong])).outcome, "invalid_body");
  });

  await t.test("a DM edit carries the envelope; a thread preview is never derived from a sealed body", async () => {
    const newest = (await one("INSERT INTO dm_messages (thread_id, sender_subaccount_id, content) VALUES ($1, 1, 'to be sealed') RETURNING id", [thread])).id;
    const args = mutationArguments({ table: "dm_messages", id: newest, text: "sealed edit", mode: "sealed" });
    const edit = await one("SELECT * FROM mutate_owned_dm_message_v1($1, 1, 'edit', $2, $3)", [newest, args.p_content, args.p_content_enc]);
    assert.equal(edit.outcome, "accepted");
    assert.equal(openMessageRow({ table: "dm_messages", row: edit.result }).content, "sealed edit");
    assert.equal(edit.result.latest.id, newest);
    const th = await one("SELECT last_message_text, last_message_text_enc FROM dm_threads WHERE id = $1", [thread]);
    assert.equal(th.last_message_text, null); assert.equal(th.last_message_text_enc, null);
    const del = await one("SELECT * FROM mutate_owned_dm_message_v1($1, 1, 'delete')", [newest]);
    assert.equal(del.outcome, "accepted"); assert.equal(del.result.latest.content, "[attachment]");
    assert.equal((await one("SELECT last_message_text FROM dm_threads WHERE id = $1", [thread])).last_message_text, "[media]");
  });

  await t.test("a Main message id is allocated before the insert and the sequence continues past it", async () => {
    const a = Number((await one("SELECT allocate_main_message_id_v1() AS id")).id);
    const b = Number((await one("SELECT allocate_main_message_id_v1() AS id")).id);
    assert.ok(b > a);
    const cols = messageColumns({ table: "main_messages", id: b, text: "sealed main", mode: "sealed" });
    await c.query("INSERT INTO main_messages (id, thread_id, sender_id, body, body_enc) VALUES ($1, 1, 1, $2, $3)", [b, cols.body, cols.body_enc]);
    assert.equal(openMessageRow({ table: "main_messages", row: { ...(await one("SELECT body, body_enc FROM main_messages WHERE id = $1", [b])), id: b } }).body, "sealed main");
    assert.ok(Number((await one("INSERT INTO main_messages (thread_id, sender_id, body) VALUES (1, 1, 'auto') RETURNING id")).id) > b);
  });

  await t.test("in a blocked thread and for an account in its deletion window: real writes are refused, sealing and retiring are not, and media is not invalidated", async () => {
    // Persona 3 and 4 share a two-person thread; account 4 then blocks account 3.
    const blocked = (await one("INSERT INTO dm_threads DEFAULT VALUES RETURNING id")).id;
    await c.query("INSERT INTO dm_members VALUES ($1, 3), ($1, 4)", [blocked]);
    const msg = (await one("INSERT INTO dm_messages (thread_id, sender_subaccount_id, content) VALUES ($1, 3, 'said before the block') RETURNING id", [blocked])).id;
    await c.query("INSERT INTO user_blocks (user_id, blocked_user_id) VALUES (4, 3)");
    await assert.rejects(c.query("INSERT INTO dm_messages (thread_id, sender_subaccount_id, content) VALUES ($1, 3, 'after the block')", [blocked]), /blocked_contact/);
    await assert.rejects(c.query("UPDATE dm_messages SET content = 'edited after the block' WHERE id = $1", [msg]), /blocked_contact/);
    // An ordinary message by an unaffected account, for the invalidation control below.
    const control = (await one("INSERT INTO verse_chat_messages (verse_type, channel_key, sender_subaccount_id, content, room_id, channel_id) VALUES ('hybrid_club', '1:main:general', 2, 'control text', 1, 1) RETURNING id")).id;
    // Account 1 enters its deletion window: its own edits are refused.
    await c.query("UPDATE rora SET hidden = true WHERE id = 1");
    t.after(() => c.query("UPDATE rora SET hidden = false WHERE id = 1").catch(() => {}));
    const hiddenMain = await one("SELECT id FROM main_messages WHERE sender_id = 1 AND body <> '' ORDER BY id LIMIT 1");
    await assert.rejects(c.query("UPDATE main_messages SET body = 'edit during deletion' WHERE id = $1", [hiddenMain.id]), /account_pending_deletion/);

    const g0 = await generation();
    const sealedDm = await backfillTable(c, "dm_messages", { batch: 50, limitBatches: 5 });
    const sealedMain = await backfillTable(c, "main_messages", { batch: 50, limitBatches: 5 });
    assert.equal(sealedDm.failed, 0, JSON.stringify(sealedDm.failures)); assert.equal(sealedMain.failed, 0, JSON.stringify(sealedMain.failures));
    assert.ok((await one("SELECT content_enc FROM dm_messages WHERE id = $1", [msg])).content_enc, "the blocked thread's message is sealed");
    assert.ok((await one("SELECT body_enc FROM main_messages WHERE id = $1", [hiddenMain.id])).body_enc, "the hidden account's message is sealed");
    assert.equal(await generation(), g0, "sealing does not bump the media cache generation");
    const retired = await retireTable(c, "dm_messages", { batch: 50, limitBatches: 5 });
    assert.equal(retired.failed, 0, JSON.stringify(retired.failures));
    assert.equal((await one("SELECT content FROM dm_messages WHERE id = $1", [msg])).content, null, "retired in the blocked thread");
    assert.equal(await generation(), g0, "retiring does not bump the media cache generation");
    // A real content write still invalidates media and is still refused where it was.
    await assert.rejects(c.query("UPDATE dm_messages SET content = 'x', content_enc = NULL WHERE id = $1", [msg]), /blocked_contact/);
    await c.query("UPDATE verse_chat_messages SET content = 'control text, edited', content_enc = NULL WHERE id = $1", [control]);
    assert.equal(await generation(), g0 + 1, "a content edit still invalidates");
    const restored = await restoreTable(c, "dm_messages", { batch: 50, limitBatches: 5 });
    assert.equal(restored.failed, 0); assert.equal((await one("SELECT content FROM dm_messages WHERE id = $1", [msg])).content, "said before the block");
    await c.query("UPDATE rora SET hidden = false WHERE id = 1");
  });

  await t.test("a non-superuser writer passes the new triggers and the guard exemptions", async () => {
    const id = (await one("INSERT INTO verse_chat_messages (verse_type, channel_key, sender_subaccount_id, content, room_id, channel_id) VALUES ('hybrid_club', '1:main:general', 2, 'writer text', 1, 1) RETURNING id")).id;
    const env = sealMessage({ table: "verse_chat_messages", id, text: "writer text" });
    await c.query("SET ROLE writer");
    try {
      await c.query("UPDATE verse_chat_messages SET content_enc = $2 WHERE id = $1", [id, env]);
      await c.query("UPDATE verse_chat_messages SET content = 'writer text, changed' WHERE id = $1", [id]);
    } finally {
      await c.query("RESET ROLE");
    }
    assert.equal((await one("SELECT content_enc FROM verse_chat_messages WHERE id = $1", [id])).content_enc, null);
  });

  await t.test("an older writer's text change drops the stale envelope; the purge drops a preview envelope; retirement keeps it", async () => {
    const id = (await one("INSERT INTO verse_chat_messages (verse_type, channel_key, sender_subaccount_id, content, room_id, channel_id) VALUES ('hybrid_club', '1:main:general', 2, 'first text', 1, 1) RETURNING id")).id;
    await backfillTable(c, "verse_chat_messages", { batch: 50, limitBatches: 5 });
    assert.ok((await one("SELECT content_enc FROM verse_chat_messages WHERE id = $1", [id])).content_enc);
    await c.query("UPDATE verse_chat_messages SET content = 'changed by older code' WHERE id = $1", [id]);
    assert.equal((await one("SELECT content_enc FROM verse_chat_messages WHERE id = $1", [id])).content_enc, null, "no stale envelope survives");

    const t2 = (await one("INSERT INTO dm_threads (last_message_text, last_message_at, last_sender_subaccount_id) VALUES ('last words', now(), 2) RETURNING id")).id;
    await backfillTable(c, "dm_threads", { batch: 50, limitBatches: 5 });
    await c.query("UPDATE dm_threads SET last_message_text = NULL WHERE id = $1", [t2]);
    assert.ok((await one("SELECT last_message_text_enc FROM dm_threads WHERE id = $1", [t2])).last_message_text_enc, "a retirement-shaped write keeps the envelope");
    await c.query("UPDATE dm_threads SET last_message_text = NULL, last_sender_subaccount_id = NULL WHERE id = $1", [t2]);
    assert.equal((await one("SELECT last_message_text_enc FROM dm_threads WHERE id = $1", [t2])).last_message_text_enc, null, "the purge shape drops it");

    const t3 = (await one("INSERT INTO dm_threads (last_message_text, last_message_at, last_sender_subaccount_id) VALUES ('before', now(), 2) RETURNING id")).id;
    await backfillTable(c, "dm_threads", { batch: 50, limitBatches: 5 });
    await c.query("UPDATE dm_threads SET last_message_text = 'after, from older code', last_message_at = now(), last_sender_subaccount_id = 1 WHERE id = $1", [t3]);
    assert.equal((await one("SELECT last_message_text_enc FROM dm_threads WHERE id = $1", [t3])).last_message_text_enc, null);

    const act = (await one("INSERT INTO verse_activity_events (recipient_sub_acc_id, object_id, payload) VALUES (3, 'x', '{\"messagePreview\":\"hello\"}') RETURNING id")).id;
    await backfillTable(c, "verse_activity_events", { batch: 50, limitBatches: 5 });
    await c.query("UPDATE verse_activity_events SET payload = payload || '{\"messagePreview\":\"replaced by older code\"}' WHERE id = $1", [act]);
    assert.equal((await one("SELECT payload ? 'messagePreviewEnc' AS has FROM verse_activity_events WHERE id = $1", [act])).has, false);
  });

  await t.test("an edit that lands between the backfill's read and write is not overwritten, and the next run seals it", async () => {
    const id = (await one("INSERT INTO main_messages (thread_id, sender_id, body) VALUES (1, 2, 'read by the backfill') RETURNING id")).id;
    let interleaved = false;
    const first = await backfillTable(c, "main_messages", { batch: 100, limitBatches: 5, beforeUpdate: async (row) => {
      if (String(row.id) === String(id) && !interleaved) { interleaved = true; await c.query("UPDATE main_messages SET body = 'edited meanwhile' WHERE id = $1", [id]); }
    } });
    assert.ok(interleaved); assert.equal(first.raced, 1);
    assert.equal((await one("SELECT body_enc FROM main_messages WHERE id = $1", [id])).body_enc, null, "no envelope of the old text");
    await backfillTable(c, "main_messages", { batch: 100, limitBatches: 5 });
    const row = await one("SELECT id, body, body_enc FROM main_messages WHERE id = $1", [id]);
    assert.equal(openMessageRow({ table: "main_messages", row: { ...row, id: Number(row.id), body: "" } }).body, "edited meanwhile");
  });

  await t.test("a corrupted envelope is reported and never retired over", async () => {
    const id = (await one("INSERT INTO verse_chat_messages (verse_type, channel_key, sender_subaccount_id, content, room_id, channel_id) VALUES ('hybrid_club', '1:main:general', 2, 'keep me readable', 1, 1) RETURNING id")).id;
    await backfillTable(c, "verse_chat_messages", { batch: 50, limitBatches: 5 });
    const { content_enc: env } = await one("SELECT content_enc FROM verse_chat_messages WHERE id = $1", [id]);
    const tampered = env.slice(0, -4) + (env.endsWith("AAAA") ? "BBBB" : "AAAA");
    await c.query("UPDATE verse_chat_messages SET content_enc = $2 WHERE id = $1", [id, tampered]);
    const result = await retireTable(c, "verse_chat_messages", { batch: 50, limitBatches: 5 });
    assert.ok(result.failed >= 1); assert.ok(result.reasons.protected_data_auth_failed >= 1);
    assert.equal((await one("SELECT content FROM verse_chat_messages WHERE id = $1", [id])).content, "keep me readable");
    await c.query("UPDATE verse_chat_messages SET content_enc = $2 WHERE id = $1", [id, env]);
  });

  await t.test("the full lifecycle: seal everything, retire everything, restore everything", async () => {
    await c.query("INSERT INTO dm_messages (thread_id, sender_subaccount_id, content) VALUES ($1, 1, 'lifecycle dm')", [thread]);
    await c.query("UPDATE dm_threads SET last_message_text = 'readable preview' WHERE id = $1", [thread]);
    const before = (await one("SELECT protected_conversations_progress_v1() AS p")).p;
    for (const name of TABLES) { const r = await backfillTable(c, name, { batch: 3, limitBatches: 50 }); assert.equal(r.failed + r.raced, 0, `${name} ${JSON.stringify(r)}`); }
    const mid = (await one("SELECT protected_conversations_progress_v1() AS p")).p;
    for (const name of TABLES) assert.equal(mid[name].unsealedText, 0, `${name} unsealed after run`);
    assert.ok(before.dm_messages.unsealedText >= 1);
    for (const name of TABLES) { const r = await retireTable(c, name, { batch: 3, limitBatches: 50 }); assert.equal(r.failed + r.raced + r.refused, 0, `${name} ${JSON.stringify(r)}`); }
    const after = (await one("SELECT protected_conversations_progress_v1() AS p")).p;
    for (const name of TABLES) assert.equal(after[name].readableText, 0, `${name} readable after retire`);
    assert.equal((await one("SELECT count(*)::int AS n FROM dm_messages WHERE content = '[attachment]'")).n, 1, "markers survive retirement");
    const dump = (await one("SELECT string_agg(coalesce(content, '') || coalesce(content_enc, ''), '|') AS s FROM dm_messages")).s;
    assert.ok(!dump.includes("lifecycle dm"), "no readable body survives");
    const act = await one("SELECT * FROM verse_activity_events WHERE recipient_sub_acc_id = 2 LIMIT 1");
    assert.equal(act.payload.messagePreview, null); assert.equal(openActivityRow({ row: act }).payload.messagePreview, "older words");
    assert.equal(openThreadRow({ row: await one("SELECT id, last_message_text, last_message_text_enc FROM dm_threads WHERE id = $1", [thread]) }).last_message_text, "readable preview");
    for (const name of TABLES) { const r = await restoreTable(c, name, { batch: 3, limitBatches: 50 }); assert.equal(r.failed + r.raced, 0, `${name} ${JSON.stringify(r)}`); }
    const back = (await one("SELECT protected_conversations_progress_v1() AS p")).p;
    // Every sealed row is readable again — including rows first written sealed-only.
    for (const name of TABLES) assert.equal(back[name].readableText, back[name].sealed, `${name}: every sealed row readable after restore`);
    assert.equal((await one("SELECT content FROM dm_messages WHERE content = 'lifecycle dm'")).content, "lifecycle dm", "an older reader sees the text again");
    const preview = activityPreviewFields({ recipientSubAccId: 2, objectType: "dm_thread", objectId: thread, text: "p", mode: "sealed" });
    assert.equal(preview.messagePreview, null);
  });
});
