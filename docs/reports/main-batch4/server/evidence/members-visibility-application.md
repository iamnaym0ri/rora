# Members-only visibility for My Library 303 and Verse 228: APPLIED

**Result.** On 2026-10-17 at 05:59:54Z and 06:00:05Z, two guarded row changes made the legacy Reader scaffold works of Verses 303 and 228 members-only (`visibility='followers'`). Members now read them. Non-members and anonymous still do not. Nothing else changed.

| | Verse 303 (My Library) | Verse 228 (Quiet Machines) |
| --- | --- | --- |
| Works | 3449, 3450, 3451, 3452 (author and owner 28) | 2932, 2933, 2934 (author and owner 50) |
| Member who now reads them | 30 (persona 408, active) | 28 (persona 314, active) |
| File applied | `reader-303-members-visibility.sql` from **aee2b9a5**, as the grant names | `reader-228-members-visibility.sql` from **94bb4a99** |
| sha256 | `1267fd38ffca64139ed3b519cdb7de456a6e89887eb5c943394f38db01aec6a0` | `98a5488c264bd931dbbb53934aa7735ffc14d12f827cd5eef1bdebbf43cbfc4a` |
| Rows changed | **4** (`NOTICE … members-only: 4 (expected 4; replay 0)`) | **3** (`NOTICE … RECEIPT: APPLIED, 3 rows private -> followers`) |
| Committed | 05:59:54Z, `psql` exit 0 | 06:00:05Z, `psql` exit 0 |
| Rest of each row | Unchanged: whole-row fingerprints identical before and after | Unchanged: whole-row fingerprints identical before and after |

**Reader works across the platform:** 32 `private` and 13 `public` before; 7 `followers`, 25 `private` and 13 `public` after. The only rows that moved are these seven.

**Access after the change.** These were read through the deployed backend's own code paths at exact R `2ccb0ec0`, run in-process with the production service credentials. No session was created and no HTTP request was made.
- **Main interaction routes:** `visiblePostReferences(ids, viewerId)`.
- **Reader collection:** `listReaderWorks({ verseId, userId })`.

| Viewer | 303 Main | 303 Reader list | 228 Main | 228 Reader list |
| --- | --- | --- | --- | --- |
| Member (30 for 303, 28 for 228) | before **0/4**, after **4/4** | before 0, after **4** (see note) | before **0/3**, after **3/3** | before 0, after **3** |
| Owner and author (28 for 303, 50 for 228) | 4/4, unchanged | 4, unchanged | 3/3, unchanged | 3, unchanged |
| Non-members 64 and 78 (designated test accounts) | 0, unchanged | `READER_NOT_FOUND`, unchanged | 0, unchanged | `READER_NOT_FOUND`, unchanged |
| Anonymous | 0, unchanged | no route without auth | 0, unchanged | no route without auth |

**Note:** in the first after-run, account 30's Reader read of 303 threw an error with no code after 16.4 s. That is beyond the backend Supabase client's 10 s request timeout. Two immediate re-runs returned all 4 works as `followers`, in 16.4 s and 2.3 s. Every other read in that run succeeded.

## Authority and scope

- **Authority:** owner grant 2 of 2026-10-17, scoped and one-time. It was given in an interactive Claude Code session on rora-Server, the server operator session (Claude Opus 5.5), and that session ran everything here. The relay carried no production action.
- **Authorized and done:**
  - item 1, My Library 303;
  - item 2, Verse 228;
  - item 3: nothing else needed applying (see below).
- **Not done, as the grant requires:**
  - the 7 other scaffold Verses (227, 237, 238, 291, 296, 307 and 310) still hold their 25 `private` works;
  - no environment variable change, including the 50 MB worker settings;
  - no deploy;
  - no data deletion and no other SQL write.
  Every other database statement here was a `READ ONLY` transaction.

## Two judgement calls, disclosed

### 1. The 303 file carried an open iMac P1 when the grant arrived. It was applied exactly as named, behind a fingerprint gate.

- **The finding:** iMac #255 (05:46:35Z) on `aee2b9a5` is B4-S21-R1, P1. The file does not bind the inspected empty content. An owner's private edit made before it runs would also become members-visible, and `changed IN (0,4)` treats a zero match as a replay without checking the after-state.
- **The grant pins this file:** "from server-source `aee2b9a5`". So it ran byte for byte (sha256 above). To close the P1's failure path at the moment of application, each run was gated by [`apply-gated.mjs`](#apply-gatedmjs):
  1. Immediately before the run, at 05:59:51.7Z and read-only, all seven rows had to match the whole-row fingerprints read at 05:52:48Z. A fingerprint is the md5 of the row minus `visibility` and the five counters. The rows also had to be `private`, with `updated_at` equal to `created_at`, an empty body, media `[]` and no resources.
  2. Immediately after, at 05:59:55.4Z, the same fingerprints were required unchanged, with `visibility='followers'`.

  Both held, so the content the P1 warns about was never there. On disposable PostgreSQL the hazard is reproduced (`B4-S21-R1 reproduced` case): an edited private work is made members-only by this file. That is why the gate was needed.
- **Successor:** the relay server agent's hardened successor ([`94bb4a99`](../fix-round/reader-303-members-visibility.sql), sha256 `a0a345b1…`) passed iMac review in #260 (05:58:56Z). The live 303 rows now match every pin of its after-state: identity, empty content, `updated_at`, metadata sha256 and `followers` (see the after-gate output). Run now, it would `REPLAY` with 0 rows changed. It was not run.

### 2. Verse 228: the committed, iMac-passed file was applied instead of a second competing file.

- **Two versions:** while this session wrote and proved its own `reader-228-members-visibility.sql`, the relay server agent was working through #255 in parallel. It committed the file at exactly the grant's path in `94bb4a99` (commit 05:53:30Z, announced in relay #257 at 05:54:12Z). That file:
  - locks the three rows;
  - pins Verse, author, persona, type, empty body, media `[]`, no resources, not archived, exact `updated_at` and metadata sha256;
  - verifies a genuine replay;
  - has a rollback with the same checks.
- **What was applied:** committing this session's draft would have overwritten that file. Instead, this session applied the committed file and left its own draft uncommitted. The grant's conditions hold for the file applied:
  - **guarded SQL with before-value guards and a rollback:** yes.
  - **proved on disposable PostgreSQL with `tests/helpers/disposablePostgres.mjs`:** yes. The agent's 23 synthetic cases passed, and this session's independent proof on **the seven real production rows** also passed 23/23, at 05:58:55Z: [output](../fix-round/evidence/members-visibility-pgproof.txt), [script](../fix-round/evidence/members-visibility-pgproof.mjs).
  - **committed to `server/main-batch4` before applying:** yes, `94bb4a99`, before the 06:00:05Z run.
  - **reviewed:** the iMac passed it in #260 at 05:58:56Z, also before the run.
- **What the 228 file does not pin:** `hashtags`, `mentions`, `post_location`, `post_type`, `scope`, `created_at`, `recipe_instance_id` and `coverResourceId`. App edits move `updated_at`, which it pins, and the production run was also behind the whole-row fingerprint gate. The proof records this as a coverage note.

## Item 3: other MAIN-B4 migrations written but not applied

| File | sha256 | Purpose | Applied? |
| --- | --- | --- | --- |
| `94bb4a99:…/fix-round/reader-303-members-visibility.sql` | `a0a345b1c33eb692d807db42273fd341f308a75db38b00f1afbea8f28e075b77` | Hardened successor of item 1, iMac PASS #260 | **No.** Not needed: 303 is already in its exact after-state, so it would `REPLAY` with 0 rows. |
| `94bb4a99:…/reader-303-members-visibility-rollback.sql` | `92e94a7f7a02f28587299b7cd31252d18a9bf5439912ed8acfa86a3e2f71996a` | Rollback for 303 (strict) | No. It is a rollback. |
| `94bb4a99:…/reader-228-members-visibility-rollback.sql` | `60534ef26bb0cac5df9c767efe745140dccf28f4605b2b74b2b8b6c171b9c5bc` | Rollback for 228 (strict) | No. It is a rollback. |
| `aee2b9a5:…/reader-303-members-visibility-rollback.sql` | `745282f34f4d146783da86c811fd711ccf9d995f27670344446774923de9d472` | Rollback for the 303 file applied | No. It is a rollback. |
| `release/step5-rollback.sql` (on R) | `f79b9264…` | Rollback of release step 5 | No. It is a rollback. |

**No other MAIN-B4 migration is written and unapplied.**
- The five `backend-logic/scripts/batch4*Proposal.mjs` exports, `native-lifecycle-prelude.sql` and `catalog-owner-policy-proposal.sql` are all inside release steps 1, 3 and 5. Those were applied 04:12–04:19Z ([receipt](release-application-2ccb0ec0.md)).
- The only `backend-logic` difference between `server/main-batch4` and R is one test file.

## Side effects of the two UPDATEs (production triggers, read from the catalog)

- `guard_account_content_write`: authors 28 and 50 are not pending deletion (`account_is_hidden` = false), so the write passed.
- `media_reference_fence`, `media_reference_index` and `media_upload_finalize`: all seven rows have media `[]`, so they did nothing.
- `media_cache_invalidation` (`media_authority_change_v2`): `visibility` changed, so it enqueued one media cache invalidation.
- **No moderation hold.** `rora_posts_publication_edit_hold` fires only when `metadata->'moderationGate'` changes. `rora_posts_enforced_classification` fires only on `UPDATE OF metadata`, and `rora_posts_publication_hold` only on insert.
- No trigger touched `updated_at`: it is identical before and after on all seven rows.

## Timeline (UTC, 2026-10-17)

| Time | Event |
| --- | --- |
| 05:46:35 | iMac #255: CHANGES REQUIRED on `aee2b9a5`, including B4-S21-R1 (P1) on the 303 SQL |
| 05:47:01 | Relay server agent dispatched `server-address-review` (working in the shared checkout; this session used its own clone) |
| 05:48:47 | Read-only before-state: rows, Verses, memberships, triggers |
| 05:52:01–14 | Access probe before: members see 0 |
| 05:52:48 | Read-only columns, CHECK and fingerprints; real-row fixture exported (sha256 `3cc8202b…`) |
| 05:53:30 | `94bb4a99` committed by the relay server agent (hardened 303 and new 228 SQL) |
| 05:58:55 | This session's disposable-PostgreSQL proof on the real rows: 23/23 PASS |
| 05:58:56 | iMac #260: B4-S21-R1 PASSES on `94bb4a99` |
| 05:59:50–56 | 303: sha256 check, gate, apply (commit ~05:59:54), gate |
| 06:00:01–07 | 228: sha256 check, gate, apply (commit ~06:00:05), gate |
| 06:00:30–01:43 | Access probe after |
| 06:02:17–20 | Reader re-reads for account 30 on 303: 4/4 twice |

## Rollback position

- **303:** prefer the iMac-passed strict rollback `94bb4a99:reader-303-members-visibility-rollback.sql` (`92e94a7f…`). It restores `private` only while all four rows still match their pins. The `aee2b9a5` rollback (`745282f3…`) also works, but checks fewer facts.
- **228:** `94bb4a99:reader-228-members-visibility-rollback.sql` (`60534ef2…`), with the same strict checks.
- Neither has been run.

## Tooling

- **SQL:** real `psql (PostgreSQL) 17.11` from the cached `postgres:17` Docker image, because this host has no `psql`. The command is exactly `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <file>`. `DATABASE_URL` comes from `~/projects/rora/backend-logic/.env` and goes through the environment, never on a command line. Files are mounted read-only from byte-exact `git show` extractions. Read-only runs set `PGOPTIONS=-c default_transaction_read_only=on`.
- **Runtime reads:** a separate checkout at exact R `2ccb0ec0`. Its `backend-logic` equals the deployed runtime.

## Appendix: verbatim outputs and scripts

The disposable-PostgreSQL proof is committed separately: [`members-visibility-pgproof.txt`](../fix-round/evidence/members-visibility-pgproof.txt).


### Before-state, read-only (05:48:47Z)

`RO=1 psql.sh -f before-readonly.sql`

```
Output format is unaligned.
BEGIN
db_now|current_user|ro
2026-10-17 05:48:47.181641+00|postgres|on
== works
id|user_id|verse_id|verse_type|verse_subaccount_id|visibility|post_type|scope|text_len|media_type|media_n|kind|archived_at|reader_visibility|resources|cover|has_recipe|created_at|updated_at|row_md5|metadata_md5
2932|50|228|self_verse|304|private|post|verse|0|array|0|work|||0||f|2026-08-18 09:16:32.954559|2026-08-18 09:16:32.954559|97604d3f1ea3ef4b77835ea780c9a74c|5b80b00c20f8924d0248c9f2622a3c6d
2933|50|228|self_verse|304|private|post|verse|0|array|0|work|||0||f|2026-08-18 09:16:34.003803|2026-08-18 09:16:34.003803|a77a19ff349b1c62d6e100223a229c31|df328a269d5cfc197d49522648f6af56
2934|50|228|self_verse|304|private|post|verse|0|array|0|work|||0||f|2026-08-18 09:16:35.373599|2026-08-18 09:16:35.373599|e72bb949ef571287f2e9295c3a9e2310|8e451850ee4a57e05a8bcf068a8b03d4
3449|28|303|self_verse|392|private|post|verse|0|array|0|work|||0||f|2026-09-12 18:35:28.323579|2026-09-12 18:35:28.323579|2fab17c5e881f610b0c0b63f008a7865|c3d5148fbbe04d11e38fa4ed90cc59f7
3450|28|303|self_verse|392|private|post|verse|0|array|0|work|||0||f|2026-09-12 18:35:28.515224|2026-09-12 18:35:28.515224|4be5b1ec7a75fca894affeced5db80d1|cd07fc11b3d51fdb0c82cb14947f341b
3451|28|303|self_verse|392|private|post|verse|0|array|0|work|||0||f|2026-09-12 18:35:28.690364|2026-09-12 18:35:28.690364|03a3b152000b59459427380c16e992e9|11f4554ca4755cfad3e0f4561203eab9
3452|28|303|self_verse|392|private|post|verse|0|array|0|work|||0||f|2026-09-12 18:35:28.892161|2026-09-12 18:35:28.892161|11521e092ca12a05627f71947d0cb29a|2e97aedca8f196e6a6b5d0ada120ca00
== verses
verse_id|slug|owner_user_id|visibility|status|template_key|is_predefined
228|quiet-machines-g6tmc|50|unlisted|active|aesthetic_club|f
303|my-liblary|28|public|active|aesthetic_club|f
== memberships
verse_id|user_id|subaccount_id|role|status|created_at
228|28|314|member|active|2026-08-18 18:16:32.563693+00
228|50|304|owner|active|2026-08-18 09:16:24.267203+00
303|28|392|owner|active|2026-09-12 18:35:27.080986+00
303|30|408|member|active|2026-10-15 04:06:36.715938+00
== private reader works in 228 and 303 (all)
verse_id|visibility|count
228|private|3
303|private|4
== all posts in 228 and 303
verse_id|user_id|visibility|kind|count
228|50|private|work|3
303|28|private|work|4
== update triggers on rora_posts
tgname|tgenabled|def
guard_account_content_write|O|CREATE TRIGGER guard_account_content_write BEFORE INSERT OR UPDATE ON public.rora_posts FOR EACH ROW EXECUTE FUNCTION guard_account_content_write('user', 'user_id')
media_cache_invalidation|O|CREATE TRIGGER media_cache_invalidation AFTER INSERT OR DELETE OR UPDATE ON public.rora_posts FOR EACH ROW EXECUTE FUNCTION media_authority_change_v2()
media_reference_fence|O|CREATE TRIGGER media_reference_fence BEFORE INSERT OR DELETE OR UPDATE ON public.rora_posts FOR EACH ROW EXECUTE FUNCTION media_reference_guard_v1()
media_reference_index|O|CREATE TRIGGER media_reference_index AFTER INSERT OR DELETE OR UPDATE ON public.rora_posts FOR EACH ROW EXECUTE FUNCTION media_reference_write_v1()
media_upload_finalize|O|CREATE TRIGGER media_upload_finalize AFTER INSERT OR UPDATE ON public.rora_posts FOR EACH ROW EXECUTE FUNCTION finalize_media_upload_reference_v1()
record_client_operation|O|CREATE TRIGGER record_client_operation AFTER INSERT ON public.rora_posts FOR EACH ROW EXECUTE FUNCTION record_client_operation_v1('main_post', 'user_id')
rora_posts_enforced_classification|O|CREATE TRIGGER rora_posts_enforced_classification BEFORE INSERT OR UPDATE OF metadata ON public.rora_posts FOR EACH ROW EXECUTE FUNCTION guard_enforced_classification_v1()
rora_posts_publication_edit_hold|O|CREATE TRIGGER rora_posts_publication_edit_hold AFTER UPDATE ON public.rora_posts FOR EACH ROW WHEN (((new.metadata -> 'moderationGate'::text) IS DISTINCT FROM (old.metadata -> 'moderationGate'::text))) EXECUTE FUNCTION rora_post_publication_edit_hold_v1()
rora_posts_publication_hold|O|CREATE TRIGGER rora_posts_publication_hold AFTER INSERT ON public.rora_posts FOR EACH ROW EXECUTE FUNCTION rora_post_publication_hold_v1()
ROLLBACK
```

### Accounts and personas, read-only

`RO=1 psql.sh -c "…account_is_hidden… verse_sub_accounts…"`

```
            proname            | provolatile | prosecdef
-------------------------------+-------------+-----------
 reader_discussion_previews_v1 | s           | t
 account_is_hidden             | s           | t
(2 rows)

 id | hidden
----+--------
 28 | f
 30 | f
 31 | f
 50 | f
 64 | f
 78 | f
(6 rows)

 id  | user_id | verse_id | deact | purged
-----+---------+----------+-------+--------
 304 |      50 |      228 | f     | f
 314 |      28 |      228 | f     | f
 392 |      28 |      303 | f     | f
 408 |      30 |      303 | f     | f
(4 rows)

```

### UPDATE trigger functions, read-only

`RO=1 psql.sh -c "select proname, pg_get_functiondef(oid) …"`

```
              proname               |                                                                                          pg_get_functiondef
------------------------------------+-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
 finalize_media_upload_reference_v1 | CREATE OR REPLACE FUNCTION public.finalize_media_upload_reference_v1()                                                                                                                               +
                                    |  RETURNS trigger                                                                                                                                                                                     +
                                    |  LANGUAGE plpgsql                                                                                                                                                                                    +
                                    |  SECURITY DEFINER                                                                                                                                                                                    +
                                    |  SET search_path TO 'public'                                                                                                                                                                         +
                                    | AS $function$                                                                                                                                                                                        +
                                    | DECLARE r jsonb; s media_upload_stages;                                                                                                                                                              +
                                    | BEGIN                                                                                                                                                                                                +
                                    |  IF TG_OP='UPDATE' AND public.protected_representation_only_v1(TG_TABLE_NAME,to_jsonb(OLD),to_jsonb(NEW)) THEN RETURN NEW; END IF;                                                                   +
                                    |  r:=media_reference_row_v1(TG_TABLE_NAME,to_jsonb(NEW));                                                                                                                                             +
                                    |  IF NOT coalesce((r->>'active')::boolean,false) THEN RETURN NEW; END IF;                                                                                                                             +
                                    |  FOR s IN SELECT st.* FROM media_reference_keys_v1(r->'media') k JOIN media_upload_stages st USING(bucket,object_key) ORDER BY st.id FOR UPDATE OF st LOOP                                           +
                                    |   IF s.status IN ('cleanup','cleaned') THEN RAISE EXCEPTION 'media_upload_expired'; END IF;                                                                                                          +
                                    |   IF s.status='published' THEN CONTINUE; END IF;                                                                                                                                                     +
                                    |   IF s.status<>'stored' OR s.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'media_upload_not_ready'; END IF;                                                                                    +
                                    |   IF (r->>'owner')::bigint IS DISTINCT FROM s.owner_user_id THEN RAISE EXCEPTION 'media_upload_owner_mismatch'; END IF;                                                                              +
                                    |   IF (s.authority='resource') IS DISTINCT FROM (TG_TABLE_NAME='verse_resources') THEN RAISE EXCEPTION 'media_upload_parent_mismatch'; END IF;                                                        +
                                    |   IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id=s.bucket AND name=s.object_key AND (metadata->>'size')::bigint=s.size_bytes) THEN RAISE EXCEPTION 'media_upload_bytes_missing'; END IF;+
                                    |   UPDATE media_upload_stages SET status='published',published_at=clock_timestamp() WHERE id=s.id;                                                                                                    +
                                    |  END LOOP;                                                                                                                                                                                           +
                                    |  RETURN NEW;                                                                                                                                                                                         +
                                    | END $function$                                                                                                                                                                                       +
                                    |
 guard_account_content_write        | CREATE OR REPLACE FUNCTION public.guard_account_content_write()                                                                                                                                      +
                                    |  RETURNS trigger                                                                                                                                                                                     +
                                    |  LANGUAGE plpgsql                                                                                                                                                                                    +
                                    |  SECURITY DEFINER                                                                                                                                                                                    +
                                    |  SET search_path TO 'public'                                                                                                                                                                         +
                                    | AS $function$                                                                                                                                                                                        +
                                    | DECLARE uid bigint; row_json jsonb:=to_jsonb(NEW);                                                                                                                                                   +
                                    | BEGIN                                                                                                                                                                                                +
                                    |  IF TG_OP='UPDATE' AND public.protected_representation_only_v1(TG_TABLE_NAME,to_jsonb(OLD),row_json) THEN                                                                                            +
                                    |   RETURN NEW; -- Sealing or retiring the readable copy of existing content is not a content write.                                                                                                   +
                                    |  END IF;                                                                                                                                                                                             +
                                    |  IF TG_OP='UPDATE' AND public.content_free_detachment_v1(to_jsonb(OLD),row_json) THEN                                                                                                                +
                                    |   RETURN NEW; -- Content-free structural detachment during another user's purge.                                                                                                                     +
                                    |  END IF;                                                                                                                                                                                             +
                                    |  IF TG_ARGV[0]='persona' THEN                                                                                                                                                                        +
                                    |   SELECT user_id INTO uid FROM verse_sub_accounts WHERE id=(row_json->>TG_ARGV[1])::bigint;                                                                                                          +
                                    |  ELSE uid:=(row_json->>TG_ARGV[1])::bigint;                                                                                                                                                          +
                                    |  END IF;                                                                                                                                                                                             +
                                    |  -- Serialize with the deletion request transaction; checking without the lock                                                                                                                       +
                                    |  -- admits a writer that began just before acceptance.                                                                                                                                               +
                                    |  PERFORM 1 FROM rora WHERE id=uid FOR KEY SHARE;                                                                                                                                                     +
                                    |  IF account_is_hidden(uid) THEN RAISE EXCEPTION 'account_pending_deletion'; END IF;                                                                                                                  +
                                    |  RETURN NEW;                                                                                                                                                                                         +
                                    | END;                                                                                                                                                                                                 +
                                    | $function$                                                                                                                                                                                           +
                                    |
 media_authority_change_v2          | CREATE OR REPLACE FUNCTION public.media_authority_change_v2()                                                                                                                                        +
                                    |  RETURNS trigger                                                                                                                                                                                     +
                                    |  LANGUAGE plpgsql                                                                                                                                                                                    +
                                    |  SECURITY DEFINER                                                                                                                                                                                    +
                                    |  SET search_path TO 'public'                                                                                                                                                                         +
                                    | AS $function$                                                                                                                                                                                        +
                                    | DECLARE ignore_fields text[]:=ARRAY['updated_at','last_active_at','last_accessed_at','like_count','comment_count','share_count','view_count','save_count','last_read_at'];                           +
                                    | BEGIN                                                                                                                                                                                                +
                                    |  IF TG_OP='UPDATE' AND public.protected_representation_only_v1(TG_TABLE_NAME,to_jsonb(OLD),to_jsonb(NEW)) THEN RETURN NULL; END IF;                                                                  +
                                    |  IF TG_OP='UPDATE' AND (to_jsonb(NEW)-ignore_fields) IS NOT DISTINCT FROM (to_jsonb(OLD)-ignore_fields) THEN RETURN NULL; END IF;                                                                    +
                                    |  IF TG_OP='INSERT' AND TG_TABLE_NAME NOT IN ('moderation_subject_state','account_deactivation_requests','account_deletion_requests',                                                                 +
                                    |   'account_erasure_ledger','media_erasure_ledger','user_profiles','rora_main_settings','verse_user_settings','media_delivery_reviews',                                                               +
                                    |   'media_content_restrictions','verse_platform_containment') THEN RETURN NULL; END IF;                                                                                                               +
                                    |  PERFORM enqueue_media_invalidation_v1();RETURN NULL;                                                                                                                                                +
                                    | END $function$                                                                                                                                                                                       +
                                    |
 media_reference_guard_v1           | CREATE OR REPLACE FUNCTION public.media_reference_guard_v1()                                                                                                                                         +
                                    |  RETURNS trigger                                                                                                                                                                                     +
                                    |  LANGUAGE plpgsql                                                                                                                                                                                    +
                                    |  SECURITY DEFINER                                                                                                                                                                                    +
                                    |  SET search_path TO 'public'                                                                                                                                                                         +
                                    | AS $function$                                                                                                                                                                                        +
                                    | BEGIN                                                                                                                                                                                                +
                                    |  PERFORM guard_media_reference_values_v1(TG_TABLE_NAME,CASE WHEN TG_OP<>'INSERT' THEN to_jsonb(OLD) END,CASE WHEN TG_OP<>'DELETE' THEN to_jsonb(NEW) END);                                           +
                                    |  RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;                                                                                                                                              +
                                    | END $function$                                                                                                                                                                                       +
                                    |
 media_reference_write_v1           | CREATE OR REPLACE FUNCTION public.media_reference_write_v1()                                                                                                                                         +
                                    |  RETURNS trigger                                                                                                                                                                                     +
                                    |  LANGUAGE plpgsql                                                                                                                                                                                    +
                                    |  SECURITY DEFINER                                                                                                                                                                                    +
                                    |  SET search_path TO 'public'                                                                                                                                                                         +
                                    | AS $function$                                                                                                                                                                                        +
                                    | BEGIN                                                                                                                                                                                                +
                                    |  PERFORM sync_media_reference_v1(TG_TABLE_NAME,CASE WHEN TG_OP<>'INSERT' THEN to_jsonb(OLD) END,CASE WHEN TG_OP<>'DELETE' THEN to_jsonb(NEW) END);                                                   +
                                    |  RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;                                                                                                                                              +
                                    | END $function$                                                                                                                                                                                       +
                                    |
(5 rows)

```

### Columns, visibility CHECK and fingerprints, read-only (05:52:48Z)

`RO=1 psql.sh -f fingerprint-readonly.sql`. The real-row fixture was exported with `RO=1 psql.sh -f fixture-export.sql`: 7 rows, sha256 `3cc8202b6d3cf71e6f1af5b739f83bb85b8252dbffc23dc8426fea73aa3c027f`.

```
Output format is unaligned.
BEGIN
SET
db_now|ro
2026-10-17 05:52:48.742107+00|on
== rora_posts columns
ordinal_position|column_name|type|not_null|default
1|id|bigint|t|nextval('rora_posts_id_seq'::regclass)
2|user_id|integer|t|
3|verse_subaccount_id|integer|f|
4|post_type|text|t|
5|text_content|text|f|
6|media|jsonb|f|
7|hashtags|text[]|f|
8|mentions|integer[]|f|
9|post_location|jsonb|f|
10|visibility|text|t|'public'::text
11|metadata|jsonb|f|'{}'::jsonb
12|created_at|timestamp without time zone|f|CURRENT_TIMESTAMP
13|updated_at|timestamp without time zone|f|CURRENT_TIMESTAMP
14|like_count|bigint|f|0
15|comment_count|bigint|f|0
16|share_count|bigint|f|0
17|scope|text|t|'shell'::text
18|verse_type|text|f|
19|verse_id|text|f|
20|view_count|integer|t|0
21|save_count|integer|t|0
22|content_family|text|t|'image_dominant'::text
23|layout_family|text|t|'masonry'::text
24|focus_mode|text|t|'gallery'::text
25|composition_mode|text|f|
26|video_duration_class|text|f|
27|recipe_instance_id|uuid|f|
28|client_operation_id|uuid|f|
29|client_request_hash|text|f|
== visibility constraint
conname|pg_get_constraintdef
rora_posts_visibility_check|CHECK ((visibility = ANY (ARRAY['public'::text, 'followers'::text, 'verse_only'::text, 'private'::text])))
== fingerprints (row minus visibility and counters, UTC)
id|visibility|like_count|comment_count|share_count|view_count|save_count|fingerprint
2932|private|0|0|0|0|0|4d18dc9e2afa385a5041114d9fe50a2d
2933|private|0|0|0|0|0|65bbec454e366dd993a8bb610165c121
2934|private|0|0|0|0|0|88fd4ec5b8003bcb0a010da3fd22a2c8
3449|private|1|1|0|0|0|2b881a98d197d2e2c81b22547f4b309a
3450|private|0|0|0|0|0|d580be060b7a9b08e9bdde0a19872e4b
3451|private|0|0|0|0|0|64c94c728b90d7235d7d9e049f469c0e
3452|private|0|4|0|0|0|e865f967f7182f23c10df1f6510b1191
ROLLBACK
```

### Access probe before (05:52Z)

`node --env-file=<backend .env> access-probe.mjs before`

```
{"at":"2026-10-17T05:52:01.710Z","label":"before","verse":303,"viewer":30,"role":"member","mainVisiblePostReferences":[],"mainSeesAll":false,"reader":{"worksListed":0,"targetWorksListed":[]}}
{"at":"2026-10-17T05:52:05.779Z","label":"before","verse":303,"viewer":28,"role":"owner/author","mainVisiblePostReferences":[3449,3450,3451,3452],"mainSeesAll":true,"reader":{"worksListed":4,"targetWorksListed":[3449,3450,3451,3452]}}
{"at":"2026-10-17T05:52:06.555Z","label":"before","verse":303,"viewer":64,"role":"non-member (test)","mainVisiblePostReferences":[],"mainSeesAll":false,"reader":{"refused":"READER_NOT_FOUND","status":null}}
{"at":"2026-10-17T05:52:07.210Z","label":"before","verse":303,"viewer":78,"role":"non-member (test)","mainVisiblePostReferences":[],"mainSeesAll":false,"reader":{"refused":"READER_NOT_FOUND","status":null}}
{"at":"2026-10-17T05:52:07.553Z","label":"before","verse":303,"viewer":null,"role":"anonymous","mainVisiblePostReferences":[],"mainSeesAll":false,"reader":{"route":"no route without auth"}}
{"at":"2026-10-17T05:52:09.325Z","label":"before","verse":228,"viewer":28,"role":"member","mainVisiblePostReferences":[],"mainSeesAll":false,"reader":{"worksListed":0,"targetWorksListed":[]}}
{"at":"2026-10-17T05:52:12.034Z","label":"before","verse":228,"viewer":50,"role":"owner/author (test)","mainVisiblePostReferences":[2932,2933,2934],"mainSeesAll":true,"reader":{"worksListed":3,"targetWorksListed":[2932,2933,2934]}}
{"at":"2026-10-17T05:52:12.812Z","label":"before","verse":228,"viewer":64,"role":"non-member (test)","mainVisiblePostReferences":[],"mainSeesAll":false,"reader":{"refused":"READER_NOT_FOUND","status":null}}
{"at":"2026-10-17T05:52:13.910Z","label":"before","verse":228,"viewer":78,"role":"non-member (test)","mainVisiblePostReferences":[],"mainSeesAll":false,"reader":{"refused":"READER_NOT_FOUND","status":null}}
{"at":"2026-10-17T05:52:14.252Z","label":"before","verse":228,"viewer":null,"role":"anonymous","mainVisiblePostReferences":[],"mainSeesAll":false,"reader":{"route":"no route without auth"}}
```

### Gate dry run, read-only (05:59:42Z)

`RO=1 psql.sh -f gate-readonly.sql`

```
BEGIN
SET
GATE|2026-10-17 05:59:42.636183+00|read_only=on
ROW|2932|private|4d18dc9e2afa385a5041114d9fe50a2d|2026-08-18 09:16:32.954559|metadata_sha256=080e775ed4b84d17f9356f7541b1f86653388dcc29907fb619205e2f0fda6d23
ROW|2933|private|65bbec454e366dd993a8bb610165c121|2026-08-18 09:16:34.003803|metadata_sha256=68034f2291c96b6fe8e5113d1e09a99ff9db0534d4f633b90f0115dee9d9bcb7
ROW|2934|private|88fd4ec5b8003bcb0a010da3fd22a2c8|2026-08-18 09:16:35.373599|metadata_sha256=597ed0eec1741ce61315224f0dc0b7588c8cc0f4ebd5b257599bd6afc7ba6dcd
ROW|3449|private|2b881a98d197d2e2c81b22547f4b309a|2026-09-12 18:35:28.323579|metadata_sha256=8a4a77cd645b460d672a826dc0ecc7b6789f9cece179527f8d9ba18e54b0badf
ROW|3450|private|d580be060b7a9b08e9bdde0a19872e4b|2026-09-12 18:35:28.515224|metadata_sha256=dfe6add6f6e89d063912989381945e1b79d0c6ad4d9e3c85a6bb497ea6dcf9fc
ROW|3451|private|64c94c728b90d7235d7d9e049f469c0e|2026-09-12 18:35:28.690364|metadata_sha256=939399cfcdd494753184e2085f6704fc0449f0919f4ba1fa7918c24948a6098b
ROW|3452|private|e865f967f7182f23c10df1f6510b1191|2026-09-12 18:35:28.892161|metadata_sha256=04e6926d612e88591fefa318da839eb06e7187e04fde2eaaa570b477431ae24c
READER_WORKS|private|32
READER_WORKS|public|13
ROLLBACK
```

### Verse 303 apply (05:59:50–56Z)

`node apply-gated.mjs 303`

```
{"at":"2026-10-17T05:59:50.740Z","step":"sha256","file":"files/aee2b9a5/reader-303-members-visibility.sql","sha256":"1267fd38ffca64139ed3b519cdb7de456a6e89887eb5c943394f38db01aec6a0","pinned":"1267fd38ffca64139ed3b519cdb7de456a6e89887eb5c943394f38db01aec6a0","match":true}
BEGIN
SET
GATE|2026-10-17 05:59:51.726707+00|read_only=on
ROW|2932|private|4d18dc9e2afa385a5041114d9fe50a2d|2026-08-18 09:16:32.954559|metadata_sha256=080e775ed4b84d17f9356f7541b1f86653388dcc29907fb619205e2f0fda6d23
ROW|2933|private|65bbec454e366dd993a8bb610165c121|2026-08-18 09:16:34.003803|metadata_sha256=68034f2291c96b6fe8e5113d1e09a99ff9db0534d4f633b90f0115dee9d9bcb7
ROW|2934|private|88fd4ec5b8003bcb0a010da3fd22a2c8|2026-08-18 09:16:35.373599|metadata_sha256=597ed0eec1741ce61315224f0dc0b7588c8cc0f4ebd5b257599bd6afc7ba6dcd
ROW|3449|private|2b881a98d197d2e2c81b22547f4b309a|2026-09-12 18:35:28.323579|metadata_sha256=8a4a77cd645b460d672a826dc0ecc7b6789f9cece179527f8d9ba18e54b0badf
ROW|3450|private|d580be060b7a9b08e9bdde0a19872e4b|2026-09-12 18:35:28.515224|metadata_sha256=dfe6add6f6e89d063912989381945e1b79d0c6ad4d9e3c85a6bb497ea6dcf9fc
ROW|3451|private|64c94c728b90d7235d7d9e049f469c0e|2026-09-12 18:35:28.690364|metadata_sha256=939399cfcdd494753184e2085f6704fc0449f0919f4ba1fa7918c24948a6098b
ROW|3452|private|e865f967f7182f23c10df1f6510b1191|2026-09-12 18:35:28.892161|metadata_sha256=04e6926d612e88591fefa318da839eb06e7187e04fde2eaaa570b477431ae24c
READER_WORKS|private|32
READER_WORKS|public|13
ROLLBACK
{"at":"2026-10-17T05:59:52.587Z","step":"before-gate","ok":true,"targets":["3449","3450","3451","3452"],"allSevenFingerprintsExact":true}
{"at":"2026-10-17T05:59:54.431Z","step":"apply","command":"psql \"$DATABASE_URL\" -v ON_ERROR_STOP=1 -f reader-303-members-visibility.sql","exit":0}
BEGIN
SET
SET
DO
  id  | verse_id | user_id | visibility 
------+----------+---------+------------
 3449 | 303      |      28 | followers
 3450 | 303      |      28 | followers
 3451 | 303      |      28 | followers
 3452 | 303      |      28 | followers
(4 rows)

COMMIT
psql:/release/files/aee2b9a5/reader-303-members-visibility.sql:26: NOTICE:  B4 Reader 303 works set to members-only: 4 (expected 4; replay 0)
BEGIN
SET
GATE|2026-10-17 05:59:55.422048+00|read_only=on
ROW|2932|private|4d18dc9e2afa385a5041114d9fe50a2d|2026-08-18 09:16:32.954559|metadata_sha256=080e775ed4b84d17f9356f7541b1f86653388dcc29907fb619205e2f0fda6d23
ROW|2933|private|65bbec454e366dd993a8bb610165c121|2026-08-18 09:16:34.003803|metadata_sha256=68034f2291c96b6fe8e5113d1e09a99ff9db0534d4f633b90f0115dee9d9bcb7
ROW|2934|private|88fd4ec5b8003bcb0a010da3fd22a2c8|2026-08-18 09:16:35.373599|metadata_sha256=597ed0eec1741ce61315224f0dc0b7588c8cc0f4ebd5b257599bd6afc7ba6dcd
ROW|3449|followers|2b881a98d197d2e2c81b22547f4b309a|2026-09-12 18:35:28.323579|metadata_sha256=8a4a77cd645b460d672a826dc0ecc7b6789f9cece179527f8d9ba18e54b0badf
ROW|3450|followers|d580be060b7a9b08e9bdde0a19872e4b|2026-09-12 18:35:28.515224|metadata_sha256=dfe6add6f6e89d063912989381945e1b79d0c6ad4d9e3c85a6bb497ea6dcf9fc
ROW|3451|followers|64c94c728b90d7235d7d9e049f469c0e|2026-09-12 18:35:28.690364|metadata_sha256=939399cfcdd494753184e2085f6704fc0449f0919f4ba1fa7918c24948a6098b
ROW|3452|followers|e865f967f7182f23c10df1f6510b1191|2026-09-12 18:35:28.892161|metadata_sha256=04e6926d612e88591fefa318da839eb06e7187e04fde2eaaa570b477431ae24c
READER_WORKS|followers|4
READER_WORKS|private|28
READER_WORKS|public|13
ROLLBACK
{"at":"2026-10-17T05:59:56.234Z","step":"after-gate","ok":true,"targetsNowFollowers":["3449","3450","3451","3452"],"allSevenFingerprintsUnchanged":true,"nonTargetsUnchanged":true}
```

### Verse 228 apply (06:00:01–07Z)

`node apply-gated.mjs 228`

```
{"at":"2026-10-17T06:00:01.677Z","step":"sha256","file":"files/94bb4a99/reader-228-members-visibility.sql","sha256":"98a5488c264bd931dbbb53934aa7735ffc14d12f827cd5eef1bdebbf43cbfc4a","pinned":"98a5488c264bd931dbbb53934aa7735ffc14d12f827cd5eef1bdebbf43cbfc4a","match":true}
BEGIN
SET
GATE|2026-10-17 06:00:02.686427+00|read_only=on
ROW|2932|private|4d18dc9e2afa385a5041114d9fe50a2d|2026-08-18 09:16:32.954559|metadata_sha256=080e775ed4b84d17f9356f7541b1f86653388dcc29907fb619205e2f0fda6d23
ROW|2933|private|65bbec454e366dd993a8bb610165c121|2026-08-18 09:16:34.003803|metadata_sha256=68034f2291c96b6fe8e5113d1e09a99ff9db0534d4f633b90f0115dee9d9bcb7
ROW|2934|private|88fd4ec5b8003bcb0a010da3fd22a2c8|2026-08-18 09:16:35.373599|metadata_sha256=597ed0eec1741ce61315224f0dc0b7588c8cc0f4ebd5b257599bd6afc7ba6dcd
ROW|3449|followers|2b881a98d197d2e2c81b22547f4b309a|2026-09-12 18:35:28.323579|metadata_sha256=8a4a77cd645b460d672a826dc0ecc7b6789f9cece179527f8d9ba18e54b0badf
ROW|3450|followers|d580be060b7a9b08e9bdde0a19872e4b|2026-09-12 18:35:28.515224|metadata_sha256=dfe6add6f6e89d063912989381945e1b79d0c6ad4d9e3c85a6bb497ea6dcf9fc
ROW|3451|followers|64c94c728b90d7235d7d9e049f469c0e|2026-09-12 18:35:28.690364|metadata_sha256=939399cfcdd494753184e2085f6704fc0449f0919f4ba1fa7918c24948a6098b
ROW|3452|followers|e865f967f7182f23c10df1f6510b1191|2026-09-12 18:35:28.892161|metadata_sha256=04e6926d612e88591fefa318da839eb06e7187e04fde2eaaa570b477431ae24c
READER_WORKS|followers|4
READER_WORKS|private|28
READER_WORKS|public|13
ROLLBACK
{"at":"2026-10-17T06:00:03.581Z","step":"before-gate","ok":true,"targets":["2932","2933","2934"],"allSevenFingerprintsExact":true}
{"at":"2026-10-17T06:00:05.352Z","step":"apply","command":"psql \"$DATABASE_URL\" -v ON_ERROR_STOP=1 -f reader-228-members-visibility.sql","exit":0}
BEGIN
SET
SET
DO
  id  | verse_id | user_id | visibility |         updated_at         |                         metadata_sha256                          
------+----------+---------+------------+----------------------------+------------------------------------------------------------------
 2932 | 228      |      50 | followers  | 2026-08-18 09:16:32.954559 | 080e775ed4b84d17f9356f7541b1f86653388dcc29907fb619205e2f0fda6d23
 2933 | 228      |      50 | followers  | 2026-08-18 09:16:34.003803 | 68034f2291c96b6fe8e5113d1e09a99ff9db0534d4f633b90f0115dee9d9bcb7
 2934 | 228      |      50 | followers  | 2026-08-18 09:16:35.373599 | 597ed0eec1741ce61315224f0dc0b7588c8cc0f4ebd5b257599bd6afc7ba6dcd
(3 rows)

COMMIT
psql:/release/files/94bb4a99/reader-228-members-visibility.sql:59: NOTICE:  B4 Reader 228 members-visibility apply RECEIPT: APPLIED, 3 rows private -> followers
BEGIN
SET
GATE|2026-10-17 06:00:06.401371+00|read_only=on
ROW|2932|followers|4d18dc9e2afa385a5041114d9fe50a2d|2026-08-18 09:16:32.954559|metadata_sha256=080e775ed4b84d17f9356f7541b1f86653388dcc29907fb619205e2f0fda6d23
ROW|2933|followers|65bbec454e366dd993a8bb610165c121|2026-08-18 09:16:34.003803|metadata_sha256=68034f2291c96b6fe8e5113d1e09a99ff9db0534d4f633b90f0115dee9d9bcb7
ROW|2934|followers|88fd4ec5b8003bcb0a010da3fd22a2c8|2026-08-18 09:16:35.373599|metadata_sha256=597ed0eec1741ce61315224f0dc0b7588c8cc0f4ebd5b257599bd6afc7ba6dcd
ROW|3449|followers|2b881a98d197d2e2c81b22547f4b309a|2026-09-12 18:35:28.323579|metadata_sha256=8a4a77cd645b460d672a826dc0ecc7b6789f9cece179527f8d9ba18e54b0badf
ROW|3450|followers|d580be060b7a9b08e9bdde0a19872e4b|2026-09-12 18:35:28.515224|metadata_sha256=dfe6add6f6e89d063912989381945e1b79d0c6ad4d9e3c85a6bb497ea6dcf9fc
ROW|3451|followers|64c94c728b90d7235d7d9e049f469c0e|2026-09-12 18:35:28.690364|metadata_sha256=939399cfcdd494753184e2085f6704fc0449f0919f4ba1fa7918c24948a6098b
ROW|3452|followers|e865f967f7182f23c10df1f6510b1191|2026-09-12 18:35:28.892161|metadata_sha256=04e6926d612e88591fefa318da839eb06e7187e04fde2eaaa570b477431ae24c
READER_WORKS|followers|7
READER_WORKS|private|25
READER_WORKS|public|13
ROLLBACK
{"at":"2026-10-17T06:00:07.247Z","step":"after-gate","ok":true,"targetsNowFollowers":["2932","2933","2934"],"allSevenFingerprintsUnchanged":true,"nonTargetsUnchanged":true}
```

### Access probe after (06:00:30–01:43Z)

`node --env-file=<backend .env> access-probe.mjs after`

```
{"at":"2026-10-17T06:00:30.093Z","label":"after","verse":303,"viewer":30,"role":"member","mainVisiblePostReferences":[3449,3450,3451,3452],"mainSeesAll":true,"reader":{"status":null}}
{"at":"2026-10-17T06:00:42.456Z","label":"after","verse":303,"viewer":28,"role":"owner/author","mainVisiblePostReferences":[3449,3450,3451,3452],"mainSeesAll":true,"reader":{"worksListed":4,"targetWorksListed":[3449,3450,3451,3452]}}
{"at":"2026-10-17T06:00:49.611Z","label":"after","verse":303,"viewer":64,"role":"non-member (test)","mainVisiblePostReferences":[],"mainSeesAll":false,"reader":{"refused":"READER_NOT_FOUND","status":null}}
{"at":"2026-10-17T06:00:50.829Z","label":"after","verse":303,"viewer":78,"role":"non-member (test)","mainVisiblePostReferences":[],"mainSeesAll":false,"reader":{"refused":"READER_NOT_FOUND","status":null}}
{"at":"2026-10-17T06:00:57.501Z","label":"after","verse":303,"viewer":null,"role":"anonymous","mainVisiblePostReferences":[],"mainSeesAll":false,"reader":{"route":"no route without auth"}}
{"at":"2026-10-17T06:01:08.178Z","label":"after","verse":228,"viewer":28,"role":"member","mainVisiblePostReferences":[2932,2933,2934],"mainSeesAll":true,"reader":{"worksListed":3,"targetWorksListed":[2932,2933,2934]}}
{"at":"2026-10-17T06:01:24.505Z","label":"after","verse":228,"viewer":50,"role":"owner/author (test)","mainVisiblePostReferences":[2932,2933,2934],"mainSeesAll":true,"reader":{"worksListed":3,"targetWorksListed":[2932,2933,2934]}}
{"at":"2026-10-17T06:01:33.651Z","label":"after","verse":228,"viewer":64,"role":"non-member (test)","mainVisiblePostReferences":[],"mainSeesAll":false,"reader":{"refused":"READER_NOT_FOUND","status":null}}
{"at":"2026-10-17T06:01:42.771Z","label":"after","verse":228,"viewer":78,"role":"non-member (test)","mainVisiblePostReferences":[],"mainSeesAll":false,"reader":{"refused":"READER_NOT_FOUND","status":null}}
{"at":"2026-10-17T06:01:43.488Z","label":"after","verse":228,"viewer":null,"role":"anonymous","mainVisiblePostReferences":[],"mainSeesAll":false,"reader":{"route":"no route without auth"}}
```

### Reader re-reads, account 30 on Verse 303 (06:02Z)

`node --env-file=<backend .env> reader-one.mjs 303 30`, run twice

```
{"at":"2026-10-17T06:02:17.843Z","verseId":303,"userId":30,"ms":16378,"worksListed":4,"ids":[3449,3450,3451,3452],"visibility":["followers","followers","followers","followers"]}
{"at":"2026-10-17T06:02:20.415Z","verseId":303,"userId":30,"ms":2290,"worksListed":4,"ids":[3449,3450,3451,3452],"visibility":["followers","followers","followers","followers"]}
```

## Appendix: scripts

File sha256 values:

```
490e523533232f887d454c61880c106e24658903e1af770844aaed972441e1c3  psql.sh
1c634474950cef29a4c6176e579a933e6eafd3b65a88b7bcc0ea53971d43077b  before-readonly.sql
756269a15e25ed7ec1ab8436e884fa7fa3dec61eb88e41878025a95d461e91c1  fingerprint-readonly.sql
f9eb7cd74b286ef8e8afbe7e0988e4a79fb8d40e6ee6c1526c4c8d6a7a2566ca  fixture-export.sql
870504a8b4d72f1fa70cd6a3948ef4d8a4f8523df3d41f145d629479241004ac  gate-readonly.sql
194a027521c77dd24ac8cfff9c9abb4b8ebc9f8f54e3d3ae646ae471da6e2f86  apply-gated.mjs
d8484f7caa7799d6f0074c37891dba488ee0cb5f96a24e1ee3b1b2e2f8ed554d  access-probe.mjs
b51d9cc48fcefb5106ae79c09977722487b44a9bcf3f188f88097829b7f89b1c  reader-one.mjs
```

### psql.sh

```bash
#!/usr/bin/env bash
# Run real psql 17 (docker postgres:17) against the production DATABASE_URL from the
# backend .env, without the URL appearing in any host process argument or output.
#   psql.sh -f <file in this dir>            -> psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /release/<file>
#   psql.sh -c "<sql>"                       -> psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "<sql>"
set -u
DIR=/tmp/claude-1000/-home-iamnaym0ri-projects/3146d976-cc5e-499c-82a8-5e076357e962/scratchpad/members-vis
NODE=/home/iamnaym0ri/.nvm/versions/node/v24.14.1/bin/node
DATABASE_URL=$("$NODE" -e "const r=require('module').createRequire('/home/iamnaym0ri/projects/rora-main-b4/backend-logic/package.json');process.stdout.write(r('dotenv').parse(require('fs').readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env')).DATABASE_URL)")
export DATABASE_URL
# RO=1 forces every transaction read-only (preflight / verify runs).
export PGOPTIONS=""; [ "${RO:-0}" = 1 ] && PGOPTIONS="-c default_transaction_read_only=on"
mode=$1; arg=$2
if [ "$mode" = "-f" ]; then
  exec docker run --rm -i --network host -e DATABASE_URL -e PGOPTIONS -v "$DIR":/release:ro postgres:17 \
    sh -c 'exec psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "/release/$0"' "$arg"
else
  exec docker run --rm -i --network host -e DATABASE_URL -e PGOPTIONS postgres:17 \
    sh -c 'exec psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "$0"' "$arg"
fi
```

### before-readonly.sql

```sql
-- Read-only before-state for Verse 303 (works 3449-3452) and Verse 228 (works 2932-2934).
\pset format unaligned
\pset footer off
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT now() AS db_now, current_user, current_setting('transaction_read_only') AS ro;
\echo == works
SELECT p.id, p.user_id, p.verse_id, p.verse_type, p.verse_subaccount_id, p.visibility, p.post_type, p.scope,
       coalesce(length(p.text_content),0) AS text_len, jsonb_typeof(to_jsonb(p.media)) AS media_type,
       CASE WHEN jsonb_typeof(to_jsonb(p.media))='array' THEN jsonb_array_length(to_jsonb(p.media)) END AS media_n,
       p.metadata->'reader'->>'kind' AS kind, p.metadata->'reader'->>'archivedAt' AS archived_at,
       p.metadata->'reader'->>'visibility' AS reader_visibility,
       coalesce(jsonb_array_length(CASE WHEN jsonb_typeof(p.metadata->'reader'->'resourceIds')='array' THEN p.metadata->'reader'->'resourceIds' END),0) AS resources,
       p.metadata->'reader'->>'coverResourceId' AS cover, p.recipe_instance_id IS NOT NULL AS has_recipe,
       p.created_at, p.updated_at, md5(to_jsonb(p)::text) AS row_md5, md5(p.metadata::text) AS metadata_md5
  FROM public.rora_posts p WHERE p.id IN (2932,2933,2934,3449,3450,3451,3452) ORDER BY p.id;
\echo == verses
SELECT verse_id, slug, owner_user_id, visibility, status, template_key, is_predefined FROM public.verses WHERE verse_id IN (228,303) ORDER BY verse_id;
\echo == memberships
SELECT verse_id, user_id, subaccount_id, role, status, created_at FROM public.verse_memberships WHERE verse_id IN (228,303) ORDER BY verse_id, user_id;
\echo == private reader works in 228 and 303 (all)
SELECT verse_id, visibility, count(*) FROM public.rora_posts WHERE verse_id IN ('228','303') AND metadata->'reader'->>'kind'='work' GROUP BY 1,2 ORDER BY 1,2;
\echo == all posts in 228 and 303
SELECT verse_id, user_id, visibility, metadata->'reader'->>'kind' AS kind, count(*) FROM public.rora_posts WHERE verse_id IN ('228','303') GROUP BY 1,2,3,4 ORDER BY 1,2,3,4;
\echo == update triggers on rora_posts
SELECT t.tgname, t.tgenabled, pg_get_triggerdef(t.oid) AS def FROM pg_trigger t WHERE t.tgrelid='public.rora_posts'::regclass AND NOT t.tgisinternal ORDER BY 1;
ROLLBACK;
```

### fingerprint-readonly.sql

```sql
\pset format unaligned
\pset footer off
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL TimeZone = 'UTC';
SELECT now() AS db_now, current_setting('transaction_read_only') AS ro;
\echo == rora_posts columns
SELECT ordinal_position, column_name, format_type(a.atttypid, a.atttypmod) AS type, a.attnotnull AS not_null, pg_get_expr(d.adbin, d.adrelid) AS default
  FROM information_schema.columns c JOIN pg_attribute a ON a.attrelid='public.rora_posts'::regclass AND a.attname=c.column_name
  LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
 WHERE c.table_schema='public' AND c.table_name='rora_posts' ORDER BY ordinal_position;
\echo == visibility constraint
SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.rora_posts'::regclass AND pg_get_constraintdef(oid) ILIKE '%visibility%';
\echo == fingerprints (row minus visibility and counters, UTC)
SELECT id, visibility, like_count, comment_count, share_count, view_count, save_count,
       md5((to_jsonb(p) - ARRAY['visibility','like_count','comment_count','share_count','view_count','save_count'])::text) AS fingerprint
  FROM public.rora_posts p WHERE id IN (2932,2933,2934,3449,3450,3451,3452) ORDER BY id;
ROLLBACK;
```

### fixture-export.sql

```sql
\pset format unaligned
\pset tuples_only on
SELECT jsonb_agg(to_jsonb(p) ORDER BY id) FROM public.rora_posts p WHERE id IN (2932,2933,2934,3449,3450,3451,3452);
```

### gate-readonly.sql

```sql
-- Read-only gate for the members-visibility apply: the seven rows' visibility and fingerprints.
\pset format unaligned
\pset footer off
\pset tuples_only on
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL TimeZone = 'UTC';
SELECT 'GATE|' || now() || '|read_only=' || current_setting('transaction_read_only');
SELECT 'ROW|' || id || '|' || visibility || '|' || md5((to_jsonb(p) - ARRAY['visibility','like_count','comment_count','share_count','view_count','save_count'])::text)
       || '|' || updated_at || '|metadata_sha256=' || encode(sha256(convert_to(metadata::text, 'UTF8')), 'hex')
  FROM public.rora_posts p WHERE id IN (2932,2933,2934,3449,3450,3451,3452) ORDER BY id;
SELECT 'READER_WORKS|' || visibility || '|' || count(*) FROM public.rora_posts WHERE metadata->'reader'->>'kind' = 'work' GROUP BY visibility ORDER BY visibility;
ROLLBACK;
```

### apply-gated.mjs

```js
// Gated production apply for one members-visibility file (owner grant 2, 2026-10-17).
//   node apply-gated.mjs 303|228
// 1. sha256 of the file must equal the pinned value.
// 2. Read-only gate (RO=1): the target rows must be 'private' with exactly the fingerprints read
//    from production before the change (whole row minus visibility and counters). Otherwise stop.
// 3. Apply: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <file>   (docker postgres:17 psql, psql.sh)
// 4. Read-only gate again: the target rows must be 'followers' with unchanged fingerprints, and no
//    other of the seven rows may have changed.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const DIR = new URL('.', import.meta.url).pathname;
const SPEC = {
  303: { file: 'files/aee2b9a5/reader-303-members-visibility.sql', sha256: '1267fd38ffca64139ed3b519cdb7de456a6e89887eb5c943394f38db01aec6a0', ids: ['3449', '3450', '3451', '3452'] },
  228: { file: 'files/94bb4a99/reader-228-members-visibility.sql', sha256: '98a5488c264bd931dbbb53934aa7735ffc14d12f827cd5eef1bdebbf43cbfc4a', ids: ['2932', '2933', '2934'] },
};
const FINGERPRINTS = { 2932: '4d18dc9e2afa385a5041114d9fe50a2d', 2933: '65bbec454e366dd993a8bb610165c121', 2934: '88fd4ec5b8003bcb0a010da3fd22a2c8',
  3449: '2b881a98d197d2e2c81b22547f4b309a', 3450: 'd580be060b7a9b08e9bdde0a19872e4b', 3451: '64c94c728b90d7235d7d9e049f469c0e', 3452: 'e865f967f7182f23c10df1f6510b1191' };
const spec = SPEC[process.argv[2]];
const log = (o) => console.log(JSON.stringify({ at: new Date().toISOString(), ...o }));
const psql = (mode, arg, ro) => spawnSync(`${DIR}psql.sh`, [mode, arg], { encoding: 'utf8', env: { ...process.env, RO: ro ? '1' : '0' } });
const gate = () => {
  const r = psql('-f', 'gate-readonly.sql', true);
  if (r.status !== 0) throw Error('gate query failed: ' + r.stderr);
  const rows = {};
  for (const line of r.stdout.split('\n')) {
    const m = line.match(/^ROW\|(\d+)\|(\w+)\|([0-9a-f]{32})\|(.*)$/);
    if (m) rows[m[1]] = { visibility: m[2], fingerprint: m[3], updated_at: m[4] };
  }
  return { rows, text: r.stdout };
};
const fail = (msg) => { log({ step: 'STOP', reason: msg }); process.exit(1); };

const bytes = readFileSync(DIR + spec.file);
const digest = createHash('sha256').update(bytes).digest('hex');
log({ step: 'sha256', file: spec.file, sha256: digest, pinned: spec.sha256, match: digest === spec.sha256 });
if (digest !== spec.sha256) fail('sha256 mismatch');

const before = gate();
process.stdout.write(before.text);
for (const [id, fp] of Object.entries(FINGERPRINTS)) if (before.rows[id]?.fingerprint !== fp) fail(`row ${id} fingerprint changed before apply`);
for (const id of spec.ids) if (before.rows[id].visibility !== 'private') fail(`row ${id} is ${before.rows[id].visibility}, expected private`);
log({ step: 'before-gate', ok: true, targets: spec.ids, allSevenFingerprintsExact: true });

const run = psql('-f', spec.file, false);
log({ step: 'apply', command: `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f ${spec.file.split('/').pop()}`, exit: run.status });
process.stdout.write(run.stdout); process.stdout.write(run.stderr);
if (run.status !== 0) fail('apply exited ' + run.status + ' (single transaction: rolled back by psql/PostgreSQL)');

const after = gate();
process.stdout.write(after.text);
const problems = [];
for (const [id, fp] of Object.entries(FINGERPRINTS)) if (after.rows[id]?.fingerprint !== fp) problems.push(`row ${id} fingerprint changed`);
for (const id of spec.ids) if (after.rows[id].visibility !== 'followers') problems.push(`row ${id} is ${after.rows[id].visibility}`);
for (const id of Object.keys(FINGERPRINTS)) if (!spec.ids.includes(id) && after.rows[id].visibility !== before.rows[id].visibility) problems.push(`non-target row ${id} visibility changed`);
if (problems.length) fail('after-state: ' + problems.join('; '));
log({ step: 'after-gate', ok: true, targetsNowFollowers: spec.ids, allSevenFingerprintsUnchanged: true, nonTargetsUnchanged: true });
```

### access-probe.mjs

```js
// Members-visibility access probe (owner grant 2, 2026-10-17). READ ONLY.
// Runs the deployed backend's own read paths in-process at exact R 2ccb0ec0, with
// the production service credentials from the backend .env. No session is created
// and no HTTP request is made; nothing is written. Never prints secrets.
//   node --env-file=/home/iamnaym0ri/projects/rora/backend-logic/.env access-probe.mjs <label>
// - Main interaction routes: roraArch/services/mainPostAccess.js visiblePostReferences(ids, viewerId)
// - Reader collection:       verseArch/recipes/readerRuntimeService.js listReaderWorks({ verseId, userId })
//   (its route requires a session, so anonymous never reaches it: recorded as "no route without auth")
const R = '/tmp/claude-1000/-home-iamnaym0ri-projects/3146d976-cc5e-499c-82a8-5e076357e962/scratchpad/mv-runtime/backend-logic';
const { visiblePostReferences } = await import(`${R}/roraArch/services/mainPostAccess.js`);
const { listReaderWorks } = await import(`${R}/verseArch/recipes/readerRuntimeService.js`);

const CASES = [
  { verseId: 303, works: [3449, 3450, 3451, 3452], viewers: [[30, 'member'], [28, 'owner/author'], [64, 'non-member (test)'], [78, 'non-member (test)'], [null, 'anonymous']] },
  { verseId: 228, works: [2932, 2933, 2934], viewers: [[28, 'member'], [50, 'owner/author (test)'], [64, 'non-member (test)'], [78, 'non-member (test)'], [null, 'anonymous']] },
];
const label = process.argv[2] || 'probe';
for (const c of CASES) {
  for (const [viewer, role] of c.viewers) {
    const main = await visiblePostReferences(c.works, viewer);
    const mainIds = c.works.filter((id) => main.has(String(id)));
    let reader;
    if (viewer == null) reader = { route: 'no route without auth' };
    else {
      try {
        const out = await listReaderWorks({ verseId: c.verseId, userId: viewer, limit: 50 });
        const ids = out.works.map((w) => Number(w.id ?? w.workId)).filter((id) => c.works.includes(id)).sort((a, b) => a - b);
        reader = { worksListed: out.works.length, targetWorksListed: ids };
      } catch (e) { reader = { refused: e.code || e.name, status: e.status ?? e.statusCode ?? null }; }
    }
    console.log(JSON.stringify({ at: new Date().toISOString(), label, verse: c.verseId, viewer, role,
      mainVisiblePostReferences: mainIds, mainSeesAll: mainIds.length === c.works.length, reader }));
  }
}
process.exit(0);
```

### reader-one.mjs

```js
// READ ONLY: one Reader collection read, with full error detail (no secrets). node --env-file=... reader-one.mjs <verseId> <userId>
const R = '/tmp/claude-1000/-home-iamnaym0ri-projects/3146d976-cc5e-499c-82a8-5e076357e962/scratchpad/mv-runtime/backend-logic';
const { listReaderWorks } = await import(`${R}/verseArch/recipes/readerRuntimeService.js`);
const [verseId, userId] = process.argv.slice(2).map(Number);
const t0 = Date.now();
try {
  const out = await listReaderWorks({ verseId, userId, limit: 50 });
  console.log(JSON.stringify({ at: new Date().toISOString(), verseId, userId, ms: Date.now() - t0, worksListed: out.works.length, ids: out.works.map((w) => Number(w.id ?? w.workId)).sort((a, b) => a - b),
    visibility: out.works.map((w) => w.visibility ?? null) }));
} catch (e) {
  console.log(JSON.stringify({ at: new Date().toISOString(), verseId, userId, ms: Date.now() - t0, errorType: e?.constructor?.name ?? typeof e, code: e?.code ?? null, message: String(e?.message ?? e).slice(0, 300),
    keys: e && typeof e === 'object' ? Object.keys(e) : null, details: e?.details ?? null, hint: e?.hint ?? null }));
}
process.exit(0);
```
